# Next.js e Testes de Frontend - Semana 1 — Next.js App Router, Server vs Client Components

# Next.js App Router

# Server vs Client Components

O **Next.js** é um framework React que adiciona roteamento, renderização no servidor, otimizações de performance e uma estrutura completa para construir aplicações web. O **App Router** (pasta `app/`) é o modelo de roteamento atual, construído sobre os **React Server Components**.

A grande mudança do App Router é que, **por padrão, todo componente é um Server Component**: ele roda **apenas no servidor**, e só o resultado (HTML + dados) chega ao navegador. Quando é necessário interatividade, usa-se um **Client Component**.

Os três pilares principais desse tema são:

- **App Router**: roteamento baseado em pastas, layouts e arquivos especiais.
- **Server Components**: componentes renderizados no servidor (padrão).
- **Client Components**: componentes com interatividade e hooks, renderizados também no navegador.

---

# Por que isso importa?

Imagine uma aplicação React tradicional (SPA) crescendo ao longo do tempo.

Sem Server Components:

- todo o JavaScript dos componentes é enviado ao navegador, aumentando o bundle;
- dados são buscados no cliente (`useEffect` + `fetch`), gerando "cascatas" de loading;
- credenciais e lógica sensível precisam ficar fora do front-end, exigindo uma API separada;
- o usuário vê uma tela em branco até o JavaScript carregar e executar.

Com App Router + Server Components:

- componentes de servidor **não enviam JavaScript** ao navegador;
- dados são buscados **direto no componente**, no servidor, perto do banco/API;
- é possível acessar banco de dados e segredos com segurança, sem expô-los ao cliente;
- o HTML já chega pronto, melhorando carregamento e SEO.

---

# Visão geral

```
Next.js App Router

        │

 ┌──────┼────────┐

 ▼      ▼        ▼

Roteamento  Server       Client
(pastas e   Components   Components
 layouts)   (padrão)     ("use client")
```

---

# Estrutura do App Router

O roteamento é definido pela **estrutura de pastas** dentro de `app/`.

```
app/
 ├── layout.tsx          → layout raiz (obrigatório)
 ├── page.tsx            → rota "/"
 ├── loading.tsx         → UI de carregamento
 ├── error.tsx           → UI de erro
 ├── not-found.tsx       → página 404
 │
 ├── produtos/
 │    ├── page.tsx       → rota "/produtos"
 │    └── [id]/
 │         └── page.tsx  → rota "/produtos/123" (dinâmica)
 │
 └── api/
      └── usuarios/
           └── route.ts  → endpoint "/api/usuarios"
```

---

# Arquivos especiais

- **page.tsx**: define a UI de uma rota e a torna acessível publicamente.
- **layout.tsx**: UI compartilhada entre páginas (cabeçalho, menu). **Não re-renderiza** ao navegar entre páginas filhas.
- **loading.tsx**: exibido automaticamente (via Suspense) enquanto a página carrega.
- **error.tsx**: exibido quando ocorre um erro na rota (Error Boundary automático).
- **not-found.tsx**: exibido quando a rota ou recurso não existe.
- **route.ts**: define um endpoint de API (Route Handler).

```typescript
// app/layout.tsx
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>
        <Cabecalho />
        {children}
      </body>
    </html>
  );
}
```

```typescript
// app/produtos/page.tsx
export default function ProdutosPage() {
  return <h1>Produtos</h1>;
}
```

O `loading.tsx` e o `error.tsx` aplicam na prática o que foi visto em **Suspense** e **Error Boundary**, sem precisar configurá-los manualmente.

---

# Rotas dinâmicas

```typescript
// app/produtos/[id]/page.tsx
export default async function ProdutoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {

  const { id } = await params;
  const produto = await buscarProduto(id);

  return <h1>{produto.nome}</h1>;

}
```

A pasta `[id]` cria um parâmetro dinâmico, disponível em `params`. Nas versões mais recentes do Next.js, `params` é uma **Promise** e deve ser aguardado com `await`.

---

# O que são Server Components?

**Server Components** são componentes React que rodam **exclusivamente no servidor**. O navegador recebe apenas o resultado renderizado, sem o código do componente.

```
Requisição

        │

        ▼

Servidor executa o componente

(busca dados, acessa banco)

        │

        ▼

Envia o resultado (HTML/RSC payload)

        │

        ▼

Navegador exibe

sem baixar o JS do componente
```

No App Router, **todo componente é Server Component por padrão** — não é preciso escrever nada especial.

---

# Exemplo — Server Component buscando dados

```typescript
// app/produtos/page.tsx  (Server Component)
import { db } from "@/lib/db";

export default async function ProdutosPage() {

  const produtos = await db.produto.findMany();

  return (
    <ul>
      {produtos.map((produto) => (
        <li key={produto.id}>{produto.nome}</li>
      ))}
    </ul>
  );

}
```

- O componente é **`async`**: pode usar `await` diretamente.
- Acessa o **banco de dados** (ex.: Prisma) sem expor nada ao navegador.
- Não há `useEffect`, `useState` nem estado de `loading` manual.

Compare com o fluxo "clássico" (SPA): componente + `useEffect` + `fetch` para uma API + estados de loading/erro, tudo no cliente.

---

# O que Server Components podem e não podem fazer

**Podem:**

- ser `async` e usar `await` diretamente;
- acessar banco de dados, sistema de arquivos e variáveis de ambiente secretas;
- usar bibliotecas pesadas sem aumentar o bundle do cliente;
- renderizar Client Components como filhos.

**Não podem:**

- usar hooks de estado e efeito (`useState`, `useEffect`, `useReducer`);
- usar eventos do navegador (`onClick`, `onChange`);
- usar APIs do navegador (`window`, `localStorage`, `document`);
- usar `useContext` (Context só funciona em Client Components).

---

# O que são Client Components?

**Client Components** são os componentes React "tradicionais": são pré-renderizados no servidor (HTML inicial) e depois **hidratados** no navegador, passando a ter interatividade.

Para marcar um componente como Client Component, usa-se a diretiva **`"use client"`** no **topo** do arquivo.

```typescript
"use client";

import { useState } from "react";

export default function Contador() {

  const [valor, setValor] = useState(0);

  return (
    <button onClick={() => setValor(valor + 1)}>
      Cliques: {valor}
    </button>
  );

}
```

Sem o `"use client"`, esse componente falharia, pois `useState` e `onClick` não existem em Server Components.

---

# Quando usar cada um?

| Necessidade | Server Component | Client Component |
|---------|:---------:|:---------:|
| Buscar dados (API, banco) | Sim | Possível, mas menos ideal |
| Acessar segredos/chaves de API | Sim | Nunca |
| Reduzir JavaScript enviado ao navegador | Sim | Não |
| `useState`, `useEffect`, `useReducer` | Não | Sim |
| Eventos (`onClick`, `onChange`) | Não | Sim |
| APIs do navegador (`localStorage`, `window`) | Não | Sim |
| `useContext` / Context Providers | Não | Sim |
| Bibliotecas que dependem do navegador | Não | Sim |

**Regra prática:** mantenha tudo como **Server Component** e use `"use client"` apenas nas "folhas" da árvore que realmente precisam de interatividade.

---

# Compondo Server e Client Components

Um Server Component pode **importar e renderizar** Client Components. A fronteira `"use client"` define a partir de onde o código vai também para o navegador.

```typescript
// app/produtos/page.tsx  (Server Component)
import BotaoFavoritar from "./BotaoFavoritar"; // Client Component

export default async function ProdutosPage() {

  const produtos = await buscarProdutos();

  return (
    <ul>
      {produtos.map((produto) => (
        <li key={produto.id}>
          {produto.nome}
          <BotaoFavoritar produtoId={produto.id} />
        </li>
      ))}
    </ul>
  );

}
```

```typescript
// app/produtos/BotaoFavoritar.tsx  (Client Component)
"use client";

import { useState } from "react";

export default function BotaoFavoritar({ produtoId }: { produtoId: string }) {

  const [favorito, setFavorito] = useState(false);

  return (
    <button onClick={() => setFavorito(!favorito)}>
      {favorito ? "Favorito" : "Favoritar"}
    </button>
  );

}
```

```
ProdutosPage (Server)

   │ busca dados no servidor

   ▼

Lista de produtos (HTML)

   │

   └── BotaoFavoritar (Client)

          interatividade

          no navegador
```

Só o botão envia JavaScript ao navegador; a lista e a busca de dados permanecem no servidor.

---

# Passando Server Components como children

Um Client Component **não pode importar** um Server Component, mas pode **receber um Server Component como `children`** (ou outra prop). Isso mantém o conteúdo no servidor.

```typescript
// Client Component
"use client";

export default function Modal({ children }: { children: React.ReactNode }) {

  const [aberto, setAberto] = useState(false);

  return (
    <div>
      <button onClick={() => setAberto(!aberto)}>Abrir</button>
      {aberto && <div>{children}</div>}
    </div>
  );

}
```

```typescript
// Server Component
export default async function Pagina() {
  return (
    <Modal>
      <ConteudoPesadoDoServidor />
    </Modal>
  );
}
```

Esse é o mesmo princípio da técnica de `children` como otimização, vista em **Context API + Re-render**.

---

# Serialização — o que pode atravessar a fronteira

Props passadas de um Server Component para um Client Component precisam ser **serializáveis** (strings, números, objetos simples, arrays, datas…).

```typescript
// Funciona
<BotaoFavoritar produtoId="123" />

// Não funciona: funções não são serializáveis
<BotaoFavoritar onClick={() => console.log("oi")} />
```

Funções comuns não podem ser passadas do servidor para o cliente. Para executar lógica no servidor a partir do cliente, usam-se **Server Actions**.

---

# Context em Client Components

Como `useContext` só funciona em Client Components, Providers (tema, autenticação, React Query, Redux) devem ser Client Components, envolvendo a aplicação no layout.

