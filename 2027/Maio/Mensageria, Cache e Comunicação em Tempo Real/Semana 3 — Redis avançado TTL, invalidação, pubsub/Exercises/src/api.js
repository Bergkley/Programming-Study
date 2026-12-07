import express from "express";
import {
  CacheProdutosRedis,
  CatalogoProdutos,
  ProdutosService
} from "./cache-service.js";
import { CANAL_NOTIFICACOES } from "./constantes.js";
import { conectar, criarCliente, encerrar, informarFalha } from "./redis.js";

const PORTA = Number(process.env.PORT ?? 3000);
const cliente = criarCliente("api");
const respostasSse = new Set();
let assinante;
let servidor;
let encerrando = false;

function chaveSessao(id) {
  return `estudo:sessao:${id}`;
}

function lerTtl(valor, padrao = 30) {
  const ttl = valor === undefined ? padrao : Number(valor);

  if (!Number.isInteger(ttl) || ttl < 1 || ttl > 86400) {
    return null;
  }

  return ttl;
}

function enviarEventoSse(resposta, evento, dados) {
  resposta.write(`event: ${evento}\n`);
  resposta.write(`data: ${JSON.stringify(dados)}\n\n`);
}

async function iniciar() {
  await conectar(cliente);

  assinante = cliente.duplicate();
  assinante.on("error", (erro) => console.error(`[api-assinante] ${erro.message}`));
  await assinante.connect();

  await assinante.subscribe(CANAL_NOTIFICACOES, (mensagem) => {
    const evento = JSON.parse(mensagem);

    for (const resposta of respostasSse) {
      enviarEventoSse(resposta, "notificacao", evento);
    }
  });

  const catalogo = new CatalogoProdutos();
  const cache = new CacheProdutosRedis(cliente, 60);
  const produtos = new ProdutosService(catalogo, cache);
  await cache.invalidar(1);

  const app = express();
  app.use(express.json());

  app.get("/", (requisicao, resposta) => {
    resposta.json({
      nome: "Laboratório Redis com Express",
      rotas: {
        criarSessao: "POST /sessoes/:id",
        consultarSessao: "GET /sessoes/:id",
        renovarSessao: "PATCH /sessoes/:id/ttl",
        removerSessao: "DELETE /sessoes/:id",
        buscarProduto: "GET /produtos/:id",
        atualizarProduto: "PUT /produtos/:id",
        publicar: "POST /notificacoes",
        tempoReal: "GET /eventos"
      }
    });
  });

  app.post("/sessoes/:id", async (requisicao, resposta) => {
    const ttlSegundos = lerTtl(requisicao.body.ttlSegundos);

    if (ttlSegundos === null) {
      return resposta.status(400).json({
        erro: "ttlSegundos deve ser um inteiro entre 1 e 86400"
      });
    }

    const sessao = {
      usuarioId: requisicao.params.id,
      nome: requisicao.body.nome ?? "Estudante",
      criadaEm: new Date().toISOString()
    };
    const chave = chaveSessao(requisicao.params.id);

    await cliente.set(chave, JSON.stringify(sessao), { EX: ttlSegundos });

    return resposta.status(201).json({ chave, ttlSegundos, sessao });
  });

  app.get("/sessoes/:id", async (requisicao, resposta) => {
    const chave = chaveSessao(requisicao.params.id);
    const [valor, ttlSegundos] = await Promise.all([
      cliente.get(chave),
      cliente.ttl(chave)
    ]);

    if (valor === null) {
      return resposta.status(404).json({
        erro: "Sessão não encontrada ou expirada",
        ttlSegundos
      });
    }

    return resposta.json({
      chave,
      ttlSegundos,
      sessao: JSON.parse(valor)
    });
  });

  app.patch("/sessoes/:id/ttl", async (requisicao, resposta) => {
    const ttlSegundos = lerTtl(requisicao.body.ttlSegundos, 60);

    if (ttlSegundos === null) {
      return resposta.status(400).json({
        erro: "ttlSegundos deve ser um inteiro entre 1 e 86400"
      });
    }

    const chave = chaveSessao(requisicao.params.id);
    const renovada = await cliente.expire(chave, ttlSegundos);

    if (!renovada) {
      return resposta.status(404).json({ erro: "Sessão não encontrada" });
    }

    return resposta.json({ chave, ttlSegundos });
  });

  app.delete("/sessoes/:id", async (requisicao, resposta) => {
    const removidas = await cliente.del(chaveSessao(requisicao.params.id));

    if (removidas === 0) {
      return resposta.status(404).json({ erro: "Sessão não encontrada" });
    }

    return resposta.status(204).end();
  });

  app.get("/produtos/:id", async (requisicao, resposta) => {
    const estavaEmCache = await cliente.exists(cache.chave(requisicao.params.id));
    const produto = await produtos.buscar(requisicao.params.id);

    if (!produto) {
      return resposta.status(404).json({ erro: "Produto não encontrado" });
    }

    return resposta.json({
      origem: estavaEmCache ? "cache" : "fonte de dados",
      produto,
      ttlCacheSegundos: await cliente.ttl(cache.chave(requisicao.params.id))
    });
  });

  app.put("/produtos/:id", async (requisicao, resposta) => {
    const alteracoes = {};

    if (typeof requisicao.body.nome === "string" && requisicao.body.nome.trim()) {
      alteracoes.nome = requisicao.body.nome.trim();
    }

    if (requisicao.body.preco !== undefined) {
      const preco = Number(requisicao.body.preco);

      if (!Number.isFinite(preco) || preco < 0) {
        return resposta.status(400).json({ erro: "preco deve ser um número positivo" });
      }

      alteracoes.preco = preco;
    }

    if (Object.keys(alteracoes).length === 0) {
      return resposta.status(400).json({ erro: "Informe nome ou preco" });
    }

    const produto = await produtos.atualizar(requisicao.params.id, alteracoes);

    if (!produto) {
      return resposta.status(404).json({ erro: "Produto não encontrado" });
    }

    return resposta.json({
      mensagem: "Produto atualizado e cache invalidado",
      produto
    });
  });

  app.post("/notificacoes", async (requisicao, resposta) => {
    if (typeof requisicao.body.texto !== "string" || !requisicao.body.texto.trim()) {
      return resposta.status(400).json({ erro: "texto é obrigatório" });
    }

    const evento = {
      texto: requisicao.body.texto.trim(),
      publicadaEm: new Date().toISOString()
    };
    const assinantesRedis = await cliente.publish(
      CANAL_NOTIFICACOES,
      JSON.stringify(evento)
    );

    return resposta.status(202).json({
      canal: CANAL_NOTIFICACOES,
      assinantesRedis,
      conexoesHttp: respostasSse.size,
      evento
    });
  });

  app.get("/eventos", (requisicao, resposta) => {
    resposta.set({
      "Content-Type": "text/event-stream",
      "Cache-Control": "no-cache",
      Connection: "keep-alive"
    });
    resposta.flushHeaders();

    respostasSse.add(resposta);
    enviarEventoSse(resposta, "conectado", {
      canal: CANAL_NOTIFICACOES,
      mensagem: "Conexão HTTP em tempo real iniciada"
    });

    requisicao.on("close", () => {
      respostasSse.delete(resposta);
    });
  });

  app.use((requisicao, resposta) => {
    resposta.status(404).json({ erro: "Rota não encontrada" });
  });

  app.use((erro, requisicao, resposta, proximo) => {
    console.error(erro);

    if (resposta.headersSent) {
      return proximo(erro);
    }

    const jsonInvalido = erro instanceof SyntaxError && "body" in erro;
    return resposta.status(jsonInvalido ? 400 : 500).json({
      erro: jsonInvalido ? "JSON inválido" : "Erro interno"
    });
  });

  servidor = app.listen(PORTA, () => {
    console.log(`API disponível em http://localhost:${PORTA}`);
    console.log(`Eventos SSE em http://localhost:${PORTA}/eventos`);
  });
}

async function finalizar() {
  if (encerrando) {
    return;
  }

  encerrando = true;

  for (const resposta of respostasSse) {
    resposta.end();
  }

  if (servidor) {
    servidor.close();
  }

  if (assinante?.isOpen) {
    await assinante.unsubscribe(CANAL_NOTIFICACOES);
    await assinante.quit();
  }

  await encerrar(cliente);
}

process.once("SIGINT", finalizar);
process.once("SIGTERM", finalizar);

try {
  await iniciar();
} catch (erro) {
  informarFalha(erro);
  await finalizar();
}

