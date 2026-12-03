import { conectar, encerrarComSeguranca } from "./conexao.js";
import { criarTopologia, TOPOLOGIA } from "./topologia.js";

try {
  const connection = await conectar();
  const channel = await connection.createChannel();
  await criarTopologia(channel);

  encerrarComSeguranca(connection, channel);
  console.log(`Auditando todos os eventos em "${TOPOLOGIA.filaAuditoria}". Ctrl+C para sair.`);

  await channel.consume(
    TOPOLOGIA.filaAuditoria,
    (message) => {
      if (!message) return;
      const routingKey = message.fields.routingKey;
      console.log(`[${routingKey}] ${message.content.toString()}`);
      channel.ack(message);
    },
    { noAck: false },
  );
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
