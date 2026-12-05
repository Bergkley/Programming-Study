import {
  GRUPO_PROCESSADORES,
  kafka,
  mensagemDeConexao,
  TOPICO_PEDIDOS,
} from "./kafka.js";

const groupId = process.argv[2] || GRUPO_PROCESSADORES;
const consumer = kafka.consumer({
  kafkaJS: { groupId, fromBeginning: true },
});
let encerrando = false;

async function encerrar() {
  if (encerrando) return;
  encerrando = true;
  console.log("\nEncerrando consumer...");
  await consumer.disconnect().catch(() => {});
}

process.once("SIGINT", encerrar);
process.once("SIGTERM", encerrar);

try {
  await consumer.connect();
  await consumer.subscribe({ topic: TOPICO_PEDIDOS });

  console.log(`Consumer group: "${groupId}"`);
  console.log(`Aguardando eventos em "${TOPICO_PEDIDOS}". Ctrl+C para sair.`);

  await consumer.run({
    eachMessage: async ({ topic, partition, message }) => {
      const evento = JSON.parse(message.value.toString());
      console.log(
        `[${groupId}] topic=${topic} partition=${partition} offset=${message.offset} key=${message.key?.toString()}`,
      );
      console.log(
        `  ${evento.tipo}: pedido=${evento.pedidoId} cliente=${evento.clienteId} sequência=${evento.sequencia}`,
      );
    },
  });
} catch (error) {
  console.error(mensagemDeConexao(error));
  process.exitCode = 1;
  await consumer.disconnect().catch(() => {});
}