```typescript
// app/providers.tsx
"use client";

import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useState } from "react";

export default function Providers({ children }: { children: React.ReactNode }) {

  const [queryClient] = useState(() => new QueryClient());

  return (
    <QueryClientProvider client={queryClient}>
      {children}
    </QueryClientProvider>
  );

}
```

```typescript
// app/layout.tsx  (Server Component)
import Providers from "./providers";

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="pt-BR">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
```

Como `children` continua sendo repassado, o restante da aplicação **permanece Server Component**, mesmo dentro do Provider.

---

# Busca de dados e cache

No App Router, o `fetch` pode ser feito direto em Server Components, e o Next.js oferece controle sobre cache e revalidação.

```typescript
// Dados dinâmicos: sempre busca de novo
const res = await fetch("https://api.exemplo.com/pedidos", {
  cache: "no-store",
});

// Revalida a cada 60 segundos
const res = await fetch("https://api.exemplo.com/produtos", {
  next: { revalidate: 60 },
});
```

O comportamento padrão de cache mudou entre versões do Next.js. Vale confirmar na documentação da versão em uso quais requisições são cacheadas por padrão.

---

# Server Actions

**Server Actions** são funções que rodam **no servidor**, mas podem ser chamadas a partir de formulários ou de Client Components, sem criar um endpoint de API manualmente.

```typescript
// app/produtos/actions.ts
"use server";

import { db } from "@/lib/db";
import { revalidatePath } from "next/cache";

export async function criarProduto(formData: FormData) {

  const nome = formData.get("nome") as string;

  await db.produto.create({ data: { nome } });

  revalidatePath("/produtos");

}
```

```typescript
// app/produtos/novo/page.tsx
import { criarProduto } from "../actions";

export default function NovoProdutoPage() {
  return (
    <form action={criarProduto}>
      <input name="nome" />
      <button type="submit">Criar</button>
    </form>
  );
}
```

O `revalidatePath` cumpre um papel parecido com o `invalidateQueries` do React Query: marca os dados da rota como desatualizados após uma alteração.

**Atenção:** Server Actions são endpoints públicos na prática. Sempre **valide os dados** (por exemplo, com Zod) e **verifique autenticação/autorização** dentro da action.

---

# Streaming e Suspense

O Next.js usa **streaming**: partes da página podem ser enviadas ao navegador conforme ficam prontas, em vez de esperar tudo.

```typescript
import { Suspense } from "react";

export default function DashboardPage() {
  return (
    <div>
      <h1>Dashboard</h1>

      <Suspense fallback={<p>Carregando vendas...</p>}>
        <VendasRecentes />   {/* Server Component async e lento */}
      </Suspense>

      <Suspense fallback={<p>Carregando pedidos...</p>}>
        <PedidosPendentes />
      </Suspense>
    </div>
  );
}
```

O título aparece imediatamente, e cada bloco entra assim que seus dados chegam — o mesmo conceito de granularidade de Suspense visto anteriormente.

---

# Comparando os conceitos

| Conceito | Objetivo |
|---------|----------|
| App Router | Roteamento por pastas, com layouts e arquivos especiais |
| Server Component | Renderizar no servidor, sem enviar JS ao navegador |
| Client Component | Adicionar interatividade, hooks e APIs do navegador |
| Server Action | Executar lógica no servidor a partir de formulários/eventos |
| Streaming/Suspense | Enviar a página em partes, conforme os dados ficam prontos |

---

# Exemplo prático

Imagine uma página de produtos com busca e botão de favoritar.

```
app/produtos/page.tsx (Server)

        │

        ▼

Busca produtos direto no banco

        │

        ▼

Renderiza a lista em HTML

        │

        ├── <CampoBusca />      (Client: useState, onChange)

        │

        └── <BotaoFavoritar />  (Client: onClick)

        │

        ▼

Usuário clica em "Favoritar"

        │

        ▼

Server Action grava no banco

        │

        ▼

revalidatePath atualiza a lista
```

---

# Server Component x Client Component

É comum confundir os dois.

| Server Component | Client Component |
|----------|----------|
| Padrão no App Router | Exige `"use client"` |
| Roda apenas no servidor | Renderiza no servidor (HTML inicial) **e** no navegador |
| Não envia JS do componente ao cliente | Envia JS e é hidratado no navegador |
| Pode ser `async` e acessar banco/segredos | Não deve acessar segredos |
| Sem hooks de estado/efeito | Pode usar todos os hooks |

---

# App Router x Pages Router

| App Router (`app/`) | Pages Router (`pages/`) |
|----------|----------|
| Server Components por padrão | Componentes de cliente por padrão |
| Layouts aninhados e persistentes | Layout via `_app` / composição manual |
| Busca de dados com `async/await` no componente | `getServerSideProps`, `getStaticProps` |
| `loading.tsx`, `error.tsx` nativos | Tratamento manual |
| Modelo atual, recomendado para novos projetos | Modelo anterior, ainda suportado |

---

# Boas práticas

- Mantenha componentes como **Server Components** por padrão e adicione `"use client"` só quando necessário.
- Empurre o `"use client"` para as **folhas** da árvore, mantendo o máximo possível no servidor.
- Busque dados no **Server Component**, o mais perto possível de onde são usados.
- Use `Suspense` e `loading.tsx` para exibir partes da página conforme ficam prontas.
- Nunca importe segredos ou código exclusivo de servidor em Client Components.
- Valide dados e verifique permissões dentro de toda **Server Action**.
- Coloque Providers (Context, React Query, Redux) em um Client Component separado e use-o no layout.
- Passe para Client Components apenas props **serializáveis**.
- Consulte a documentação da versão do Next.js em uso, pois comportamentos de cache e APIs mudam entre versões.

---

# Resumo

| Conceito | Resolve |
|---------|----------|
| App Router | Estrutura de rotas, layouts e estados de UI por pastas |
| Server Components | Menos JavaScript no cliente e acesso seguro a dados |
| Client Components | Interatividade, hooks e eventos do navegador |
| Server Actions | Mutações no servidor sem criar endpoints manualmente |

---

# Fluxo mental

```
Preciso criar um componente...

            │

   ┌────────┼────────┐

   ▼        ▼        ▼

Só exibe    Precisa de     Precisa de
dados /     estado,        segredos /
busca       eventos ou     banco de
dados       APIs do        dados
            navegador

   │        │        │

Server     Client      Server
Component  Component   Component
           ("use client")
```

---

# Referências

- Documentação oficial do Next.js — App Router: https://nextjs.org/docs/app
- Server and Client Components: https://nextjs.org/docs/app/getting-started/server-and-client-components
- Server Actions e Mutations: https://nextjs.org/docs/app/getting-started/updating-data
- React — Server Components: https://react.dev/reference/rsc/server-components

---

# Next.js e Testes de Frontend - Semana 2 — SSR,SSG,ISR na prática

# Next.js

# SSR, SSG, ISR e CSR

Uma das decisões mais importantes ao construir uma aplicação Next.js é **quando e onde cada página é renderizada**. O Next.js oferece diferentes estratégias de renderização, cada uma com um equilíbrio diferente entre **performance**, **atualidade dos dados** e **custo de servidor**.

As quatro estratégias são:

- **SSG (Static Site Generation)**: a página é gerada **uma vez, no build**, e servida como arquivo estático.
- **SSR (Server-Side Rendering)**: a página é gerada **a cada requisição**, no servidor.
- **ISR (Incremental Static Regeneration)**: a página é estática, mas **regenerada em segundo plano** de tempos em tempos (ou sob demanda).
- **CSR (Client-Side Rendering)**: o **navegador** monta a página (ou parte dela) com JavaScript, buscando os dados depois que a página carrega.

---

# Por que isso importa?

Imagine um e-commerce com página inicial, catálogo, detalhe de produto e área do cliente.

Usando a mesma estratégia para tudo:

- páginas que raramente mudam (ex.: "Sobre nós") sendo geradas a cada acesso, gastando servidor à toa;
- páginas com dados em tempo real (ex.: estoque, preço) servidas desatualizadas;
- páginas com milhares de produtos exigindo um build gigantesco;
- SEO e velocidade de carregamento comprometidos.

Escolhendo a estratégia certa para cada página:

- páginas estáticas servidas por CDN, quase instantâneas;
- páginas dinâmicas sempre com dados atualizados;
- catálogos grandes atualizados sem refazer o site inteiro;
- melhor equilíbrio entre custo, velocidade e frescor dos dados.

---

# Visão geral

```
Estratégias de renderização

        │

 ┌──────┼──────┬────────┐

 ▼      ▼      ▼        ▼

SSG     ISR    SSR      CSR

(build) (build + (cada   (no
         revalida) requisição) navegador)
```

```
Mais estático / mais rápido          Mais dinâmico / mais atual

SSG  →  ISR  →  SSR  →  CSR
```

---

# Pré-requisito — Onde acontece a renderização

```
SSG

↓

Build (uma vez)

↓

HTML pronto, servido por CDN

SSR

↓

Requisição chega

↓

Servidor gera o HTML na hora

CSR

↓

Navegador recebe um "casco" vazio

↓

JavaScript busca os dados e monta a tela
```

---

# SSG — Static Site Generation

No **SSG**, o HTML da página é gerado **durante o build** (`next build`) e reaproveitado para todos os visitantes, como um arquivo estático servido por CDN.

```
next build

        │

        ▼

Busca dados e gera o HTML

        │

        ▼

Arquivos estáticos

        │

        ▼

Visitante acessa

↓

CDN entrega o HTML pronto

(sem processar nada)
```

No **App Router**, uma página sem dados dinâmicos é estática por padrão:

```typescript
// app/sobre/page.tsx
export default function SobrePage() {
  return (
    <div>
      <h1>Sobre nós</h1>
      <p>Conteúdo que raramente muda.</p>
    </div>
  );
}
```

Uma página com busca de dados também pode ser estática, desde que a busca possa ser feita no build:

