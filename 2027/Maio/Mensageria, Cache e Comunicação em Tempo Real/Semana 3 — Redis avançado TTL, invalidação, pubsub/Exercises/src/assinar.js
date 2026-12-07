import { conectar, criarCliente, encerrar, informarFalha } from "./redis.js";
import { CANAL_NOTIFICACOES } from "./constantes.js";

const cliente = criarCliente("pubsub-base");
let assinante;
let encerrando = false;

async function finalizar() {
  if (encerrando) {
    return;
  }

  encerrando = true;
  console.log("\nEncerrando assinante...");

  if (assinante?.isOpen) {
    await assinante.unsubscribe(CANAL_NOTIFICACOES);
    await assinante.quit();
  }

  await encerrar(cliente);
}

async function executar() {
  try {
    await conectar(cliente);
    assinante = cliente.duplicate();
    assinante.on("error", (erro) => console.error(`[assinante] ${erro.message}`));
    await assinante.connect();

    await assinante.subscribe(CANAL_NOTIFICACOES, (mensagem) => {
      const evento = JSON.parse(mensagem);
      console.log(`\nMensagem recebida em ${evento.publicadaEm}`);
      console.log(`Conteúdo: ${evento.texto}`);
    });

    console.log(`Assinando o canal: ${CANAL_NOTIFICACOES}`);
    console.log("Aguardando mensagens. Pressione Ctrl+C para sair.");
  } catch (erro) {
    informarFalha(erro);
    await finalizar();
  }
}

process.once("SIGINT", async () => {
  await finalizar();
});

process.once("SIGTERM", async () => {
  await finalizar();
});

await executar();

