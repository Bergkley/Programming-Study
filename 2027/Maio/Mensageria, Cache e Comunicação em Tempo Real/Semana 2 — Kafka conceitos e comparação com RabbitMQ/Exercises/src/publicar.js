import { criarEventoPedido, serializarEvento } from "./evento.js";
import { kafka, mensagemDeConexao, TOPICO_PEDIDOS } from "./kafka.js";

const clienteId = process.argv[2] || "cliente-1";
const producer = kafka.producer({
  kafkaJS: { allowAutoTopicCreation: false },
});

try {
  await producer.connect();
  const evento = criarEventoPedido({ clienteId });
  const resultado = await producer.send({
    topic: TOPICO_PEDIDOS,
    messages: [serializarEvento(evento)],
  });

  const registro = resultado[0];
  console.log("Evento publicado:");
  console.log(`  chave:    ${clienteId}`);
  console.log(`  partição: ${registro.partition}`);
  console.log(`  offset:   ${registro.baseOffset}`);
  console.log(JSON.stringify(evento, null, 2));
} catch (error) {
  console.error(mensagemDeConexao(error));
  process.exitCode = 1;
} finally {
  await producer.disconnect().catch(() => {});
}