```typescript
// app/blog/page.tsx
export default async function BlogPage() {

  const posts = await fetch("https://api.exemplo.com/posts", {
    cache: "force-cache",
  }).then((res) => res.json());

  return (
    <ul>
      {posts.map((post: Post) => (
        <li key={post.id}>{post.titulo}</li>
      ))}
    </ul>
  );

}
```

---

# SSG com rotas dinâmicas (generateStaticParams)

Para rotas como `/blog/[slug]`, o Next.js precisa saber **quais páginas gerar** no build. Isso é feito com `generateStaticParams`.

```typescript
// app/blog/[slug]/page.tsx

export async function generateStaticParams() {

  const posts = await fetch("https://api.exemplo.com/posts").then((res) =>
    res.json()
  );

  return posts.map((post: Post) => ({ slug: post.slug }));

}

export default async function PostPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {

  const { slug } = await params;
  const post = await buscarPost(slug);

  return <article>{post.conteudo}</article>;

}
```

```
Build

↓

generateStaticParams retorna

["ola-mundo", "nextjs", "react"]

↓

Gera 3 páginas estáticas:

/blog/ola-mundo
/blog/nextjs
/blog/react
```

---

# Vantagens e limitações do SSG

**Vantagens:**

- carregamento extremamente rápido (HTML pronto, servido por CDN);
- baixo custo de servidor (nada é processado por requisição);
- ótimo para SEO;
- alta disponibilidade e escalabilidade.

**Limitações:**

- os dados ficam **congelados** até o próximo build;
- sites com muitas páginas podem ter builds longos;
- não serve para conteúdo personalizado por usuário.

---

# Quando usar SSG?

Utilize quando:

- o conteúdo **muda pouco** (páginas institucionais, documentação, posts de blog);
- o conteúdo é **igual para todos** os visitantes;
- a velocidade e o SEO são prioridade.

---

# SSR — Server-Side Rendering

No **SSR**, o HTML é gerado **no servidor a cada requisição**, sempre com os dados mais atuais.

```
Visitante acessa a página

        │

        ▼

Servidor recebe a requisição

        │

        ▼

Busca dados atualizados

        │

        ▼

Gera o HTML na hora

        │

        ▼

Envia ao navegador
```

No App Router, uma página vira dinâmica (SSR) quando usa **dados dinâmicos**, como `cookies()`, `headers()`, `searchParams`, ou um `fetch` sem cache.

```typescript
// app/pedidos/page.tsx

export default async function PedidosPage() {

  const pedidos = await fetch("https://api.exemplo.com/pedidos", {
    cache: "no-store",
  }).then((res) => res.json());

  return (
    <ul>
      {pedidos.map((pedido: Pedido) => (
        <li key={pedido.id}>{pedido.numero}</li>
      ))}
    </ul>
  );

}
```

Também é possível forçar o comportamento da rota inteira:

```typescript
export const dynamic = "force-dynamic";
```

---

# SSR com dados do usuário

```typescript
// app/painel/page.tsx
import { cookies } from "next/headers";

export default async function PainelPage() {

  const cookieStore = await cookies();
  const token = cookieStore.get("session_token")?.value;

  const dados = await buscarDadosDoUsuario(token);

  return <h1>Olá, {dados.nome}</h1>;

}
```

Ao usar `cookies()`, o Next.js entende que a página **depende da requisição** e a renderiza dinamicamente. Esse é um caso clássico de SSR: conteúdo **personalizado por usuário**, conectando com o tema de **cookies seguros**.

---

# Vantagens e limitações do SSR

**Vantagens:**

- dados sempre atualizados;
- permite conteúdo personalizado por usuário;
- bom para SEO (o HTML já vem completo).

**Limitações:**

- mais lento que SSG (o servidor precisa processar cada requisição);
- maior custo de servidor;
- o tempo de resposta depende da velocidade das APIs/banco usados.

---

# Quando usar SSR?

Utilize quando:

- os dados **mudam a todo momento** (estoque, cotações, feeds);
- o conteúdo é **personalizado por usuário** (painel, carrinho, perfil);
- a página depende de informações da **requisição** (cookies, headers, parâmetros de busca).

---

# ISR — Incremental Static Regeneration

O **ISR** combina o melhor dos dois mundos: a página é **estática** (rápida, servida por CDN), mas é **regenerada em segundo plano** depois de um tempo, sem precisar refazer o build do site inteiro.

```
Build

↓

Página estática gerada

        │

        ▼

Visitantes recebem

a versão em cache (rápido)

        │

        ▼

Passou o tempo de revalidação?

   │           │
  Não          Sim

   ▼            ▼

Continua      Próxima visita recebe a
servindo      versão antiga e dispara a
a mesma       regeneração em segundo plano

                    │
                    ▼

              Nova versão fica
              disponível para
              as próximas visitas
```

---

# ISR por tempo (time-based)

```typescript
// app/produtos/page.tsx

export const revalidate = 60; // regenera no máximo a cada 60 segundos

export default async function ProdutosPage() {

  const produtos = await fetch("https://api.exemplo.com/produtos").then((res) =>
    res.json()
  );

  return (
    <ul>
      {produtos.map((produto: Produto) => (
        <li key={produto.id}>{produto.nome}</li>
      ))}
    </ul>
  );

}
```

Ou definindo o tempo diretamente no `fetch`:

```typescript
const produtos = await fetch("https://api.exemplo.com/produtos", {
  next: { revalidate: 60 },
}).then((res) => res.json());
```

---

# ISR sob demanda (on-demand)

Em vez de esperar um tempo, é possível **forçar a regeneração** quando algo muda (ex.: um produto foi editado).

```typescript
// app/produtos/actions.ts
"use server";

import { revalidatePath, revalidateTag } from "next/cache";

export async function atualizarProduto(id: string, dados: DadosProduto) {

  await db.produto.update({ where: { id }, data: dados });

  revalidatePath("/produtos");          // regenera uma rota
  revalidateTag("produtos");            // regenera tudo marcado com essa tag

}
```

```typescript
// uso de tags no fetch
const produtos = await fetch("https://api.exemplo.com/produtos", {
  next: { tags: ["produtos"] },
});
```

A revalidação sob demanda segue a mesma ideia do `invalidateQueries` do React Query: o cache é marcado como desatualizado quando uma mutação acontece.

---

# Páginas dinâmicas não geradas no build

Para sites com milhares de páginas (ex.: catálogo com 50 mil produtos), não é viável gerar todas no build. Com ISR, é possível gerar **apenas as principais** no build e as demais **na primeira visita**.

```typescript
export const dynamicParams = true; // padrão: gera sob demanda as rotas não listadas

export async function generateStaticParams() {
  const maisVendidos = await buscarMaisVendidos(100);
  return maisVendidos.map((p) => ({ id: p.id }));
}
```

```
Build gera os 100 mais vendidos

        │

        ▼

Visitante acessa um produto

que não foi gerado

        │

        ▼

Next.js gera a página na hora,

guarda em cache

        │

        ▼

Próximas visitas recebem

a versão estática
```

---

# Vantagens e limitações do ISR

**Vantagens:**

- velocidade de página estática com dados razoavelmente atuais;
- não exige rebuild do site inteiro para atualizar conteúdo;
- escala bem para catálogos grandes;
- baixo custo de servidor.

**Limitações:**

- os dados podem ficar **levemente desatualizados** até a revalidação;
- não serve para conteúdo personalizado por usuário;
- o comportamento depende da plataforma de hospedagem (cache em CDN, funções serverless).

---

# Quando usar ISR?

Utilize quando:

- o conteúdo muda com alguma frequência, mas **não precisa ser em tempo real** (catálogo, notícias, listagens);
- há **muitas páginas**, e gerar todas no build é inviável;
- quer a velocidade do estático sem abrir mão de atualizações.

---

# CSR — Client-Side Rendering

No **CSR**, o servidor envia um HTML "casco" (quase vazio) e o **navegador** executa o JavaScript, busca os dados na API e monta a interface. É o modelo clássico das SPAs em React.

```
Visitante acessa a página

        │

        ▼

Servidor envia HTML mínimo

+ bundle JavaScript

        │

        ▼

Navegador baixa e executa o JS

        │

        ▼

useEffect / React Query

busca os dados na API

        │

        ▼

Interface é montada

no navegador
```

No App Router, o CSR acontece dentro de **Client Components** (`"use client"`), geralmente com React Query ou `useEffect`.

```typescript
"use client";

import { useQuery } from "@tanstack/react-query";

export default function EstoqueAoVivo({ produtoId }: { produtoId: string }) {

  const { data, isLoading } = useQuery({
    queryKey: ["estoque", produtoId],
    queryFn: () => buscarEstoque(produtoId),
    refetchInterval: 10_000,
  });

  if (isLoading) return <span>Carregando...</span>;

  return <span>Em estoque: {data?.quantidade}</span>;

}
```

O dado é buscado **depois** que a página já carregou, e atualizado a cada 10 segundos, sem recarregar nada.

---

# CSR puro x CSR dentro do Next.js

Mesmo com `"use client"`, o Next.js ainda **pré-renderiza** o Client Component no servidor (HTML inicial) e depois o hidrata no navegador. O que caracteriza o CSR é **onde os dados são buscados**: no navegador, depois do carregamento.

Para trechos que dependem de APIs do navegador (`window`, `localStorage`) e **não devem** ser renderizados no servidor, é possível desativar o SSR do componente:

```typescript
import dynamic from "next/dynamic";

const MapaInterativo = dynamic(() => import("./MapaInterativo"), {
  ssr: false,
  loading: () => <p>Carregando mapa...</p>,
});
```

Aqui, o `dynamic` com `ssr: false` aplica o conceito de **Lazy Loading** visto anteriormente: o componente só é carregado e renderizado no navegador.

---

# Vantagens e limitações do CSR

**Vantagens:**

- ótimo para **interatividade** e dados em tempo real (dashboards, chats, filtros dinâmicos);
- permite conteúdo **personalizado por usuário** sem exigir renderização no servidor;
- após o carregamento inicial, **navegações e atualizações são rápidas**, sem recarregar a página;
- reduz a carga do servidor de renderização (o trabalho fica no navegador).

