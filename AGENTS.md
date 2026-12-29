# AGENTS.md — Saiko System

Diretrizes técnicas, decisões arquiteturais e convenções de código para o repositório **Saiko System** (PWA para consulta de preços por código de barras e gestão de catálogo de produtos em lojas físicas).

---

## 1. Estrutura do Projeto

- `backend/` — API REST em Node.js + TypeScript (ESM) + Fastify + Prisma + PostgreSQL.
- `frontend/` — SPA/PWA em React + TypeScript + Vite + Tailwind CSS + shadcn/ui.
- `docker-compose.yml` — PostgreSQL local para desenvolvimento.

---

## 2. Modelo de Dados e Regras de Negócio

Hierarquia principal: `Product → Sku → Barcode`.

- **Unicidade de código de barras:** `Barcode.barcode` possui constraint `@unique`, garantindo mapeamento determinístico (um código de barras aponta para um único SKU). Erros de duplicidade devem retornar `409 Conflict` com mensagem amigável.
- **Unicidade de SKU:** não permitir o cadastro ou edição de um SKU com o código de outro, seja qual for o produto, sem diferenciar maiúsculas (`409 Conflict`). Os repetidos anteriores à regra continuam editáveis.
- **SKU automático:** sem código no cadastro, a API gera `MARCA-PRODUTO-VARIAÇÃO` (`src/lib/skuCode.ts`): três letras da marca, as iniciais do nome (ou três letras, se for uma palavra só) e a descrição, como `MAR-CSF-11`. Se o código já existir em qualquer produto, ganha um número no final. O código continua editável e não muda quando o produto é renomeado.
- **Produtos duplicados:** não permitir dois produtos com a mesma marca e o mesmo nome, ignorando maiúsculas, acentos e espaços extras, seja qual for a categoria (`409 Conflict`). Os duplicados anteriores à regra continuam editáveis.
- **Preço:** de R$ 0,01 a R$ 999.999,99, no SKU e no pedido de etiquetas (`backend/src/schemas/price.ts` e `frontend/src/lib/price.ts`: mudar os dois juntos).
- **Categorias:** não há tabela; a lista (`GET /products/categories`) são as categorias dos produtos cadastrados, e o `ADMIN` cria uma nova ao cadastrar ou editar um produto. A API reaproveita a grafia que já existe quando a diferença é só de maiúsculas, acentos ou espaços (`src/lib/category.ts`). Uma categoria sem produtos some da lista.
- **Descontos por forma de pagamento:** cada SKU guarda a porcentagem do débito, do pix e do dinheiro (`debitDiscount`, `pixDiscount`, `cashDiscount`), de 0 a 99,99 e com 0 como padrão. Só o `ADMIN` altera, no cadastro ou na edição do SKU. Cada desconto incide sobre o preço do SKU. Sem desconto no débito, o preço do débito é o do SKU. O scanner mostra os três preços quando o SKU tem algum desconto. As colunas de mesmo nome em `Product` não são mais usadas e serão removidas.
- **Exclusão transacional e limpeza de órfãos:** ao excluir um SKU (`DELETE /skus/:id`), remover primeiro os códigos de barras vinculados e, caso seja o último SKU do produto, excluir também o produto pai dentro da mesma transação (`prisma.$transaction`). Excluir um produto (`DELETE /products/:id`) apaga, na mesma transação, seus SKUs e códigos de barras.
- **Alterações simultâneas:** toda rota que muda produtos, SKUs ou preços, ou cadastra códigos de barras, grava por `changeCatalog` (`src/lib/catalog.ts`), que faz uma alteração por vez. Sem isso, duas ao mesmo tempo passariam juntas pelas conferências de repetidos.
- **Histórico de preço:** `PUT /skus/:id` grava em `PriceChange`, na mesma transação, o preço anterior, o novo e o nome de quem alterou, sempre que o preço muda. Só o `ADMIN` consulta (`GET /skus/:id/price-history`). O histórico é apagado junto com o SKU.
- **Preços da etiqueta:** o valor em 6x é o preço do SKU + 25%, o crédito à vista é o valor em 6x − 15%, e o débito é o preço do SKU menos o desconto do SKU no débito, o atual na hora da impressão. Um pedido sem SKU não tem desconto (`labelPrices.ts`, com a mesma regra em `frontend/src/lib/` e `backend/src/lib/`: mudar as duas juntas). As contas são em centavos inteiros, sem arredondar para real inteiro.
- **Pedidos de etiquetas (`/label-orders`):** qualquer usuário cria um pedido; o `COLABORADOR` só vê os próprios (os dos outros respondem `404`) e o `ADMIN` vê todos. Só quem fez o pedido o edita; quem o fez ou um `ADMIN` cancela; só o `ADMIN` conclui. Um pedido encerrado não muda mais (`409 Conflict`), e refazê-lo é criar outro. O pedido guarda o nome do produto, o preço e o nome de quem pediu na data em que foi feito.
- **Pedido de um SKU:** com `skuId`, a API usa o nome e o preço do catálogo, e não os enviados. Concluir um pedido com reajuste muda o preço do SKU e grava em `PriceChange`, na mesma transação. Se o preço do SKU mudou depois do pedido, a conclusão é recusada (`409 Conflict`), a menos que ele já seja o reajustado. Excluir o SKU só desfaz a ligação.
- **Reajuste:** preço + 20%, arredondado só nos centavos, calculado pela API e gravado no pedido (`src/lib/labelOrder.ts`).
- **Prazo dos pedidos:** os concluídos e cancelados há mais de 30 dias não aparecem na lista e são apagados quando alguém cria um pedido.
- **Impressão de etiquetas:** só o `ADMIN` imprime (`POST /label-orders/:id/print`), e só pedidos pendentes. Imprimir não conclui o pedido, só grava a data em `printedAt`, que a edição do pedido apaga. O nome na etiqueta (até 20 letras) vale só para a impressão e não muda o produto nem o pedido. Saem sempre fileiras completas de três.
- **Programa da loja (`backend/print-agent/`):** a API não alcança a impressora, então um programa no computador da loja busca os trabalhos em `/print-agent`, com a chave `PRINT_AGENT_TOKEN`, e os envia à porta 9100. A fila (`src/lib/printQueue.ts`) fica na memória e supõe uma única instância da API; sem o programa conectado, a impressão falha na hora em vez de ficar guardada. Os comandos TSPL e as posições ficam na API (`src/lib/labelTspl.ts`).
- **Controle de acesso (RBAC):** existem dois papéis (`ADMIN` e `COLABORADOR`). O `COLABORADOR` consulta o catálogo, mas só o `ADMIN` cria, edita e exclui. A validação de permissão é responsabilidade estrita do backend via hooks do Fastify (`requireAuth` e `requireAdmin`). Ocultar controles na interface é apenas UX e nunca substitui a verificação na API.
- **Limite de login:** cinco senhas erradas bloqueiam o usuário por 15 minutos (`429`), exista ele ou não (`src/lib/loginAttempts.ts`). Entrar ou ter a senha redefinida por um `ADMIN` zera a contagem, que fica na memória e supõe uma única instância da API.
- **Contas e sessões:** somente `ADMIN` cria, edita e exclui contas; qualquer usuário troca a própria senha em `PUT /auth/password`, informando a atual. O `requireAuth` confere o usuário no banco a cada requisição (papel atual e senha vigente), então trocar a senha ou excluir a conta encerra as sessões abertas. Um admin não pode excluir a si mesmo nem mudar o próprio papel (`409 Conflict`), o que garante que sempre reste um. A conta inicial (o `ADMIN` mais antigo) não pode ser rebaixada nem excluída por ninguém; outro admin ainda pode redefinir a senha dela.

