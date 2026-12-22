import express from "express";
import pg from "pg";
import { createClient } from "redis";

const { Pool } = pg;
const port = Number(process.env.PORT ?? 3000);
const databaseUrl = process.env.DATABASE_URL;
const redisUrl = process.env.REDIS_URL;

if (!databaseUrl || !redisUrl) {
  throw new Error("DATABASE_URL e REDIS_URL são obrigatórias");
}

const database = new Pool({ connectionString: databaseUrl });
const cache = createClient({ url: redisUrl });
const app = express();
let server;
let stopping = false;

cache.on("error", (error) => {
  console.error("Erro do Redis:", error.message);
});

app.disable("x-powered-by");
app.use(express.json({ limit: "32kb" }));

function mapProduct(row) {
  return {
    id: Number(row.id),
    name: row.name,
    price: Number(row.price),
    updatedAt: row.updated_at
  };
}

function cacheKey(id) {
  return `product:${id}`;
}

app.get("/", (request, response) => {
  response.json({
    message: "Docker Compose com Node.js, PostgreSQL e Redis",
    endpoints: [
      "GET /health",
      "GET /products",
      "GET /products/:id",
      "PUT /products/:id"
    ]
  });
});

app.get("/health", async (request, response) => {
  try {
    const [databaseResult, redisResult] = await Promise.all([
      database.query("SELECT 1 AS healthy"),
      cache.ping()
    ]);

    response.json({
      status: "ok",
      database: databaseResult.rows[0].healthy === 1 ? "ok" : "error",
      cache: redisResult === "PONG" ? "ok" : "error"
    });
  } catch (error) {
    response.status(503).json({
      status: "error",
      message: error.message
    });
  }
});

app.get("/products", async (request, response, next) => {
  try {
    const result = await database.query(
      "SELECT id, name, price, updated_at FROM products ORDER BY id"
    );

    response.json({
      source: "postgres",
      products: result.rows.map(mapProduct)
    });
  } catch (error) {
    next(error);
  }
});

app.get("/products/:id", async (request, response, next) => {
  try {
    const id = Number(request.params.id);

    if (!Number.isInteger(id) || id < 1) {
      return response.status(400).json({ error: "ID inválido" });
    }

    const key = cacheKey(id);
    const cachedProduct = await cache.get(key);

    if (cachedProduct) {
      return response.json({
        source: "redis",
        product: JSON.parse(cachedProduct),
        ttlSeconds: await cache.ttl(key)
      });
    }

    const result = await database.query(
      "SELECT id, name, price, updated_at FROM products WHERE id = $1",
      [id]
    );

    if (result.rowCount === 0) {
      return response.status(404).json({ error: "Produto não encontrado" });
    }

    const product = mapProduct(result.rows[0]);
    await cache.set(key, JSON.stringify(product), { EX: 30 });

    return response.json({
      source: "postgres",
      product,
      ttlSeconds: 30
    });
  } catch (error) {
    return next(error);
  }
});

app.put("/products/:id", async (request, response, next) => {
  try {
    const id = Number(request.params.id);
    const name = typeof request.body.name === "string"
      ? request.body.name.trim()
      : undefined;
    const price = request.body.price === undefined
      ? undefined
      : Number(request.body.price);

    if (!Number.isInteger(id) || id < 1) {
      return response.status(400).json({ error: "ID inválido" });
    }

    if (name === undefined && price === undefined) {
      return response.status(400).json({ error: "Informe name ou price" });
    }

    if (name !== undefined && name.length < 2) {
      return response.status(400).json({ error: "name deve ter pelo menos 2 caracteres" });
    }

    if (price !== undefined && (!Number.isFinite(price) || price < 0)) {
      return response.status(400).json({ error: "price deve ser um número positivo" });
    }

    const result = await database.query(
      `UPDATE products
       SET name = COALESCE($2, name),
           price = COALESCE($3, price),
           updated_at = NOW()
       WHERE id = $1
       RETURNING id, name, price, updated_at`,
      [id, name ?? null, price ?? null]
    );

    if (result.rowCount === 0) {
      return response.status(404).json({ error: "Produto não encontrado" });
    }

    await cache.del(cacheKey(id));

    return response.json({
      message: "Produto atualizado e cache invalidado",
      product: mapProduct(result.rows[0])
    });
  } catch (error) {
    return next(error);
  }
});

app.use((request, response) => {
  response.status(404).json({ error: "Rota não encontrada" });
});

app.use((error, request, response, next) => {
  console.error(error);

  if (response.headersSent) {
    return next(error);
  }

  return response.status(500).json({ error: "Erro interno" });
});

async function start() {
  await cache.connect();
  await database.query("SELECT 1");

  server = app.listen(port, "0.0.0.0", () => {
    console.log(`API disponível na porta ${port}`);
  });
}

async function shutdown(signal) {
  if (stopping) {
    return;
  }

  stopping = true;
  console.log(`${signal} recebido. Encerrando...`);

  if (server) {
    await new Promise((resolve) => server.close(resolve));
  }

  await Promise.allSettled([
    cache.isOpen ? cache.quit() : Promise.resolve(),
    database.end()
  ]);

  console.log("Conexões encerradas.");
}

process.once("SIGTERM", () => shutdown("SIGTERM"));
process.once("SIGINT", () => shutdown("SIGINT"));

start().catch(async (error) => {
  console.error("Falha ao iniciar:", error);
  await Promise.allSettled([
    cache.isOpen ? cache.quit() : Promise.resolve(),
    database.end()
  ]);
  process.exitCode = 1;
});

