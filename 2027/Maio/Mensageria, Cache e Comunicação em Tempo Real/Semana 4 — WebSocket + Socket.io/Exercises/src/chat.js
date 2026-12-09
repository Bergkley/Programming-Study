import { randomUUID } from "node:crypto";

function limparTexto(valor, limite) {
  return String(valor ?? "").trim().replace(/\s+/g, " ").slice(0, limite);
}

export function normalizarNome(valor) {
  return limparTexto(valor, 24);
}

export function normalizarSala(valor) {
  return limparTexto(valor, 24)
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9_-]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function normalizarMensagem(valor) {
  return limparTexto(valor, 300);
}

export function validarEntrada(dados) {
  const usuario = normalizarNome(dados?.usuario);
  const sala = normalizarSala(dados?.sala);

  if (usuario.length < 2) {
    return { ok: false, erro: "O nome deve ter pelo menos 2 caracteres." };
  }

  if (sala.length < 2) {
    return { ok: false, erro: "A sala deve ter pelo menos 2 caracteres." };
  }

  return { ok: true, usuario, sala };
}

export function criarMensagem({ tipo = "usuario", usuario, texto, sala, socketId }) {
  return {
    id: randomUUID(),
    tipo,
    usuario,
    texto: normalizarMensagem(texto),
    sala,
    socketId,
    enviadaEm: new Date().toISOString()
  };
}

export class HistoricoSalas {
  constructor(limite = 50) {
    this.limite = limite;
    this.salas = new Map();
  }

  adicionar(mensagem) {
    const mensagens = this.salas.get(mensagem.sala) ?? [];
    mensagens.push(mensagem);

    if (mensagens.length > this.limite) {
      mensagens.splice(0, mensagens.length - this.limite);
    }

    this.salas.set(mensagem.sala, mensagens);
  }

  listar(sala) {
    return [...(this.salas.get(sala) ?? [])];
  }

  quantidade(sala) {
    return this.salas.get(sala)?.length ?? 0;
  }
}

