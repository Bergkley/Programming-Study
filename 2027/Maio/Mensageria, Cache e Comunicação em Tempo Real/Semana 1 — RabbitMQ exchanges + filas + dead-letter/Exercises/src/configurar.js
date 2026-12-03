import { conectar } from "./conexao.js";
import { criarTopologia, TOPOLOGIA } from "./topologia.js";

let connection;

try {
  connection = await conectar();
  const channel = await connection.createChannel();
  await criarTopologia(channel);

  console.log("Topologia criada com sucesso:");
  console.log(`  exchange principal: ${TOPOLOGIA.exchangeEventos} (topic)`);
  console.log(`  fila de pedidos:     ${TOPOLOGIA.filaPedidos}`);
  console.log(`  fila de auditoria:   ${TOPOLOGIA.filaAuditoria}`);
  console.log(`  dead-letter queue:   ${TOPOLOGIA.filaDeadLetter}`);

  await channel.close();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await connection?.close().catch(() => {});
}
