# Docker

# Imagens, Camadas e Multi-stage Build

O **Docker** é uma plataforma para empacotar uma aplicação junto com tudo que ela precisa para rodar (runtime, bibliotecas, configurações) em uma unidade padronizada, o **container**, que executa da mesma forma em qualquer ambiente.

Para dominar o Docker no dia a dia, três conceitos se conectam:

- **Imagens**: o "molde" imutável a partir do qual os containers são criados.
- **Camadas (layers)**: a forma como uma imagem é construída e armazenada, em partes reaproveitáveis.
- **Multi-stage build**: técnica para construir imagens **menores e mais seguras**, separando o ambiente de build do ambiente de execução.

---

# Por que isso importa?

Imagine uma aplicação Node.js/React que precisa ir para produção.

Sem entender imagens e camadas:

- imagens com **1 GB ou mais**, lentas para baixar, enviar e subir;
- cada pequena alteração no código refaz o `npm install` inteiro;
- ferramentas de build e código-fonte vão parar na imagem de produção;
- superfície de ataque maior (mais pacotes, mais vulnerabilidades).

Com bom uso de camadas e multi-stage build:

- imagens enxutas (muitas vezes dezenas de MB);
- builds rápidos, aproveitando cache;
- só o necessário para rodar vai para produção;
- deploys mais rápidos e mais seguros.

---

# Visão geral

```
Docker

        │

 ┌──────┼────────┐

 ▼      ▼        ▼

Imagens  Camadas    Multi-stage
         (layers)   build
```

```
Dockerfile

↓ docker build

Imagem

↓ docker run

Container
```

---

# Imagem x Container

É a distinção mais importante do Docker.

| Imagem | Container |
|---------|----------|
| Pacote **somente leitura**, com a aplicação e suas dependências | Instância **em execução** de uma imagem |
| Criada com `docker build` | Criado com `docker run` |
| Pode gerar vários containers | Cada container tem sua própria camada de escrita |
| Analogia: a **classe** ou o molde | Analogia: o **objeto** ou a instância |

---

# O que é uma Imagem?

Uma **imagem** é um pacote imutável que contém:

- um sistema de arquivos base (ex.: Alpine, Debian);
- o runtime (ex.: Node.js);
- as dependências da aplicação;
- o código da aplicação;
- metadados de execução (comando de início, portas, variáveis).

Imagens são identificadas por **nome e tag** e armazenadas em um **registry** (Docker Hub, GitHub Container Registry, ECR, etc.).

```
node:20-alpine
 │       │
 │       └── tag (versão/variante)
 └── nome da imagem
```

```bash
docker pull node:20-alpine
docker images
docker run --rm node:20-alpine node --version
```

---

# Tags e imagens base

A escolha da imagem base impacta diretamente o tamanho e a segurança.

| Imagem base | Características |
|---------|----------|
| `node:20` | Completa (Debian), maior (~1 GB), muitas ferramentas |
| `node:20-slim` | Debian enxuto, tamanho intermediário |
| `node:20-alpine` | Baseada em Alpine Linux, muito menor (dezenas de MB) |
| `distroless` | Sem shell nem gerenciador de pacotes, mínima e mais segura |

Boas práticas sobre tags:

- **evite `latest`** em produção: não é reprodutível;
- fixe a versão (`node:20.11-alpine`) para builds previsíveis;
- o Alpine usa `musl` em vez de `glibc`: alguns pacotes nativos podem se comportar de forma diferente, então vale testar.

---

# O que é o Dockerfile?

O **Dockerfile** é o arquivo de receita que descreve, passo a passo, como construir a imagem.

```dockerfile
FROM node:20-alpine

WORKDIR /app

COPY package*.json ./
RUN npm install

COPY . .

EXPOSE 3000

CMD ["node", "server.js"]
```

```bash
docker build -t minha-api:1.0 .
docker run -p 3000:3000 minha-api:1.0
```

---

# Principais instruções

- **FROM**: define a imagem base.
- **WORKDIR**: define o diretório de trabalho dentro da imagem.
- **COPY**: copia arquivos do projeto para a imagem.
- **RUN**: executa um comando **durante o build** (ex.: instalar dependências).
- **ENV**: define variáveis de ambiente.
- **EXPOSE**: documenta a porta usada pela aplicação.
- **CMD**: comando padrão ao **iniciar o container**.
- **ENTRYPOINT**: executável principal do container (CMD vira seus argumentos).
- **USER**: define o usuário que executa o processo.

**RUN x CMD:** `RUN` roda na construção da imagem e gera uma camada; `CMD` roda quando o container inicia e não gera camada.

---

# O que são Camadas (layers)?