**Limitações:**

- o usuário vê um **estado de carregamento** antes do conteúdo real aparecer;
- **SEO mais limitado**: o conteúdo só existe depois do JavaScript executar, e nem todo rastreador espera por isso;
- bundle JavaScript maior, impactando dispositivos e conexões mais lentas;
- risco de **"cascatas" de requisições** (um componente só busca dados depois que o anterior renderizou).

---

# Quando usar CSR?

Utilize quando:

- o conteúdo é **privado e específico do usuário**, sem necessidade de SEO (painéis internos, áreas logadas);
- os dados **mudam em tempo real** ou com alta frequência (estoque ao vivo, notificações, cotações);
- o trecho é **altamente interativo** (editores, mapas, gráficos, filtros dinâmicos);
- depende de **APIs do navegador** (`localStorage`, geolocalização, `window`).

**Evite** para conteúdo público que precisa de SEO e carregamento rápido, como páginas de produto, posts e páginas institucionais.

---

# Combinando estratégias na mesma página

O App Router permite misturar estratégias: a **estrutura** da página vem estática (SSG/ISR) e apenas os trechos vivos ou personalizados são buscados no navegador (CSR).

```typescript
// app/produtos/[id]/page.tsx  (Server Component, ISR)
export const revalidate = 300;

export default async function ProdutoPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {

  const { id } = await params;
  const produto = await buscarProduto(id);

  return (
    <div>
      <h1>{produto.nome}</h1>
      <p>{produto.descricao}</p>

      {/* trecho em CSR: dado em tempo real */}
      <EstoqueAoVivo produtoId={id} />
    </div>
  );

}
```

```
Página do produto

↓

Nome, descrição, imagens

(ISR: rápido, bom para SEO)

↓

Estoque ao vivo

(CSR: sempre atualizado,

dentro da página estática)
```

---

# Como o App Router decide entre estático e dinâmico?

No App Router, não existe mais `getStaticProps` ou `getServerSideProps`: o Next.js **infere** a estratégia pelo que a página usa.

```
A rota usa dados dinâmicos?

(cookies, headers, searchParams,

fetch com no-store)

        │

   ┌────┴────┐

  Sim        Não

   ▼          ▼

Dinâmica    Estática

(SSR)       (SSG)

            │
            ▼

     Tem revalidate?

            │
            ▼

         Sim: ISR
```

---

# Pages Router x App Router (como era antes)

No modelo anterior (`pages/`), cada estratégia tinha uma função própria.

```typescript
// SSG
export async function getStaticProps() {
  return { props: { posts } };
}

// SSR
export async function getServerSideProps(context) {
  return { props: { dados } };
}

// ISR
export async function getStaticProps() {
  return { props: { posts }, revalidate: 60 };
}
```

| Estratégia | Pages Router | App Router |
|---------|----------|----------|
| SSG | `getStaticProps` | Página sem dados dinâmicos / `force-cache` |
| SSR | `getServerSideProps` | Dados dinâmicos / `no-store` / `force-dynamic` |
| ISR | `getStaticProps` + `revalidate` | `export const revalidate` / `next: { revalidate }` |
| Rotas dinâmicas estáticas | `getStaticPaths` | `generateStaticParams` |

---

# Comparando as estratégias

| Aspecto | SSG | ISR | SSR | CSR |
|---------|:-------:|:-------:|:-------:|:-------:|
| Quando o HTML é gerado | No build | No build + regenerações | A cada requisição | No navegador |
| Velocidade de resposta | Máxima | Muito alta | Média | Depende do JS carregar |
| Atualidade dos dados | Congelada até o próximo build | Atualizada por tempo/evento | Sempre atual | Sempre atual |
| Custo de servidor | Mínimo | Baixo | Alto | Baixo (mas gasta API) |
| Conteúdo por usuário | Não | Não | Sim | Sim |
| SEO | Excelente | Excelente | Excelente | Mais limitado |

---

# Exemplo prático

Imagine um e-commerce.

```
Página "Sobre nós"

↓

SSG (muda raramente)

Página inicial e categorias

↓

ISR, revalidate: 300

(muda de vez em quando)

Detalhe do produto

↓

ISR com generateStaticParams

nos mais vendidos

+ revalidatePath ao editar

Preço/estoque em tempo real

↓

CSR com React Query

dentro da página estática

Carrinho e área do cliente

↓

SSR (depende de cookies/sessão)
```

---

# SSR x SSG

É comum confundir quando usar cada um.

| SSG | SSR |
|----------|----------|
| Gera no **build** | Gera a **cada requisição** |
| Mesmo HTML para todos | HTML pode variar por requisição/usuário |
| Dados "congelados" até o próximo build | Dados sempre atuais |
| Servido por CDN, muito rápido | Depende do tempo de processamento do servidor |

---

# ISR x SSR

| ISR | SSR |
|-----------|----------|
| Página estática, regenerada periodicamente | Página gerada a cada requisição |
| Pode servir dados levemente antigos | Sempre serve dados atuais |
| Custo baixo | Custo maior |
| Não personaliza por usuário | Pode personalizar por usuário |

---

# SSR x CSR

É comum confundir os dois, já que ambos lidam com dados dinâmicos.

| SSR | CSR |
|-----------|----------|
| O **servidor** busca os dados e gera o HTML | O **navegador** busca os dados e monta a interface |
| HTML já chega completo ao navegador | HTML chega "vazio" e é preenchido depois |
| Melhor para SEO e primeira renderização | Pior para SEO; mostra estado de carregamento |
| Maior custo de servidor | Menor custo de renderização no servidor |
| Ideal para páginas completas dependentes da requisição | Ideal para trechos interativos e dados em tempo real |

---

# revalidatePath x revalidateTag

| revalidatePath | revalidateTag |
|-----------|----------|
| Revalida uma **rota** específica | Revalida **todos os fetches** marcados com a tag |
| Simples quando a mudança afeta uma página | Melhor quando o mesmo dado aparece em várias páginas |
| `revalidatePath("/produtos")` | `revalidateTag("produtos")` |

---

# Boas práticas

- Comece pensando em **estático** e só torne dinâmico o que realmente precisa.
- Use **ISR** para conteúdo que muda com alguma frequência, mas não precisa ser em tempo real.
- Use **revalidação sob demanda** (`revalidatePath`/`revalidateTag`) quando o conteúdo mudar por uma ação (edição, publicação).
- Use `generateStaticParams` apenas para as rotas **mais importantes**, deixando as demais serem geradas sob demanda.
- Reserve **SSR** para páginas que dependem de cookies, headers, sessão ou dados em tempo real.
- Combine estratégias na mesma página: base estática + trechos em **CSR** para dados vivos.
- Evite CSR para conteúdo público que precisa de SEO; prefira SSG, ISR ou SSR.
- Em CSR, use React Query (cache, revalidação) em vez de `useEffect` + `fetch` manual.
- Use `dynamic(..., { ssr: false })` apenas para componentes que dependem do navegador.
- Evite cascatas de requisições no cliente: busque em paralelo ou mova a busca para o servidor.
- Nunca use SSG/ISR para conteúdo **personalizado por usuário** (corre o risco de servir dados de uma pessoa para outra).
- Confirme na documentação da versão do Next.js em uso quais comportamentos de cache são padrão, pois mudaram entre versões.
- Valide no build (`next build`): a saída indica quais rotas são estáticas, dinâmicas ou ISR.

---

# Resumo

| Conceito | Resolve |
|---------|----------|
| SSG | Páginas rápidas e baratas para conteúdo que muda pouco |
| SSR | Páginas sempre atuais e personalizadas por requisição |
| ISR | Velocidade do estático com atualização incremental |
| CSR | Dados vivos e específicos do usuário no navegador |

---

# Fluxo mental

```
Preciso renderizar uma página...

            │

   ┌────────┼────────┐

   ▼        ▼        ▼

Conteúdo    Conteúdo     Conteúdo
muda pouco  muda de vez  muda sempre
e é igual   em quando    ou depende
para todos               do usuário

   │        │        │

SSG        ISR        SSR
(build)    (revalidate) (por requisição)

            │
            ▼
   Trecho em tempo real
   dentro de uma página?
            │
            ▼
   CSR (Client Component
   + React Query)
```

---

# Referências

- Documentação oficial do Next.js — Rendering: https://nextjs.org/docs/app/building-your-application/rendering
- Caching e Revalidating: https://nextjs.org/docs/app/building-your-application/caching
- Incremental Static Regeneration: https://nextjs.org/docs/app/guides/incremental-static-regeneration
- generateStaticParams: https://nextjs.org/docs/app/api-reference/functions/generate-static-params

---

# Next.js e Testes de Frontend - Semana 3 — Jest + RTL

# Jest + React Testing Library

# Testes de Comportamento em React

O **Jest** é o framework de testes (runner, assertions e mocks) já visto no tema de Testes Unitários. A **React Testing Library (RTL)** é a biblioteca que complementa o Jest para **testar componentes React** de um jeito diferente do tradicional: em vez de verificar *como* o componente foi implementado, ela verifica *o que o usuário vê e faz*.

Esse é o conceito de **testes de comportamento**: o teste simula o uso real (ler texto, clicar, digitar) e confere o resultado na tela, sem depender de detalhes internos como estado, nomes de funções ou estrutura de componentes.

Os três pilares principais desse tema são:

- **Renderizar** o componente e **consultar** a tela (`render`, `screen`, queries).
- **Interagir** como o usuário (`userEvent`).
- **Esperar** mudanças assíncronas (`findBy`, `waitFor`) e **mockar** dependências.

---

# Por que testar comportamento?

Imagine uma aplicação React crescendo ao longo do tempo, com testes escritos sobre detalhes internos.

Testes focados em implementação (ex.: verificar o valor de um `useState`, chamar métodos de instância):

- quebram a cada refatoração, mesmo quando o comportamento não mudou;
- passam mesmo quando a tela está quebrada para o usuário;
- exigem manutenção constante e geram desconfiança nos testes.

