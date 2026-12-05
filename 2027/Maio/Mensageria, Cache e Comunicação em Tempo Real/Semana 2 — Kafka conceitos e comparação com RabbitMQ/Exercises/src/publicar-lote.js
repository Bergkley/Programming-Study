import { criarEventoPedido, serializarEvento } from "./evento.js";
import { kafka, mensagemDeConexao, TOPICO_PEDIDOS } from "./kafka.js";

const producer = kafka.producer({
  kafkaJS: { allowAutoTopicCreation: false },
});

try {
  await producer.connect();

  const eventos = Array.from({ length: 12 }, (_, indice) => {
    const numeroCliente = (indice % 4) + 1;
    return criarEventoPedido({
      clienteId: `cliente-${numeroCliente}`,
      sequencia: Math.floor(indice / 4) + 1,
    });
  });

  const resultado = await producer.send({
    topic: TOPICO_PEDIDOS,
    messages: eventos.map(serializarEvento),
  });

  console.log("12 eventos publicados usando 4 chaves:");
  for (const item of resultado) {
    console.log(`  partição ${item.partition}: primeiro offset do lote ${item.baseOffset}`);
  }
  console.log("Mensagens com a mesma chave permanecem na mesma partição.");
} catch (error) {
  console.error(mensagemDeConexao(error));
  process.exitCode = 1;
} finally {
  await producer.disconnect().catch(() => {});
}
