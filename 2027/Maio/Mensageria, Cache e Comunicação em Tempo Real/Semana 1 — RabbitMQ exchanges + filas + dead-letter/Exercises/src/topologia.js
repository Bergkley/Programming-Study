export const TOPOLOGIA = Object.freeze({
  exchangeEventos: "loja.eventos",
  exchangeDeadLetter: "loja.dlx",
  filaPedidos: "pedidos.processar",
  filaAuditoria: "auditoria.eventos",
  filaDeadLetter: "pedidos.dlq",
  rotaPedido: "pedido.*",
  rotaAuditoria: "#",
  rotaDeadLetter: "pedido.falhou",
});

export async function criarTopologia(channel) {
  const t = TOPOLOGIA;

  // "topic" entrega pela routing key. Exemplos: pedido.criado e pagamento.aprovado.
  await channel.assertExchange(t.exchangeEventos, "topic", { durable: true });

  // Exchange separado que recebe mensagens rejeitadas pela fila principal.
  await channel.assertExchange(t.exchangeDeadLetter, "direct", { durable: true });

  await channel.assertQueue(t.filaDeadLetter, { durable: true });
  await channel.bindQueue(t.filaDeadLetter, t.exchangeDeadLetter, t.rotaDeadLetter);

  await channel.assertQueue(t.filaPedidos, {
    durable: true,
    arguments: {
      "x-dead-letter-exchange": t.exchangeDeadLetter,
      "x-dead-letter-routing-key": t.rotaDeadLetter,
    },
  });
  await channel.bindQueue(t.filaPedidos, t.exchangeEventos, t.rotaPedido);

  // A mesma mensagem pode chegar a mais de uma fila: esta observa todos os eventos.
  await channel.assertQueue(t.filaAuditoria, { durable: true });
  await channel.bindQueue(t.filaAuditoria, t.exchangeEventos, t.rotaAuditoria);
}