---

## 3. Stack e Decisões Técnicas

### Backend (`backend/`)
- **Runtime:** Node.js `22.21+` ou `24.10+` (exigido para suporte estável a `process.loadEnvFile()`).
- **Variáveis de ambiente:** carregadas nativamente em `src/env.ts` (com verificação `existsSync('.env')`), importado como a **primeira linha** de `src/server.ts` para respeitar a ordem de avaliação ESM. Não adicionar `dotenv`.
- **Imports ESM:** utilizar extensão `.js` nos imports relativos em arquivos TypeScript (`"type": "module"`).
- **HTTP e Validação:** Fastify 5 + Zod 4 + `fastify-type-provider-zod`.
- **Banco de dados:** Prisma 7 com `@prisma/adapter-pg` (compatível com PostgreSQL local e Neon em produção).
- **Lint e tipos:** `oxlint` (`npm run lint`) e `tsc` (`npm run typecheck`).
- **Autenticação:** JWT (`@fastify/jwt`) com `role` no payload e senhas com hash via `bcryptjs`.
- **Testes:** Vitest, em `backend/test/`. As rotas são testadas com `app.inject` sobre a API montada por `buildApp` (`src/app.ts`) e um PostgreSQL real, no banco `saiko_test`, esvaziado a cada teste.

