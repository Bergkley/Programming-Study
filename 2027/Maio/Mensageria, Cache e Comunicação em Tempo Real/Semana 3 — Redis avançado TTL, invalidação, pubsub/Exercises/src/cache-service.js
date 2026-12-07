export class CatalogoProdutos {
  constructor() {
    this.produtos = new Map([
      ["1", { id: 1, nome: "Teclado", preco: 150 }]
    ]);
  }

  async buscar(id) {
    const produto = this.produtos.get(String(id));
    return produto ? { ...produto } : null;
  }

  async atualizar(id, alteracoes) {
    const atual = await this.buscar(id);

    if (!atual) {
      return null;
    }

    const atualizado = { ...atual, ...alteracoes };
    this.produtos.set(String(id), atualizado);
    return { ...atualizado };
  }
}

export class CacheProdutosRedis {
  constructor(cliente, ttlSegundos = 60) {
    this.cliente = cliente;
    this.ttlSegundos = ttlSegundos;
  }

  chave(id) {
    return `estudo:cache:produto:${id}`;
  }

  async buscar(id) {
    const valor = await this.cliente.get(this.chave(id));
    return valor ? JSON.parse(valor) : null;
  }

  async salvar(id, produto) {
    await this.cliente.set(this.chave(id), JSON.stringify(produto), {
      EX: this.ttlSegundos
    });
  }

  async invalidar(id) {
    await this.cliente.del(this.chave(id));
  }
}

export class ProdutosService {
  constructor(catalogo, cache, registrar = console.log) {
    this.catalogo = catalogo;
    this.cache = cache;
    this.registrar = registrar;
  }

  async buscar(id) {
    const produtoEmCache = await this.cache.buscar(id);

    if (produtoEmCache) {
      this.registrar(`HIT  produto ${id}: encontrado no cache`);
      return produtoEmCache;
    }

    this.registrar(`MISS produto ${id}: buscando na fonte de dados`);
    const produto = await this.catalogo.buscar(id);

    if (produto) {
      await this.cache.salvar(id, produto);
    }

    return produto;
  }

  async atualizar(id, alteracoes) {
    const produto = await this.catalogo.atualizar(id, alteracoes);

    if (produto) {
      await this.cache.invalidar(id);
      this.registrar(`DEL  produto ${id}: cache invalidado após atualização`);
    }

    return produto;
  }
}