Cada instrução do Dockerfile que altera o sistema de arquivos (`FROM`, `COPY`, `RUN`...) cria uma **camada** (layer): uma "fatia" **somente leitura** com as diferenças em relação à camada anterior.

```
Imagem final

┌──────────────────────────┐
│ COPY . .          (código)│  camada 5
├──────────────────────────┤
│ RUN npm install   (deps)  │  camada 4
├──────────────────────────┤
│ COPY package*.json        │  camada 3
├──────────────────────────┤
│ WORKDIR /app              │  camada 2
├──────────────────────────┤
│ FROM node:20-alpine       │  camada 1 (base)
└──────────────────────────┘
```

Ao rodar um container, o Docker adiciona uma fina **camada de escrita** no topo. Alterações feitas dentro do container ficam nessa camada e são perdidas quando o container é removido (por isso existem **volumes** para dados persistentes).

```bash
docker history minha-api:1.0   # lista as camadas e seus tamanhos
```

---

# Por que camadas importam: o cache de build

O Docker **reaproveita** camadas já construídas. Ao reconstruir a imagem, ele compara cada instrução:

```
Instrução igual

e arquivos copiados iguais?

   │           │
  Sim          Não

   ▼            ▼

Usa a camada   Reconstrói esta camada
do cache       E TODAS as seguintes
```

A regra fundamental: **quando uma camada é invalidada, todas as camadas abaixo dela também são reconstruídas.**

---

# Problema — Ordem ruim das instruções

```dockerfile
FROM node:20-alpine
WORKDIR /app

COPY . .
RUN npm install

CMD ["node", "server.js"]
```

Qualquer alteração em **qualquer arquivo** do projeto (uma linha de código) invalida o `COPY . .`, e com isso o `RUN npm install` roda de novo, reinstalando todas as dependências a cada build.

---

# Solução — Ordenar do que muda menos para o que muda mais

```dockerfile
FROM node:20-alpine
WORKDIR /app

# 1. Dependências mudam pouco: copia só os manifestos
COPY package*.json ./
RUN npm ci

# 2. Código muda sempre: vem depois
COPY . .

CMD ["node", "server.js"]
```

```
Mudou só o código-fonte

        │

        ▼

Camadas 1-3 (base, package.json,

npm ci) vêm do cache

        │

        ▼

Só a camada do COPY . .

é reconstruída

        │

        ▼

Build em segundos
```

O `npm ci` é preferível ao `npm install` em builds: instala exatamente o que está no `package-lock.json`, de forma reprodutível.

---

# .dockerignore

Assim como o `.gitignore`, o `.dockerignore` evita que arquivos desnecessários entrem no contexto de build e invalidem o cache.

```
node_modules
.git
.env
dist
coverage
*.md
Dockerfile
.dockerignore
```

Sem ele, `COPY . .` pode copiar `node_modules` local (de outro sistema operacional), o `.git` (pesado) e até **arquivos `.env` com segredos**.

---

# Reduzindo o tamanho das camadas

Como camadas são **aditivas**, apagar um arquivo em uma camada posterior **não diminui** a imagem: o arquivo continua existindo na camada anterior.

```dockerfile
# Ruim: o cache do apt fica gravado na camada do primeiro RUN
RUN apt-get update && apt-get install -y curl
RUN rm -rf /var/lib/apt/lists/*
```

```dockerfile
# Bom: instala e limpa na MESMA camada
RUN apt-get update \
 && apt-get install -y --no-install-recommends curl \
 && rm -rf /var/lib/apt/lists/*
```

Para Alpine:

```dockerfile
RUN apk add --no-cache curl
```

Outras práticas:

- agrupar comandos relacionados em um único `RUN` (com `&&`);
- instalar apenas dependências de produção quando possível (`npm ci --omit=dev`);
- nunca colocar segredos em camadas (`COPY .env`, `ENV SENHA=...`): **ficam registrados no histórico da imagem**.

---

# O problema que o Multi-stage Build resolve

Para construir uma aplicação, muitas vezes precisamos de ferramentas **pesadas** que não são necessárias para **executá-la**.

```
Aplicação React/TypeScript

        │

        ▼

Para BUILDAR precisa de:

Node, npm, TypeScript, bundler,

devDependencies, código-fonte

        │

        ▼

Para RODAR precisa apenas de:

os arquivos estáticos gerados

(ou do JS compilado + deps de produção)
```

Em um Dockerfile de estágio único, **tudo** (compilador, devDependencies, código-fonte, cache) vai para a imagem final.

---

# Problema — Imagem de estágio único

```dockerfile
FROM node:20
WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

CMD ["node", "dist/server.js"]
```

