import { createClient } from "redis";

export const REDIS_URL = process.env.REDIS_URL ?? "redis://localhost:6379";

export function criarCliente(nome = "aplicação") {
  const cliente = createClient({
    url: REDIS_URL,
    socket: {
      connectTimeout: 3000,
      reconnectStrategy(tentativas) {
        if (tentativas >= 3) {
          return new Error("limite de reconexões atingido");
        }

        return Math.min(tentativas * 200, 500);
      }
    }
  });

  cliente.on("error", (erro) => {
    console.error(`[${nome}] ${erro.message}`);
  });

  return cliente;
}

export async function conectar(cliente) {
  await cliente.connect();
  return cliente;
}

export async function encerrar(cliente) {
  if (cliente?.isOpen) {
    await cliente.quit();
  }
}

export function informarFalha(erro) {
  console.error(`\nNão foi possível executar o exemplo: ${erro.message}`);
  console.error("Inicie o ambiente com: docker compose up -d --wait");
  process.exitCode = 1;
}