### Frontend (`frontend/`)
- **Core:** React 19, TypeScript 6, Vite 8, React Router 7.
- **Estado de servidor e formulários:** TanStack Query 5, React Hook Form + Zod 4.
- **UI e Estilização:** Tailwind CSS 4 + `shadcn/ui` + `lucide-react` + `sonner`.
- **Scanner e PWA:** `html5-qrcode`, `vite-plugin-pwa` e `@vite/plugin-basic-ssl` (HTTPS local obrigatório para acesso à câmera em dispositivos móveis).
- **Lint:** `oxlint`.
- **Testes:** Vitest com `jsdom` e Testing Library, em `frontend/test/`, configurado em `vitest.config.ts` (sem PWA nem HTTPS). A API é simulada; os testes não precisam do backend.

### Testes de ponta a ponta
- Playwright, em `e2e/`, configurado em `playwright.config.ts` (`npm run e2e` na raiz): as telas com a API e um PostgreSQL real, no banco `saiko_e2e`. Só para os caminhos principais; as regras e os casos de erro ficam nos testes do backend e do frontend.

### Integração contínua
- GitHub Actions, em `.github/workflows/tests.yml`: roda verificação de formatação, build, checagem de tipos, lint, testes e testes de ponta a ponta a cada pull request e a cada push na `main`, sem segredos nem acesso ao Neon.

---

## 4. Convenções de Código

### Formatação
- Prettier, configurado na raiz (`.prettierrc.json`): sem ponto e vírgula, aspas simples, até 100 colunas. Rodar `npm run format` na raiz antes do commit; o CI recusa código fora do padrão.
- Não formatar `frontend/src/components/ui` (gerado pela CLI do shadcn) nem as migrations.

### Dependências
- Priorizar versões estáveis e compatíveis entre pacotes.
- A versão do Node.js fica em `.nvmrc` e, para o Netlify, em `netlify.toml`; alterar as duas juntas.
- O Dependabot (`.github/dependabot.yml`) abre PRs mensais de atualização.
- Respeitar o requisito mínimo do Node.js (`22.21+` / `24.10+`) e a compatibilidade entre Vite e `vite-plugin-pwa`.

### Interface e Tema (`shadcn/ui`)
- Instalar componentes via CLI oficial (`npx shadcn@latest add <componente>`) em vez de recriar primitivos de UI do zero.
- Reutilizar componentes existentes antes de criar variantes novas.
- Manter suporte completo aos temas **Light**, **Dark** e **System** (`next-themes`), utilizando apenas tokens semânticos do design system (`bg-background`, `text-foreground`, `text-muted-foreground`, etc.) — evitar cores hardcoded.
- **Densidade:** listas em tabelas compactas (linhas de cerca de 45 px no PC), com as ações secundárias no menu "…" (`components/RowMenu.tsx`). No celular, os dados secundários vão para baixo do nome, sem rolagem lateral. Nenhum texto menor que 12 px.

### Qualidade e Manutenibilidade
- **Simplicidade:** implementar apenas o necessário para o escopo da tarefa; evitar abstrações especulativas.
- **Alterações cirúrgicas:** manter o diff focado no problema atual, sem refatorar código não relacionado sem necessidade.
- **Reutilização:** extrair lógica compartilhada para `hooks/` ou `lib/` quando houver repetição real; dividir arquivos muito extensos quando prejudicarem a legibilidade.
- **Logs:** não commitar `console.log` de depuração; usar o logger estruturado do Fastify no backend.

### Commits
Seguir o padrão [Conventional Commits](https://www.conventionalcommits.org/):

```text
<tipo>[escopo opcional]: <descrição curta>
```

Tipos aceitos: `feat`, `fix`, `refactor`, `chore`, `docs`, `style`, `test`, `ci`, `perf`, `build`.

---

## 5. Comandos Úteis

```bash
# Na raiz: formatação e testes de ponta a ponta
npm run format
npm run e2e

# Banco local
docker compose up -d

# Backend (em backend/)
npm run dev
npm run build
npm test
npm run typecheck
npm run lint
npm run db:migrate:dev
npm run db:seed

# Frontend (em frontend/)
npm run dev
npm run build
npm test
npm run lint
```
