import { conectar, criarCliente, encerrar, informarFalha } from "./redis.js";

export const CHAVE_SESSAO = "estudo:sessao:usuario-1";
export const TTL_INICIAL = 30;
export const TTL_RENOVADO = 60;

async function criar(cliente) {
  const sessao = {
    usuarioId: 1,
    nome: "Estudante",
    criadaEm: new Date().toISOString()
  };

  await cliente.set(CHAVE_SESSAO, JSON.stringify(sessao), { EX: TTL_INICIAL });

  console.log(`Sessão criada: ${CHAVE_SESSAO}`);
  console.log(`TTL inicial: ${await cliente.ttl(CHAVE_SESSAO)} segundos`);
  console.log("Depois de 30 segundos, o Redis remove a chave automaticamente.");
}

async function ver(cliente) {
  const [valor, ttl] = await Promise.all([
    cliente.get(CHAVE_SESSAO),
    cliente.ttl(CHAVE_SESSAO)
  ]);

  if (valor === null) {
    console.log("A sessão não existe ou já expirou.");
    console.log(`TTL retornado pelo Redis: ${ttl}`);
    return;
  }

  console.log("Sessão:", JSON.parse(valor));
  console.log(`Tempo restante: ${ttl} segundos`);
}

async function renovar(cliente) {
  const renovada = await cliente.expire(CHAVE_SESSAO, TTL_RENOVADO);

  if (!renovada) {
    console.log("Não foi possível renovar: a sessão não existe.");
    return;
  }

  console.log(`TTL renovado para ${await cliente.ttl(CHAVE_SESSAO)} segundos.`);
}

async function persistir(cliente) {
  const alterada = await cliente.persist(CHAVE_SESSAO);

  if (!alterada) {
    console.log("A chave não existe ou já estava sem expiração.");
    return;
  }

  console.log(`Expiração removida. TTL atual: ${await cliente.ttl(CHAVE_SESSAO)}`);
  console.log("TTL -1 significa que a chave existe, mas não expira.");
}

const acoes = { criar, ver, renovar, persistir };

async function executar() {
  const acao = process.argv[2];

  if (!acoes[acao]) {
    console.log("Use uma ação: criar, ver, renovar ou persistir.");
    process.exitCode = 1;
    return;
  }

  const cliente = criarCliente("ttl");

  try {
    await conectar(cliente);
    await acoes[acao](cliente);
  } catch (erro) {
    informarFalha(erro);
  } finally {
    await encerrar(cliente);
  }
}

await executar();