A imagem final carrega: o Node completo, **todas** as devDependencies (TypeScript, bundlers, testes), o código-fonte original e arquivos intermediários. Resultado típico: **1 GB ou mais**.

---

# Solução — Multi-stage Build

O multi-stage usa **vários `FROM`** no mesmo Dockerfile. Cada `FROM` inicia um novo estágio, e apenas o **último** vira a imagem final. Os estágios anteriores servem de "oficina" e podem passar artefatos adiante com `COPY --from`.

```dockerfile
# ---------- Estágio 1: build ----------
FROM node:20-alpine AS build
WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

# ---------- Estágio 2: produção ----------
FROM node:20-alpine AS producao
WORKDIR /app
ENV NODE_ENV=production

COPY package*.json ./
RUN npm ci --omit=dev

COPY --from=build /app/dist ./dist

USER node
EXPOSE 3000
CMD ["node", "dist/server.js"]
```

```
Estágio "build"

(Node + devDeps + código-fonte)

        │

        │ COPY --from=build /app/dist

        ▼

Estágio "producao"

(só deps de produção + dist)

        │

        ▼

Imagem final enxuta

(o estágio "build" é descartado)
```

- **AS build / AS producao**: dá nome ao estágio.
- **COPY --from=build**: copia arquivos de outro estágio.
- O estágio `build` **não entra** na imagem final: seu tamanho não pesa no resultado.

---

# Multi-stage para front-end (React + Nginx)

Um front-end React (SPA) gera apenas arquivos estáticos. Em produção, não é preciso ter Node: basta um servidor web leve.

```dockerfile
# ---------- Build ----------
FROM node:20-alpine AS build
WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

# ---------- Produção ----------
FROM nginx:alpine

COPY --from=build /app/dist /usr/share/nginx/html

EXPOSE 80
CMD ["nginx", "-g", "daemon off;"]
```

Resultado: a imagem final tem apenas o **Nginx + arquivos estáticos**, sem Node, sem `node_modules`, sem código-fonte. Costuma ficar na casa de **dezenas de MB**.

---

# Multi-stage para Next.js

O Next.js oferece o modo `standalone`, que gera uma saída mínima para produção.

```javascript
// next.config.js
module.exports = {
  output: "standalone",
};
```

```dockerfile
FROM node:20-alpine AS deps
WORKDIR /app
COPY package*.json ./
RUN npm ci

FROM node:20-alpine AS build
WORKDIR /app
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:20-alpine AS producao
WORKDIR /app
ENV NODE_ENV=production

COPY --from=build /app/public ./public
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static

USER node
EXPOSE 3000
CMD ["node", "server.js"]
```

Aqui há **três estágios**: instalar dependências (`deps`), compilar (`build`) e executar (`producao`), cada um aproveitando o cache de forma independente.

---

# Estágios de teste e build alvo (--target)

É possível ter estágios com finalidades diferentes e escolher qual construir.

```dockerfile
FROM node:20-alpine AS base
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .

FROM base AS test
RUN npm test

FROM base AS build
RUN npm run build

FROM node:20-alpine AS producao
# ...
```

```bash
docker build --target test -t minha-api:test .
docker build -t minha-api:1.0 .
```

Com `--target`, constrói-se apenas até o estágio desejado (por exemplo, rodar os testes no CI sem gerar a imagem de produção).

---

# Segurança em imagens

- Execute o processo como **usuário não-root** (`USER node`).
- Prefira imagens base **pequenas** (Alpine, slim, distroless): menos pacotes, menos vulnerabilidades.
- **Nunca** coloque segredos no Dockerfile (`ENV`, `ARG`, `COPY .env`): ficam gravados nas camadas. Passe-os em **tempo de execução** (variáveis de ambiente, secrets do orquestrador).
- Fixe versões das imagens base e **atualize-as** periodicamente.
- Escaneie imagens em busca de vulnerabilidades (`docker scout`, Trivy).

---

# Comandos úteis

```bash
docker build -t minha-api:1.0 .      # constrói a imagem
docker images                        # lista imagens locais
docker history minha-api:1.0         # mostra camadas e tamanhos
docker run -p 3000:3000 minha-api:1.0
docker ps                            # containers em execução
docker image prune                   # remove imagens não utilizadas
docker system df                     # uso de disco do Docker
```

---

# Quando usar multi-stage build?

Utilize quando:

- a aplicação tem uma etapa de **compilação** (TypeScript, bundlers, Next.js, Go, Java);
- quiser deixar a imagem final **menor e mais segura**;
- quiser separar **build, teste e produção** em um único Dockerfile;
- o ambiente de build exigir ferramentas que não devem ir para produção.

