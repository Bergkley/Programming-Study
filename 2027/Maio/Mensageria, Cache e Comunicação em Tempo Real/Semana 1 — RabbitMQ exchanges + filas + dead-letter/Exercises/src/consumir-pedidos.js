import { conectar, encerrarComSeguranca } from "./conexao.js";
import { processarPedido } from "./pedido.js";
import { criarTopologia, TOPOLOGIA } from "./topologia.js";

try {
  const connection = await conectar();
  const channel = await connection.createChannel();
  await criarTopologia(channel);
  await channel.prefetch(1);

  encerrarComSeguranca(connection, channel);
  console.log(`Aguardando pedidos em "${TOPOLOGIA.filaPedidos}". Ctrl+C para sair.`);

  await channel.consume(
    TOPOLOGIA.filaPedidos,
    (message) => {
      if (!message) return;

      try {
        const pedido = JSON.parse(message.content.toString());
        const resultado = processarPedido(pedido);
        console.log("[ACK]", resultado);
        channel.ack(message);
      } catch (error) {
        console.error(`[NACK] ${error.message}`);
        console.error(`       mensagem enviada para "${TOPOLOGIA.filaDeadLetter}"`);

        // requeue=false evita um loop infinito e ativa a configuração de dead-letter.
        channel.nack(message, false, false);
      }
    },
    { noAck: false },
  );
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
