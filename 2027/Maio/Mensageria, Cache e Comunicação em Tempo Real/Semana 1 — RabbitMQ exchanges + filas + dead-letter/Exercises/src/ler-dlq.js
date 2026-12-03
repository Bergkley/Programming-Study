import { conectar } from "./conexao.js";
import { criarTopologia, TOPOLOGIA } from "./topologia.js";

let connection;

try {
  connection = await conectar();
  const channel = await connection.createChannel();
  await criarTopologia(channel);

  const message = await channel.get(TOPOLOGIA.filaDeadLetter, { noAck: false });

  if (!message) {
    console.log("A dead-letter queue está vazia.");
  } else {
    console.log("Mensagem retirada da dead-letter queue:");
    console.log(JSON.stringify(JSON.parse(message.content.toString()), null, 2));
    console.log("Motivo registrado pelo RabbitMQ:");
    console.log(JSON.stringify(message.properties.headers["x-death"] ?? [], null, 2));
    channel.ack(message);
  }

  await channel.close();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await connection?.close().catch(() => {});
}
