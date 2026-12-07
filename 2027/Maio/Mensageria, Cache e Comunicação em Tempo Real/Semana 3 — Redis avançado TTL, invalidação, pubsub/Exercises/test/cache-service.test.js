import assert from "node:assert/strict";
import { test } from "node:test";
import { CatalogoProdutos, ProdutosService } from "../src/cache-service.js";

class CacheEmMemoria {
  constructor() {
    this.valores = new Map();
    this.invalidacoes = 0;
  }

  async buscar(id) {
    return this.valores.get(String(id)) ?? null;
  }

  async salvar(id, produto) {
    this.valores.set(String(id), { ...produto });
  }

  async invalidar(id) {
    this.valores.delete(String(id));
    this.invalidacoes += 1;
  }
}

test("a segunda busca usa o cache", async () => {
  const catalogo = new CatalogoProdutos();
  const cache = new CacheEmMemoria();
  const registros = [];
  const service = new ProdutosService(catalogo, cache, (texto) => registros.push(texto));

  const primeira = await service.buscar(1);
  const segunda = await service.buscar(1);

  assert.deepEqual(primeira, segunda);
  assert.match(registros[0], /MISS/);
  assert.match(registros[1], /HIT/);
});

test("atualizar invalida o cache", async () => {
  const catalogo = new CatalogoProdutos();
  const cache = new CacheEmMemoria();
  const service = new ProdutosService(catalogo, cache, () => {});

  await service.buscar(1);
  await service.atualizar(1, { preco: 180 });
  const produto = await service.buscar(1);

  assert.equal(cache.invalidacoes, 1);
  assert.equal(produto.preco, 180);
});

