import { randomUUID } from "node:crypto";

export function criarEventoPedido({ clienteId = "cliente-1", sequencia = 1 } = {}) {
  if (!clienteId.trim()) {
    throw new Error("clienteId não pode ser vazio");
  }

  return {
    id: randomUUID(),
    tipo: "pedido.criado",
    pedidoId: randomUUID(),
    clienteId,
    sequencia,
    valor: Number((49.9 + sequencia * 10).toFixed(2)),
    criadoEm: new Date().toISOString(),
  };
}

export function serializarEvento(evento) {
  return {
    key: evento.clienteId,
    value: JSON.stringify(evento),
    headers: {
      tipo: evento.tipo,
      versao: "1",
    },
  };
}
