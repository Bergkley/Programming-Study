import {
  CacheProdutosRedis,
  CatalogoProdutos,
  ProdutosService
} from "./cache-service.js";
import { conectar, criarCliente, encerrar, informarFalha } from "./redis.js";

async function executar() {
  const cliente = criarCliente("cache");

  try {
    await conectar(cliente);

    const catalogo = new CatalogoProdutos();
    const cache = new CacheProdutosRedis(cliente, 60);
    const produtos = new ProdutosService(catalogo, cache);

    await cache.invalidar(1);

    console.log("\n1. Primeira busca");
    console.log(await produtos.buscar(1));

    console.log("\n2. Segunda busca");
    console.log(await produtos.buscar(1));

    console.log("\n3. Atualização do preço");
    console.log(await produtos.atualizar(1, { preco: 180 }));

    console.log("\n4. Busca depois da invalidação");
    console.log(await produtos.buscar(1));

    console.log(`\nTTL final do cache: ${await cliente.ttl(cache.chave(1))} segundos`);
  } catch (erro) {
    informarFalha(erro);
  } finally {
    await encerrar(cliente);
  }
}

await executar();