Testes focados em comportamento:

- sobrevivem a refatorações (trocar `useState` por `useReducer`, dividir componentes);
- falham quando o usuário **realmente** seria prejudicado;
- servem como documentação do que a tela faz;
- dão confiança real para evoluir o código.

A frase que resume a filosofia da RTL: **"Quanto mais seus testes se parecem com o jeito que o software é usado, mais confiança eles podem dar."**

---

# Visão geral

```
Testes de componentes React

        │

 ┌──────┼────────┐

 ▼      ▼        ▼

Jest      RTL          user-event
(runner,  (render,     (interações
 mocks)   queries)      do usuário)
```

O **Jest** executa os testes e fornece os mocks, a **RTL** renderiza e consulta a tela, e o **user-event** simula o que o usuário faz.

---

# Instalação

```bash
npm install --save-dev jest jest-environment-jsdom \
  @testing-library/react @testing-library/jest-dom \
  @testing-library/user-event
```

Configuração do Jest (`jest.config.js`), usando o ambiente `jsdom` (simula o navegador):

```javascript
module.exports = {
  testEnvironment: "jsdom",
  setupFilesAfterEnv: ["<rootDir>/jest.setup.ts"],
};
```

```typescript
// jest.setup.ts
import "@testing-library/jest-dom";
```

O `jest-dom` adiciona matchers voltados ao DOM, como `toBeInTheDocument()` e `toBeDisabled()`.

Em projetos TypeScript, também é necessário um transformador (como `ts-jest` ou `babel-jest`/SWC), visto no tema de Jest.

---

# Anatomia de um teste com RTL

```typescript
import { render, screen } from "@testing-library/react";
import Saudacao from "./Saudacao";

describe("Saudacao", () => {

  it("deve exibir o nome do usuário", () => {

    render(<Saudacao nome="Sheila" />);

    expect(screen.getByText("Olá, Sheila!")).toBeInTheDocument();

  });

});
```

```
Arrange

↓

render(<Componente />)

Act

↓

interação do usuário

(se houver)

Assert

↓

expect(screen...)
```

- **render**: monta o componente em um DOM virtual.
- **screen**: objeto com as queries, para consultar o que está na tela.
- **expect + jest-dom**: confere o resultado.

---

# Queries: como encontrar elementos

A RTL oferece três "famílias" de queries, cada uma com um comportamento diferente quando o elemento **não existe**:

| Família | Se o elemento existe | Se não existe | Uso principal |
|---------|----------|----------|----------|
| `getBy...` | Retorna o elemento | **Lança erro** | Elemento que deve estar na tela agora |
| `queryBy...` | Retorna o elemento | Retorna `null` | Verificar que algo **não** está na tela |
| `findBy...` | Retorna o elemento (assíncrono) | Lança erro após o timeout | Elemento que **vai aparecer** depois |

Cada uma tem a versão `...AllBy...` para múltiplos elementos (`getAllByRole`, `queryAllByText`, `findAllByRole`).

---

# Prioridade das queries

A RTL recomenda buscar elementos **do jeito que o usuário (e tecnologias assistivas) os percebe**, nesta ordem de preferência:

```
1. getByRole          → botões, links, campos, títulos (preferida)

2. getByLabelText     → campos de formulário com label

3. getByPlaceholderText

4. getByText          → textos visíveis

5. getByDisplayValue  → valor atual de inputs

6. getByAltText       → imagens

7. getByTitle

8. getByTestId        → último recurso (data-testid)
```

```typescript
// Preferido: como o usuário enxerga
screen.getByRole("button", { name: /enviar/i });
screen.getByLabelText("E-mail");

// Último recurso: não representa nada para o usuário
screen.getByTestId("botao-enviar");
```

Usar `getByRole` ainda ajuda a garantir **acessibilidade**: se o elemento não é encontrado pelo papel (role) e nome, é provável que um leitor de tela também não o encontre.

---

# Problema — Teste focado em implementação

```typescript
function Contador() {

  const [valor, setValor] = useState(0);

  return (
    <div>
      <span>{valor}</span>
      <button onClick={() => setValor(valor + 1)}>Incrementar</button>
    </div>
  );

}
```

```typescript
// Frágil: depende de detalhes internos (fora do padrão da RTL)
const wrapper = shallow(<Contador />);
wrapper.instance().setState({ valor: 5 });
expect(wrapper.state("valor")).toBe(5);
```

Se o componente for refatorado para `useReducer`, esse teste quebra, mesmo com o comportamento **idêntico** para o usuário.

---

# Solução — Teste de comportamento

```typescript
import { render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import Contador from "./Contador";

describe("Contador", () => {

  it("deve incrementar o valor ao clicar no botão", async () => {

    const user = userEvent.setup();

    render(<Contador />);

    expect(screen.getByText("0")).toBeInTheDocument();

    await user.click(screen.getByRole("button", { name: /incrementar/i }));

    expect(screen.getByText("1")).toBeInTheDocument();

  });

});
```

O teste só descreve o que o usuário **vê** e **faz**. Qualquer forma de implementar o contador que preserve esse comportamento continua passando.

---

# userEvent: simulando o usuário

O `@testing-library/user-event` simula interações de forma mais próxima do navegador real do que o `fireEvent` (que dispara apenas um evento isolado).

```typescript
const user = userEvent.setup();

await user.click(botao);
await user.type(campo, "sheila@email.com");
await user.clear(campo);
await user.selectOptions(select, "admin");
await user.tab();
await user.keyboard("{Enter}");
await user.hover(elemento);
```

Todas as interações são **assíncronas** e devem ser aguardadas com `await`.

| userEvent | fireEvent |
|----------|----------|
| Simula a sequência real (foco, teclas, mouse) | Dispara um único evento isolado |
| Mais fiel ao comportamento do navegador | Mais "mecânico" |
| Recomendado pela RTL | Usar apenas quando `userEvent` não cobrir o caso |

---

# Testando um formulário

```typescript
function Login({ onEnviar }: { onEnviar: (dados: { email: string }) => void }) {

  const [email, setEmail] = useState("");

  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        onEnviar({ email });
      }}
    >
      <label htmlFor="email">E-mail</label>
      <input
        id="email"
        value={email}
        onChange={(e) => setEmail(e.target.value)}
      />
      <button type="submit">Entrar</button>
    </form>
  );

}
```

```typescript
it("deve enviar o e-mail digitado", async () => {

  const user = userEvent.setup();
  const onEnviar = jest.fn();

  render(<Login onEnviar={onEnviar} />);

  await user.type(screen.getByLabelText("E-mail"), "sheila@email.com");
  await user.click(screen.getByRole("button", { name: /entrar/i }));

  expect(onEnviar).toHaveBeenCalledWith({ email: "sheila@email.com" });

});
```

Aqui o `jest.fn()` (mock de função, visto no tema de Jest) verifica que o componente **comunicou a ação** para fora, sem testar detalhes internos.

---

# Verificando que algo NÃO está na tela

```typescript
// Errado: getBy lança erro quando não encontra
expect(screen.getByText("Erro")).not.toBeInTheDocument();

// Certo: queryBy retorna null
expect(screen.queryByText("Erro")).not.toBeInTheDocument();
```

Use `queryBy` sempre que a expectativa for a **ausência** do elemento.

---

# Testes assíncronos: findBy e waitFor

Quando o conteúdo aparece **depois** de uma ação assíncrona (requisição, timer), é necessário esperar.

```typescript
// findBy = getBy + espera (retorna uma Promise)
const mensagem = await screen.findByText("Cadastro realizado!");
expect(mensagem).toBeInTheDocument();
```

```typescript
import { waitFor } from "@testing-library/react";

await waitFor(() => {
  expect(screen.getByText("Cadastro realizado!")).toBeInTheDocument();
});
```

- **findBy**: ideal para esperar um elemento aparecer.
- **waitFor**: ideal para esperar **qualquer** condição ser verdadeira (repete a função até passar ou estourar o timeout).
- Evite `setTimeout` ou esperas fixas nos testes: use `findBy`/`waitFor`.

---

# Testando um componente que busca dados (mock de fetch)

```typescript
function ListaUsuarios() {

  const [usuarios, setUsuarios] = useState<Usuario[]>([]);
  const [carregando, setCarregando] = useState(true);
  const [erro, setErro] = useState(false);

  useEffect(() => {
    fetch("/api/usuarios")
      .then((res) => {
        if (!res.ok) throw new Error();
        return res.json();
      })
      .then(setUsuarios)
      .catch(() => setErro(true))
      .finally(() => setCarregando(false));
  }, []);

  if (carregando) return <p>Carregando...</p>;
  if (erro) return <p>Falha ao carregar</p>;

  return (
    <ul>
      {usuarios.map((u) => (
        <li key={u.id}>{u.nome}</li>
      ))}
    </ul>
  );

}
```

```typescript
describe("ListaUsuarios", () => {

  afterEach(() => {
    jest.restoreAllMocks();
  });

  it("deve exibir os usuários após o carregamento", async () => {

    jest.spyOn(global, "fetch").mockResolvedValue({
      ok: true,
      json: async () => [{ id: 1, nome: "Sheila" }],
    } as Response);

    render(<ListaUsuarios />);

    expect(screen.getByText("Carregando...")).toBeInTheDocument();

    expect(await screen.findByText("Sheila")).toBeInTheDocument();

  });

  it("deve exibir mensagem de erro quando a requisição falhar", async () => {

    jest.spyOn(global, "fetch").mockResolvedValue({
      ok: false,
    } as Response);

    render(<ListaUsuarios />);

    expect(await screen.findByText("Falha ao carregar")).toBeInTheDocument();

  });

});
```

O teste cobre os três estados que o usuário percebe: **carregando**, **sucesso** e **erro**.

---

# Mock de módulos (jest.mock)

Quando o componente depende de um módulo (serviço de API, hook próprio), é possível mockar o módulo inteiro.

