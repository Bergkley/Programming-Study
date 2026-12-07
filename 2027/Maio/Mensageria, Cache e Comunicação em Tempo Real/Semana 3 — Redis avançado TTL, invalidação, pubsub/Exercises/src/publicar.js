import { CANAL_NOTIFICACOES } from "./constantes.js";
import { conectar, criarCliente, encerrar, informarFalha } from "./redis.js";

async function executar() {
  const cliente = criarCliente("publicador");
  const texto = process.argv.slice(2).join(" ") || "Olá pelo Redis Pub/Sub!";

  try {
    await conectar(cliente);

    const evento = {
      texto,
      publicadaEm: new Date().toISOString()
    };
    const entregas = await cliente.publish(CANAL_NOTIFICACOES, JSON.stringify(evento));

    console.log(`Mensagem publicada no canal ${CANAL_NOTIFICACOES}.`);
    console.log(`Assinantes que receberam agora: ${entregas}`);

    if (entregas === 0) {
      console.log("Nenhum assinante estava conectado; a mensagem não ficou armazenada.");
    }
  } catch (erro) {
    informarFalha(erro);
  } finally {
    await encerrar(cliente);
  }
}

await executar();

