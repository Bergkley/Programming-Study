# Task Manager — Cypress + Storybook

Aplicação React, TypeScript e Tailwind CSS para praticar testes de frontend e documentação de componentes.

## Instalação

```bash
npm install
```

## Comandos

| Comando | Descrição |
| --- | --- |
| `npm run dev` | Inicia a aplicação com Vite |
| `npm test` | Executa os testes unitários Jest |
| `npm run test:coverage` | Executa Jest com relatório de cobertura |
| `npm run test:cypress` | Executa todos os testes de componentes no Cypress |
| `npm run cypress:open` | Abre a interface do Cypress em modo componente |
| `npm run storybook` | Abre a documentação na porta 6006 |
| `npm run build-storybook` | Gera a documentação estática |
| `npm run build` | Gera o build de produção da aplicação |
| `npm run lint` | Valida o código com ESLint |

## Componentes documentados

- `TaskForm`: entrada e envio de novas tarefas.
- `TaskItem`: estados pendente/concluído e ações de alternar/excluir.
- `TaskList`: estado vazio, resumo de progresso e variações da lista.
- `LoadingSpinner`: estado de carregamento.
- `ErrorAlert`: estados visível e oculto.
- `TaskManager`: composição da página completa.

Cada página do Storybook inclui a descrição do componente, propriedades, controles e verificação de acessibilidade pelo addon a11y.

## Cobertura Cypress

Os testes em `cypress/component` exercitam cada componente isoladamente e também o fluxo integrado de criar, concluir e excluir uma tarefa. Os componentes são montados no navegador real usando o mesmo Vite e os mesmos estilos da aplicação.

