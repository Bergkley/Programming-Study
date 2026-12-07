import { conectar, criarCliente, encerrar, informarFalha } from "./redis.js";

async function executar() {
  const cliente = criarCliente("limpeza");

  try {
    await conectar(cliente);
    const chaves = await cliente.keys("estudo:*");

    if (chaves.length === 0) {
      console.log("Não há chaves do laboratório para remover.");
      return;
    }

    const removidas = await cliente.del(chaves);
    console.log(`${removidas} chave(s) do laboratório removida(s).`);
  } catch (erro) {
    informarFalha(erro);
  } finally {
    await encerrar(cliente);
  }
}

await executar();

