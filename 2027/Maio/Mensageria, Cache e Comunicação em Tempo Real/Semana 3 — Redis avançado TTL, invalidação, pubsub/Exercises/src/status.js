import { conectar, criarCliente, encerrar, informarFalha } from "./redis.js";

async function executar() {
  const cliente = criarCliente("status");

  try {
    await conectar(cliente);
    const chaves = (await cliente.keys("estudo:*")).sort();

    if (chaves.length === 0) {
      console.log("Nenhuma chave do laboratório foi encontrada.");
      return;
    }

    console.log(`Chaves encontradas: ${chaves.length}\n`);

    for (const chave of chaves) {
      const [tipo, ttl] = await Promise.all([
        cliente.type(chave),
        cliente.ttl(chave)
      ]);
      console.log(`${chave} | tipo=${tipo} | ttl=${ttl}`);
    }

    console.log("\nTTL -1: a chave não expira. TTL -2: a chave não existe.");
  } catch (erro) {
    informarFalha(erro);
  } finally {
    await encerrar(cliente);
  }
}

await executar();