**Pode ser dispensado** em scripts simples, sem etapa de build, em que a imagem já é pequena por natureza.

---

# Comparando os conceitos

| Conceito | Objetivo |
|---------|----------|
| Imagem | Pacote imutável com a aplicação e suas dependências |
| Camada | Fatia reaproveitável (cache) que compõe a imagem |
| Dockerfile | Receita de construção da imagem |
| Multi-stage build | Separar build e execução para gerar imagens enxutas |
| .dockerignore | Manter o contexto de build limpo e o cache eficiente |

---

# Exemplo prático

Imagem de uma API Node.js/TypeScript.

```
Dockerfile de estágio único

↓

~1,1 GB

(Node completo, devDeps,

código-fonte, cache)

        │

        ▼ reordenar camadas

        ▼ + .dockerignore

Build incremental rápido

(npm ci só roda se o

package.json mudar)

        │

        ▼ multi-stage

        ▼ + node:20-alpine

        ▼ + npm ci --omit=dev

        ▼ + USER node

Imagem final

~150 MB ou menos,

sem ferramentas de build,

rodando como não-root
```

---

# Imagem x Camada

| Imagem | Camada |
|----------|----------|
| Conjunto completo, pronto para executar | Fatia individual (uma instrução do Dockerfile) |
| Identificada por nome:tag | Identificada por um hash |
| Enviada e baixada como um todo | Compartilhada e reaproveitada entre imagens |

Se duas imagens usam a mesma base (`node:20-alpine`), essa camada é **baixada e armazenada uma única vez**.

---

# RUN x CMD x ENTRYPOINT

| RUN | CMD | ENTRYPOINT |
|-----------|----------|----------|
| Executa durante o **build** | Executa ao **iniciar** o container | Executa ao **iniciar** o container |
| Gera uma camada | Define o comando padrão (substituível ao rodar) | Define o executável principal (mais rígido) |
| Ex.: `RUN npm ci` | Ex.: `CMD ["node", "server.js"]` | Ex.: `ENTRYPOINT ["node"]` |

---

# COPY x ADD

| COPY | ADD |
|-----------|----------|
| Apenas copia arquivos/pastas locais | Também extrai `.tar` e aceita URLs |
| Comportamento previsível | Comportamento "mágico", mais propenso a surpresas |
| **Preferido** na maioria dos casos | Use apenas quando precisar dos recursos extras |

---

# Boas práticas

- Ordene o Dockerfile do que **muda menos** para o que **muda mais** (aproveita o cache).
- Copie `package*.json` e instale dependências **antes** de copiar o restante do código.
- Use `npm ci` (e `--omit=dev` na imagem de produção) em vez de `npm install`.
- Use **multi-stage build** sempre que houver etapa de compilação.
- Escolha imagens base **pequenas** (Alpine, slim, distroless) e **fixe a versão**.
- Crie um `.dockerignore` para `node_modules`, `.git`, `.env` e artefatos de build.
- Combine comandos relacionados em um único `RUN` e limpe caches na mesma camada.
- Execute como **usuário não-root** (`USER node`).
- Nunca grave **segredos** em camadas; injete-os em tempo de execução.
- Use `docker history` e ferramentas de análise para identificar camadas grandes.
- Uma imagem, **um processo principal**: um container por responsabilidade.

---

# Resumo

| Conceito | Resolve |
|---------|----------|
| Imagem | Empacotar a aplicação de forma portátil e reprodutível |
| Camadas | Cache de build e reaproveitamento entre imagens |
| Ordem das instruções | Builds rápidos (invalida menos camadas) |
| Multi-stage build | Imagens finais menores, mais rápidas e mais seguras |
| .dockerignore + USER + sem segredos | Contexto limpo e imagem mais segura |

---

# Fluxo mental

```
Preciso containerizar minha aplicação...

            │

   ┌────────┼────────┐

   ▼        ▼        ▼

Build        Imagem       Imagem
demora       enorme       insegura
demais

   │        │        │

Ordenar    Multi-stage   Base pequena,
camadas    + base        USER não-root,
+ cache    enxuta        sem segredos
+ .dockerignore
```

---

# Referências

- Documentação oficial do Docker: https://docs.docker.com/
- Dockerfile reference: https://docs.docker.com/reference/dockerfile/
- Multi-stage builds: https://docs.docker.com/build/building/multi-stage/
- Build cache: https://docs.docker.com/build/cache/
- Boas práticas de build: https://docs.docker.com/build/building/best-practices/
- Next.js — Docker deployment: https://nextjs.org/docs/app/getting-started/deploying#docker

- Vídeo : https://www.youtube.com/watch?v=DdoncfOdru8