```typescript
import { buscarUsuarios } from "../services/usuarios";

jest.mock("../services/usuarios");

const buscarUsuariosMock = jest.mocked(buscarUsuarios);

it("deve exibir os usuários retornados pelo serviço", async () => {

  buscarUsuariosMock.mockResolvedValue([{ id: 1, nome: "Sheila" }]);

  render(<ListaUsuarios />);

  expect(await screen.findByText("Sheila")).toBeInTheDocument();

});
```

**Dica:** para chamadas HTTP, muitos times preferem o **MSW (Mock Service Worker)**, que intercepta a requisição na rede em vez de mockar `fetch` ou módulos, deixando o teste ainda mais próximo do comportamento real.

---

# Testando componentes com Context, Redux e React Query

Componentes que dependem de Providers precisam ser renderizados **dentro** deles. Uma prática comum é criar uma função de render customizada.

```typescript
// test-utils.tsx
import { render } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

export function renderComProviders(ui: React.ReactElement) {

  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      {ui}
    </QueryClientProvider>
  );

}
```

```typescript
it("deve listar os usuários", async () => {

  renderComProviders(<ListaUsuarios />);

  expect(await screen.findByText("Sheila")).toBeInTheDocument();

});
```

- Crie um `QueryClient` **novo por teste**, para não vazar cache entre testes.
- Desative o `retry` nos testes, para que erros apareçam imediatamente.
- O mesmo padrão vale para `<Provider store={store}>` (Redux) ou Providers de Context/tema.

---

# Testando Custom Hooks

Hooks podem ser testados isoladamente com `renderHook`.

```typescript
import { renderHook, act } from "@testing-library/react";

function useContador(inicial = 0) {
  const [valor, setValor] = useState(inicial);
  const incrementar = () => setValor((v) => v + 1);
  return { valor, incrementar };
}

it("deve incrementar o valor", () => {

  const { result } = renderHook(() => useContador(5));

  act(() => {
    result.current.incrementar();
  });

  expect(result.current.valor).toBe(6);

});
```

O `act` garante que as atualizações de estado sejam processadas antes das verificações. Sempre que possível, prefira testar o hook **através de um componente** que o utilize, pois isso reflete melhor o uso real.

---

# Acessibilidade e o papel do getByRole

```typescript
screen.getByRole("heading", { name: /cadastro/i });
screen.getByRole("textbox", { name: /e-mail/i });
screen.getByRole("checkbox", { name: /aceito os termos/i });
screen.getByRole("alert");
screen.getByRole("button", { name: /salvar/i, hidden: false });
```

Se `getByRole` não encontra o elemento, a RTL mostra no erro **todos os roles disponíveis** na tela, o que ajuda a depurar. Para inspecionar o DOM durante o desenvolvimento do teste:

```typescript
screen.debug();                    // imprime o DOM atual
screen.logTestingPlaygroundURL();  // gera link do Testing Playground
```

---

# Quando usar Jest + RTL?

Utilize quando:

- quiser testar **componentes React** do ponto de vista do usuário;
- precisar de testes rápidos, que rodam no terminal e no CI sem abrir navegador;
- quiser proteger **fluxos de interface** (formulários, listas, estados de loading/erro);
- quiser validar **acessibilidade básica** através das queries por role.

**Não substitui:** testes **end-to-end** (Cypress, Playwright), que validam a aplicação inteira em um navegador real, incluindo rotas, back-end e integrações.

---

# Comparando os conceitos

| Conceito | Objetivo |
|---------|----------|
| Jest | Executar os testes, fornecer asserções e mocks |
| React Testing Library | Renderizar componentes e consultá-los como o usuário |
| jest-dom | Matchers específicos para o DOM |
| user-event | Simular interações realistas do usuário |
| findBy / waitFor | Aguardar mudanças assíncronas na tela |

---

# Exemplo prático

Imagine um formulário de login.

```
Teste "deve exibir erro com credenciais inválidas"

        │

        ▼

Mock da API retorna 401

        │

        ▼

render(<Login />)

        │

        ▼

user.type(email, senha)

        │

        ▼

user.click(botão "Entrar")

        │

        ▼

await findByRole("alert")

        │

        ▼

expect(alerta).toHaveTextContent(

"Credenciais inválidas")
```

```typescript
it("deve exibir erro com credenciais inválidas", async () => {

  const user = userEvent.setup();

  jest.spyOn(global, "fetch").mockResolvedValue({
    ok: false,
    status: 401,
  } as Response);

  render(<Login />);

  await user.type(screen.getByLabelText("E-mail"), "sheila@email.com");
  await user.type(screen.getByLabelText("Senha"), "errada");
  await user.click(screen.getByRole("button", { name: /entrar/i }));

  expect(await screen.findByRole("alert")).toHaveTextContent(
    "Credenciais inválidas"
  );

});
```

---

# getBy x queryBy x findBy

É comum confundir as três famílias.

| getBy | queryBy | findBy |
|----------|----------|----------|
| Síncrona | Síncrona | Assíncrona (Promise) |
| Lança erro se não encontrar | Retorna `null` se não encontrar | Lança erro se não aparecer no tempo |
| Elemento que **deve estar** na tela | Elemento que **não deve estar** na tela | Elemento que **vai aparecer** |

---

# Teste de implementação x Teste de comportamento

| Implementação | Comportamento |
|----------|----------|
| Verifica estado interno, props internas, métodos | Verifica o que aparece na tela e como reage a ações |
| Quebra ao refatorar sem mudar o resultado | Continua passando em refatorações seguras |
| Acoplado ao "como" | Focado no "o quê" |
| Pouca confiança de que a tela funciona | Alta confiança de que o usuário consegue usar |

---

# Testes unitários de função x testes de componente

Conectando com o tema de **Testes Unitários com Jest**:

| Teste de função (Jest puro) | Teste de componente (Jest + RTL) |
|----------|----------|
| Entrada → saída de uma função | Interação do usuário → resultado na tela |
| Ambiente `node` | Ambiente `jsdom` |
| Sem renderização | Renderiza o componente no DOM virtual |
| Ideal para regras de negócio e utilitários | Ideal para interfaces e fluxos de tela |

O **TDD** (Red-Green-Refactor) também funciona com RTL: escreva primeiro o teste descrevendo o comportamento esperado da tela, veja-o falhar, implemente o componente e depois refatore com segurança.

---

# Boas práticas

- Teste **comportamento**, não implementação: evite verificar estado interno ou nomes de funções.
- Prefira queries por **role** e **label**; use `getByTestId` apenas como último recurso.
- Use `userEvent` (com `await`) em vez de `fireEvent`.
- Use `findBy`/`waitFor` para conteúdo assíncrono; nunca esperas fixas com `setTimeout`.
- Use `queryBy` para verificar **ausência** de elementos.
- Mocke apenas as **fronteiras** (rede, serviços externos), não os componentes internos.
- Crie uma função de render com **Providers** para evitar repetição.
- Mantenha cada teste **independente**: limpe mocks (`restoreAllMocks`) e crie um novo `QueryClient` por teste.
- Escreva um teste por comportamento, com nomes descritivos ("deve exibir erro quando...").
- Use `screen.debug()` e o Testing Playground para depurar queries que não encontram o elemento.
- Combine com testes E2E para os fluxos críticos da aplicação.

---

# Resumo

| Conceito | Resolve |
|---------|----------|
| Jest | Execução dos testes, mocks e asserções |
| RTL (render, screen, queries) | Testar componentes pelo que o usuário vê |
| userEvent | Simular cliques, digitação e outras interações |
| findBy / waitFor | Lidar com conteúdo assíncrono |
| Render com Providers | Testar componentes que dependem de Context, Redux ou React Query |

---

# Fluxo mental

```
Preciso testar um componente...

            │

   ┌────────┼────────┐

   ▼        ▼        ▼

O que o     O que o        O que acontece
usuário     usuário        depois (async,
vê na       faz            erro, loading)
tela

   │        │        │

render +   userEvent   findBy /
getByRole             waitFor

            │
            ▼
   Depende de API ou Provider?
            │
            ▼
   Mockar a fronteira (fetch/MSW)
   e renderizar com Providers
```

---

# Referências

- React Testing Library — documentação oficial: https://testing-library.com/docs/react-testing-library/intro/
- Queries e prioridade: https://testing-library.com/docs/queries/about/#priority
- user-event: https://testing-library.com/docs/user-event/intro
- jest-dom: https://github.com/testing-library/jest-dom
- Jest — documentação oficial: https://jestjs.io/pt-BR/
- MSW (Mock Service Worker): https://mswjs.io/
- Kent C. Dodds — Common mistakes with React Testing Library: https://kentcdodds.com/blog/common-mistakes-with-react-testing-library
- video - https://www.youtube.com/watch?v=yV_61piC-nM&list=PLRVYQGMz5x2Y4NhqFI48usszCOtfPELM2&pp=0gcJCZAGa94AFGB0

---

# Next.js e Testes de Frontend - Semana 4 — Cypress + Storybook

# Cypress + Storybook

O **Cypress** e o **Storybook** atuam em camadas diferentes do front-end, mas se complementam muito bem:

- **Cypress**: ferramenta de **testes end-to-end (E2E)** e de **componentes**, que roda a aplicação em um **navegador real** e simula o usuário.
- **Storybook**: ferramenta para **desenvolver, documentar e testar componentes de UI de forma isolada**, fora da aplicação.

Enquanto o Jest + RTL (tema anterior) valida componentes no ambiente simulado `jsdom`, Cypress e Storybook trabalham com a interface **de verdade**, no navegador.

Os três pilares principais desse tema são:

- **Cypress E2E**: testar fluxos completos da aplicação.
- **Storybook**: catálogo isolado de componentes, com seus estados (stories).
- **Integração**: usar as stories como base para testes (interaction tests, Cypress Component Testing, testes visuais).

---

# Por que usar Cypress + Storybook?

Imagine uma aplicação React crescendo ao longo do tempo, com dezenas de telas e componentes.

Sem essas ferramentas:

