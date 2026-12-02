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
- Vídeo storyBokk : https://www.youtube.com/watch?v=VmPbKj3uekE&pp=ygUPc3Rvcnlib29rIHJlYWN0

- Cypress — documentação oficial: https://docs.cypress.io/

- Cypress — Component Testing: https://docs.cypress.io/app/component-testing/get-started

- Cypress — Best Practices: https://docs.cypress.io/app/core-concepts/best-practices
- Storybook — documentação oficial: https://storybook.js.org/docs
- Storybook — Interaction Testing: https://storybook.js.org/docs/writing-tests/interaction-testing
- Chromatic (testes visuais): https://www.chromatic.com/
- MSW Storybook Addon: https://storybook.js.org/addons/msw-storybook-addon