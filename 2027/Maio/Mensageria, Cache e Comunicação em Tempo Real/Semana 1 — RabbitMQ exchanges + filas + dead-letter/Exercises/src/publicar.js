import { conectar } from "./conexao.js";
import { criarPedido } from "./pedido.js";
import { criarTopologia, TOPOLOGIA } from "./topologia.js";

const modo = process.argv[2] || "pedido";
const eventos = {
  pedido: {
    routingKey: "pedido.criado",
    conteudo: criarPedido(),
  },
  falhar: {
    routingKey: "pedido.criado",
    conteudo: criarPedido({ deveFalhar: true }),
  },
  pagamento: {
    routingKey: "pagamento.aprovado",
    conteudo: {
      pedidoId: "pedido-de-exemplo",
      valor: 79.9,
      aprovadoEm: new Date().toISOString(),
    },
  },
};

if (!eventos[modo]) {
  console.error("Modo inválido. Use: pedido, falhar ou pagamento.");
  process.exit(1);
}

let connection;

try {
  connection = await conectar();
  const channel = await connection.createConfirmChannel();
  await criarTopologia(channel);

  const evento = eventos[modo];
  channel.publish(
    TOPOLOGIA.exchangeEventos,
    evento.routingKey,
    Buffer.from(JSON.stringify(evento.conteudo)),
    {
      persistent: true,
      contentType: "application/json",
      messageId: evento.conteudo.id,
      timestamp: Date.now(),
    },
  );

  await channel.waitForConfirms();
  console.log(`Publicado: ${evento.routingKey}`);
  console.log(JSON.stringify(evento.conteudo, null, 2));
  await channel.close();
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
} finally {
  await connection?.close().catch(() => {});
}