- componentes só são vistos dentro de telas complexas, difíceis de reproduzir (ex.: estado de erro, lista vazia);
- designers e devs não têm um lugar único para ver e validar os componentes;
- fluxos críticos (login, checkout) só são testados manualmente, a cada release;
- bugs de integração entre front-end, rotas e API só aparecem em produção.

Com Cypress + Storybook:

- cada componente é desenvolvido e revisado **isoladamente**, em todos os seus estados;
- existe uma **documentação viva** da biblioteca de componentes;
- fluxos críticos são validados **automaticamente** em um navegador real;
- regressões visuais e de comportamento são detectadas antes do deploy.

---

# Visão geral

```
Qualidade de interface

        │

 ┌──────┼────────┐

 ▼      ▼        ▼

Storybook  Cypress      Cypress
(componente (E2E:        (Component
 isolado)   fluxos)       Testing)
```

```
Pirâmide de testes de front-end

        ▲

       E2E

     (Cypress)

   Componentes no navegador

(Storybook + Cypress CT)

 Componentes / unidade (jsdom)

     (Jest + RTL)
```

---

# Parte 1 — Storybook

# O que é o Storybook?

O **Storybook** é um ambiente separado da aplicação onde cada componente é renderizado **sozinho**, em diferentes estados, chamados de **stories**.

```
Aplicação

↓

Componente depende de rota,

API, login, estado global...

Storybook

↓

Componente renderizado sozinho,

com as props que você escolher
```

Cada **story** representa **um estado** do componente (ex.: botão primário, botão desabilitado, botão carregando).

---

# Instalação

```bash
npx storybook@latest init
npm run storybook
```

O comando detecta o framework (React, Next.js, Vite...) e configura tudo automaticamente. O Storybook abre em `http://localhost:6006`.

---

# Escrevendo uma Story (CSF)

Stories são escritas no formato **CSF (Component Story Format)**, com um arquivo `.stories.tsx` ao lado do componente.

```typescript
// Botao.tsx
type BotaoProps = {
  texto: string;
  variante?: "primario" | "secundario";
  desabilitado?: boolean;
  onClick?: () => void;
};

export default function Botao({
  texto,
  variante = "primario",
  desabilitado = false,
  onClick,
}: BotaoProps) {
  return (
    <button
      className={`botao botao--${variante}`}
      disabled={desabilitado}
      onClick={onClick}
    >
      {texto}
    </button>
  );
}
```

```typescript
// Botao.stories.tsx
import type { Meta, StoryObj } from "@storybook/react";
import Botao from "./Botao";

const meta: Meta<typeof Botao> = {
  title: "Componentes/Botao",
  component: Botao,
  tags: ["autodocs"],
  args: {
    texto: "Clique aqui",
  },
};

export default meta;

type Story = StoryObj<typeof Botao>;

export const Primario: Story = {
  args: { variante: "primario" },
};

export const Secundario: Story = {
  args: { variante: "secundario" },
};

export const Desabilitado: Story = {
  args: { desabilitado: true },
};
```

- **meta (export default)**: configuração do componente (título na árvore, componente, args padrão).
- **cada export nomeado**: uma story, com seus `args` (props).
- **tags: ["autodocs"]**: gera automaticamente uma página de documentação.

---

# Args, Controls e Docs

```
args       → as props do componente em cada story

Controls   → painel para alterar as props em tempo real,

             sem editar código

Docs       → página gerada com descrição, props e exemplos
```

O painel **Controls** é gerado a partir dos tipos TypeScript do componente, permitindo que designers, QAs e devs explorem os estados sem escrever código.

---

# Documentação viva

Com `autodocs`, cada componente ganha uma página com:

- descrição e exemplos renderizados;
- tabela de props (tipos, valores padrão);
- código de cada story.

Isso resolve o problema clássico de **documentação desatualizada**: a documentação é gerada a partir do **código real**.

---

# Decorators — fornecendo contexto

Componentes que dependem de Providers (tema, Router, React Query, Redux) precisam desse contexto dentro do Storybook. Para isso existem os **decorators**.

```typescript
// .storybook/preview.tsx
import type { Preview } from "@storybook/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";

const queryClient = new QueryClient();

const preview: Preview = {
  decorators: [
    (Story) => (
      <QueryClientProvider client={queryClient}>
        <Story />
      </QueryClientProvider>
    ),
  ],
};

export default preview;
```

É o mesmo conceito da função `renderComProviders` vista no tema de Jest + RTL.

---

# Interaction Tests (play function)

O Storybook permite descrever **interações** dentro da própria story, com a função `play`. Ela usa as mesmas APIs do Testing Library (`userEvent`, queries, `expect`) e roda no navegador, dentro do Storybook.

```typescript
import { within, userEvent, expect, fn } from "@storybook/test";

export const EnviandoFormulario: Story = {

  args: {
    onEnviar: fn(),
  },

  play: async ({ canvasElement, args }) => {

    const canvas = within(canvasElement);

    await userEvent.type(canvas.getByLabelText("E-mail"), "sheila@email.com");
    await userEvent.click(canvas.getByRole("button", { name: /entrar/i }));

    await expect(args.onEnviar).toHaveBeenCalledWith({
      email: "sheila@email.com",
    });

  },

};
```

Cada story com `play` vira, ao mesmo tempo, **documentação** e **teste**. Eles podem ser executados na linha de comando (e no CI) com o **test runner** do Storybook:

```bash
npm install --save-dev @storybook/test-runner
npx test-storybook
```

---

# Mock de API nas stories (MSW)

Componentes que buscam dados podem ter a rede simulada com o **MSW**, via addon do Storybook, mostrando estados difíceis de reproduzir na aplicação real.

```typescript
import { http, HttpResponse, delay } from "msw";

export const Carregando: Story = {
  parameters: {
    msw: {
      handlers: [
        http.get("/api/usuarios", async () => {
          await delay("infinite");
        }),
      ],
    },
  },
};

export const ComErro: Story = {
  parameters: {
    msw: {
      handlers: [
        http.get("/api/usuarios", () => new HttpResponse(null, { status: 500 })),
      ],
    },
  },
};
```

Assim, os estados **carregando**, **erro** e **lista vazia** viram stories fáceis de visualizar e revisar.

---

# Testes visuais e de acessibilidade

O Storybook se integra a ferramentas que complementam os testes funcionais:

- **Addon de acessibilidade (a11y)**: usa o axe para apontar problemas de contraste, labels e roles em cada story.
- **Testes visuais de regressão** (ex.: Chromatic, Percy): tiram "fotos" de cada story e comparam com a versão anterior, alertando quando algo mudou visualmente.

```
Mudança no CSS

        │

        ▼

Ferramenta de teste visual

compara as screenshots

das stories

        │

        ▼

Aponta o que mudou

para revisão humana
```

---

# Quando usar Storybook?

Utilize quando:

- houver uma **biblioteca de componentes** ou um design system;
- designers, QAs e devs precisarem revisar componentes sem subir a aplicação inteira;
- quiser documentar estados difíceis de reproduzir (erro, vazio, carregando);
- quiser testes visuais e de acessibilidade por componente.

**Evite** quando:

- o projeto for muito pequeno, com poucos componentes reutilizáveis (o custo de manutenção das stories pode não compensar).

---

# Parte 2 — Cypress

# O que é o Cypress?

O **Cypress** é uma ferramenta de testes que executa a aplicação em um **navegador real** (Chrome, Edge, Firefox) e simula o comportamento do usuário de ponta a ponta. Diferente do Jest + RTL, ele não usa `jsdom`: os testes rodam **dentro do navegador**, com a interface completa.

```
Jest + RTL

↓

Ambiente simulado (jsdom)

Rápido, focado em componentes

Cypress

↓

Navegador real

Aplicação completa, fluxos reais
```

---

# Instalação

```bash
npm install --save-dev cypress
npx cypress open
```

O comando `cypress open` abre o **Test Runner** interativo, com modo visual (viagem no tempo, snapshots de cada comando). Para o CI, usa-se o modo sem interface:

```bash
npx cypress run
```

---

# Anatomia de um teste E2E

```typescript
// cypress/e2e/login.cy.ts

describe("Login", () => {

  beforeEach(() => {
    cy.visit("/login");
  });

  it("deve fazer login com credenciais válidas", () => {

    cy.get("[data-cy=email]").type("sheila@email.com");
    cy.get("[data-cy=senha]").type("senha-correta");
    cy.get("[data-cy=entrar]").click();

    cy.url().should("include", "/dashboard");
    cy.contains("Bem-vinda, Sheila").should("be.visible");

  });

});
```

- **cy.visit**: abre uma página.
- **cy.get / cy.contains**: seleciona elementos.
- **.type / .click**: interações do usuário.
- **.should**: asserções (com **retry automático**).

---

# Retry automático

Os comandos e asserções do Cypress **repetem automaticamente** até passarem ou estourarem o tempo limite. Isso elimina a maior parte das esperas manuais.

```typescript
// Não é preciso "esperar" a lista carregar:
cy.get("[data-cy=lista] li").should("have.length", 5);
```

Não existe `sleep` ou `waitFor` explícito na maioria dos casos: o Cypress espera sozinho o elemento aparecer e a condição ser satisfeita.

---

# Seletores resilientes

Evite seletores frágeis, ligados à estilização ou à estrutura (`.btn-primary`, `div > span:nth-child(2)`). Prefira atributos dedicados a testes.

```typescript
// Frágil
cy.get(".btn.btn-primary.large").click();

// Resiliente
cy.get("[data-cy=enviar]").click();
```

```html
<button data-cy="enviar">Enviar</button>
```

Diferente da RTL (que prioriza roles e labels), a convenção mais comum no Cypress é usar **`data-cy`** (ou `data-testid`). Também é possível usar o plugin **Cypress Testing Library** para ter as queries `findByRole` e `findByLabelText` no Cypress.

---

# Interceptando a rede (cy.intercept)

O `cy.intercept` permite **observar e controlar** requisições HTTP, o que torna os testes mais rápidos e previsíveis.

```typescript
it("deve exibir a lista de usuários", () => {

  cy.intercept("GET", "/api/usuarios", {
    statusCode: 200,
    body: [{ id: 1, nome: "Sheila" }],
  }).as("buscarUsuarios");

  cy.visit("/usuarios");

  cy.wait("@buscarUsuarios");

  cy.contains("Sheila").should("be.visible");

});
```

```typescript
it("deve exibir mensagem de erro quando a API falhar", () => {

  cy.intercept("GET", "/api/usuarios", { statusCode: 500 });

  cy.visit("/usuarios");

  cy.contains("Falha ao carregar").should("be.visible");

});
```

- **Stub**: a resposta é controlada pelo teste (rápido, determinístico).
- **Spy**: a requisição real passa, mas o teste a observa (útil em testes com back-end real).

---

# Comandos customizados (login programático)

Repetir o login pela interface em todo teste é lento. Uma prática comum é logar **via API** e reaproveitar a sessão.

```typescript
// cypress/support/commands.ts
Cypress.Commands.add("login", (email: string, senha: string) => {

  cy.session([email, senha], () => {
    cy.request("POST", "/api/login", { email, senha }).then((res) => {
      window.localStorage.setItem("token", res.body.token);
    });
  });

});
```

```typescript
it("deve acessar o painel logado", () => {

  cy.login("sheila@email.com", "senha-correta");

  cy.visit("/painel");

  cy.contains("Meu painel").should("be.visible");

});
```

O `cy.session` guarda e restaura cookies/localStorage entre testes, evitando refazer o login. Ao testar autenticação, vale lembrar os cuidados vistos em **JWT e cookies seguros** (por exemplo, onde o token fica armazenado).

---

# Cypress Component Testing

Além do E2E, o Cypress permite testar **componentes isolados**, montando-os em um **navegador real** (diferente do `jsdom` do Jest).

```typescript
// Botao.cy.tsx
import Botao from "./Botao";

describe("Botao", () => {

  it("deve chamar onClick ao clicar", () => {

    const onClick = cy.stub().as("onClick");

    cy.mount(<Botao texto="Salvar" onClick={onClick} />);

    cy.contains("button", "Salvar").click();

    cy.get("@onClick").should("have.been.calledOnce");

  });

});
```

```bash
npx cypress open --component
```

Vantagem sobre o `jsdom`: o componente é renderizado com **CSS, layout e eventos reais do navegador**, o que importa para testar comportamento visual, foco, hover e responsividade.

---

# Reaproveitando Stories nos testes

As stories do Storybook podem ser reutilizadas como **fonte de estados** para os testes, evitando duplicar a configuração de cada cenário.

```typescript
import { composeStories } from "@storybook/react";
import * as stories from "./Botao.stories";

const { Primario, Desabilitado } = composeStories(stories);

it("deve renderizar o botão desabilitado", () => {

  cy.mount(<Desabilitado />);

  cy.get("button").should("be.disabled");

});
```

O `composeStories` aplica `args`, decorators e parâmetros da story, então o teste usa **o mesmo cenário** documentado no Storybook. Esse mesmo recurso funciona no Jest + RTL.

```
Story

↓ (única fonte do cenário)

Documentação (Storybook)

Teste de componente (Cypress / Jest)

Teste visual (Chromatic / Percy)
```

---

# Cypress no CI

```bash
npx cypress run --browser chrome
```

- gera **vídeos** e **screenshots** das falhas;
- pode ser paralelizado e integrado ao GitHub Actions, GitLab CI etc.;
- recomenda-se subir a aplicação (ou um ambiente de teste) antes e rodar os testes contra ela.

```
Pipeline de CI

        │

        ▼

Testes unitários (Jest + RTL)

rápidos, a cada commit

        │

        ▼

Build do Storybook + test-runner

        │

        ▼

Testes E2E (Cypress)

fluxos críticos

        │

        ▼

Deploy
```

---

# Boas práticas do Cypress

- Use seletores dedicados (`data-cy`), nunca classes de estilo.
- Teste **fluxos críticos** (login, cadastro, checkout), não cada detalhe visual.
- Use `cy.intercept` para tornar os testes **determinísticos** e rápidos.
- Logue via API (`cy.session`), não pela interface, em todo teste.
- Não dependa de dados que variam: crie/limpe os dados de teste (seed) antes de cada execução.
- Evite `cy.wait(2000)` com tempo fixo: use asserções e `cy.wait("@alias")`.
- Mantenha os testes **independentes**: cada um deve poder rodar sozinho.
- Não tente testar sites de terceiros ou fluxos fora do seu controle (ex.: login em provedores externos): faça stub do provedor.

---

# Boas práticas do Storybook

- Crie **uma story por estado relevante** (padrão, desabilitado, carregando, erro, vazio).
- Use **args** em vez de duplicar componentes em cada story.
- Use `autodocs` para manter a documentação sempre atualizada.
- Use **decorators** para fornecer Providers (tema, Router, React Query).
- Use `play` para stories que descrevem interações importantes.
- Ative o addon de **acessibilidade** e, se possível, testes visuais.
- Mantenha as stories **ao lado do componente**, no mesmo diretório.
- Não coloque lógica de negócio nas stories: elas devem descrever apenas **estados de UI**.

---

# Comparando as ferramentas

| Ferramenta | Objetivo |
|---------|----------|
| Jest + RTL | Testar componentes e lógica em ambiente simulado (`jsdom`), rápido |
| Storybook | Desenvolver, documentar e revisar componentes isolados |
| Cypress E2E | Testar fluxos completos da aplicação em navegador real |
| Cypress Component Testing | Testar componentes isolados em navegador real |

---

# Exemplo prático

Imagine um design system com um componente `FormularioLogin` e a tela de login que o utiliza.

```
FormularioLogin.stories.tsx

        │

        ▼

Stories: Padrão, ComErro,

Carregando, Desabilitado

        │

        ▼

play function: digita e envia,

verifica o onEnviar

        │

        ▼

Storybook test-runner roda

as stories no CI

        │

        ▼

Cypress E2E:

visita /login, faz login real,

espera o redirecionamento

para /dashboard

        │

        ▼

Chromatic compara os visuais

a cada Pull Request
```

---

# Cypress x Playwright

Vale conhecer a principal alternativa ao Cypress.

| Cypress | Playwright |
|-----------|----------|
| Interface de execução interativa (viagem no tempo) | Foco em execução por linha de comando e relatórios |
| Roda dentro do navegador | Controla o navegador de fora (via protocolo) |
| Excelente experiência de depuração | Suporte nativo a vários navegadores e abas |
| Maior comunidade de plugins | Execução paralela nativa e rápida |

Ambos são boas escolhas; a decisão costuma depender da experiência do time e dos navegadores que precisam ser cobertos.

---

# Storybook x Cypress Component Testing

| Storybook | Cypress Component Testing |
|----------|----------|
| Foco em **desenvolvimento, documentação e revisão** | Foco em **testes automatizados** |
| Catálogo navegável por designers e devs | Resultados no Test Runner e no CI |
| Testes via `play` function e test-runner | Testes com a API completa do Cypress |
| Stories servem de documentação e de cenário | Cenários descritos nos próprios testes (ou reaproveitados das stories) |

---

# Testes de interface: qual usar?

| Preciso validar... | Ferramenta indicada |
|---------|----------|
| Lógica de uma função ou hook | Jest |
| Comportamento de um componente (rápido) | Jest + RTL |
| Estados visuais e documentação de componentes | Storybook |
| Componente com CSS/layout reais | Cypress Component Testing |
| Fluxo completo (login, checkout) | Cypress E2E |
| Mudanças visuais não intencionais | Testes visuais (Chromatic/Percy) |

---

# Boas práticas gerais

- Siga a **pirâmide de testes**: muitos testes rápidos (Jest + RTL), menos E2E, apenas nos fluxos críticos.
- Use o Storybook como **fonte única** dos estados dos componentes.
- Mantenha E2E **poucos e estáveis**: eles são mais lentos e mais sujeitos a instabilidade (flakiness).
- Isole dependências externas (rede, provedores de login) com mocks e `cy.intercept`.
- Rode cada camada de teste no ponto certo do CI: unitários a cada commit, E2E antes do deploy.
- Não duplique cenários: se a story já descreve o estado, reaproveite-a nos testes.

---

# Resumo

| Conceito | Resolve |
|---------|----------|
| Storybook (stories) | Desenvolver e documentar componentes isolados |
| play function | Documentar e testar interações dentro da story |
| Cypress E2E | Validar fluxos completos em navegador real |
| cy.intercept | Controlar a rede e tornar os testes previsíveis |
| Cypress Component Testing | Testar componentes isolados com CSS/layout reais |

---

# Fluxo mental

```
Preciso garantir a qualidade da interface...

            │

   ┌────────┼────────┐

   ▼        ▼        ▼

Ver e       Testar um      Testar um
documentar  componente     fluxo completo
componentes isolado        da aplicação

   │        │        │

Storybook  Jest + RTL /   Cypress E2E
           Cypress CT

            │
            ▼
   Quero reaproveitar os cenários?
            │
            ▼
   composeStories (stories como
   fonte única dos estados)
```

---

# Referências

- Cypress — documentação oficial: https://docs.cypress.io/
- Cypress — Component Testing: https://docs.cypress.io/app/component-testing/get-started
- Cypress — Best Practices: https://docs.cypress.io/app/core-concepts/best-practices
- Storybook — documentação oficial: https://storybook.js.org/docs
- Storybook — Interaction Testing: https://storybook.js.org/docs/writing-tests/interaction-testing
- Chromatic (testes visuais): https://www.chromatic.com/
- MSW Storybook Addon: https://storybook.js.org/addons/msw-storybook-addon
- Vídeo storyBokk : https://www.youtube.com/watch?v=VmPbKj3uekE&pp=ygUPc3Rvcnlib29rIHJlYWN0

---
