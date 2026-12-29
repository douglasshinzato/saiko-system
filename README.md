# Saiko System

Aplicação web progressiva (PWA) para consulta rápida de preços por código de barras e gestão de catálogo de produtos em lojas físicas.

## Sobre o Projeto

Projetado para eliminar a dependência de consultas manuais, anotações físicas e mensagens internas no atendimento de balcão. Com o **Saiko System**, qualquer membro da equipe pode escanear o código de barras de um produto pela câmera do celular e visualizar preço, descrição e variações em segundos.

## Funcionalidades

- **Leitor de Código de Barras via Câmera:** leitura rápida no navegador usando `html5-qrcode`, com fallback para digitação manual.
- **Gestão de Catálogo (Admin):** CRUD completo de Produtos, SKUs (grupos de preço) e Códigos de Barras.
- **Pedidos de Etiquetas:** a equipe pede etiquetas de preço, com ou sem reajuste de 20%, a partir do scanner, do catálogo ou digitando o produto, e acompanha o andamento; o `ADMIN` vê todos os pedidos, copia os três preços e conclui, o que leva o reajuste ao preço do catálogo.
- **Calculadora de Etiquetas (Admin):** calcula, a partir do preço base e do desconto no débito, os três preços da etiqueta (6x, crédito à vista e débito) e copia cada um.
- **Gestão de Usuários (Admin):** criação, edição, redefinição de senha e exclusão de contas. Não há cadastro público; cada pessoa pode trocar a própria senha.
- **Controle de Acesso por Papéis (RBAC):**
  - `ADMIN`: acesso completo ao scanner e ao gerenciamento de produtos, SKUs, códigos de barras e usuários, além da calculadora de etiquetas.
  - `COLABORADOR`: consulta de preços via scanner ou busca manual, consulta do catálogo (produtos, SKUs e códigos de barras, sem criar, editar ou excluir), pedidos de etiquetas (só os próprios) e troca da própria senha.
- **Impressão de Etiquetas (Admin):** imprime os pedidos na impressora da loja, pelo celular ou computador, com o [programa de impressão](./backend/print-agent/README.md).
- **PWA Instalável:** suporte a instalação em dispositivos móveis e desktop (`vite-plugin-pwa`), além de alternância entre temas **Light**, **Dark** e **System**.

## Arquitetura e Modelo de Dados

O domínio foi modelado no Prisma com uma hierarquia de três níveis:

```text
Product ──< Sku ──< Barcode
```

- **Product:** dados gerais do item (`brand`, `name`, `category`).
- **Sku:** variações e grupos de preço vinculados a um produto (`sku`, `description`, `price`), com código único em todo o catálogo, sem diferenciar maiúsculas.
- **Barcode:** códigos escaneáveis vinculados a um SKU. Cada código possui constraint `@unique`, garantindo que uma leitura aponte para um único SKU sem ambiguidade.

> **Integridade transacional:** a exclusão de um SKU remove seus códigos de barras vinculados e, caso seja o último SKU do produto, remove automaticamente o produto pai dentro da mesma transação (`prisma.$transaction`).

### Estrutura do Repositório

```text
.
├── backend/            # API REST (Fastify + Prisma + Zod + JWT)
├── frontend/           # SPA/PWA (React + Vite + Tailwind CSS + shadcn/ui)
├── docker-compose.yml  # PostgreSQL local para desenvolvimento
├── AGENTS.md           # Diretrizes arquiteturais e convenções do projeto
└── bugs-resolvidos.md  # Registro técnico de troubleshooting e decisões
```

## Stack Tecnológica

### Frontend
- **Core:** React 19, TypeScript 6, Vite 8, React Router 7
- **Estado e Validação:** TanStack Query 5, React Hook Form, Zod 4
- **UI e Estilização:** Tailwind CSS 4, [shadcn/ui](https://ui.shadcn.com/), Lucide Icons, Sonner, `next-themes`
- **Câmera e PWA:** `html5-qrcode`, `vite-plugin-pwa`, `@vite/plugin-basic-ssl`
- **Lint:** `oxlint`

### Backend
- **Runtime e HTTP:** Node.js (`22.21+` ou `24.10+`), TypeScript 6 (ESM), Fastify 5
- **Validação Tipada:** Zod 4 integrado via `fastify-type-provider-zod`
- **Banco de Dados e ORM:** PostgreSQL + Prisma 7 (`@prisma/adapter-pg`)
- **Autenticação e Segurança:** `@fastify/jwt`, `bcryptjs`, `@fastify/cors`
- **Build e Execução:** `tsup` e `tsx`

## Destaques de Engenharia

- **Tipagem end-to-end nas rotas:** contratos de requisição e validação declarados com Zod via `fastify-type-provider-zod`.
- **Autorização garantida no servidor:** a distinção entre `ADMIN` e `COLABORADOR` é validada em hooks do Fastify (`requireAuth` e `requireAdmin`) em todas as rotas protegidas.
- **Zero dependência de `dotenv`:** carregamento nativo de variáveis de ambiente via `process.loadEnvFile()` isolado em `backend/src/env.ts` (respeitando a ordem de avaliação de módulos ESM).
- **Documentação de troubleshooting:** decisões técnicas e soluções de problemas reais envolvendo Prisma 7, Node 22/24, TypeScript 6, Fastify 5 e PWA estão documentadas em [bugs-resolvidos.md](./bugs-resolvidos.md).

## Como Executar Localmente

### Pré-requisitos
- Node.js `22.21+` ou `24.10+` (o `.nvmrc` fixa a versão 24, a mesma do GitHub Actions e dos servidores)
- Docker e Docker Compose (ou uma instância local do PostgreSQL)

### 1. Subir o banco de dados

```bash
docker compose up -d
```

### 2. Configurar e iniciar o Backend

```bash
cd backend
npm install
cp .env.example .env
```

Preencha o `backend/.env` (para o banco Docker local, utilize `DATABASE_URL="postgresql://saiko_user:saiko_password@localhost:5432/saiko_db"` e defina um `JWT_SECRET`). Em seguida, execute as migrations, o seed e o servidor:

```bash
npm run db:migrate:dev
npm run db:seed
npm run dev
```

### 3. Configurar e iniciar o Frontend

```bash
cd frontend
npm install
cp .env.example .env
npm run dev
```

> **Nota:** o ambiente de desenvolvimento do frontend utiliza HTTPS local via `@vite/plugin-basic-ssl`, requisito dos navegadores para liberar o acesso à câmera em dispositivos móveis na rede local.

## Testes

Os testes do backend usam o PostgreSQL do Docker, em um banco separado (`saiko_test`), criado automaticamente e esvaziado a cada teste. O banco de desenvolvimento não é tocado.

```bash
docker compose up -d
cd backend
npm test
```

Para usar outro servidor, defina `TEST_DATABASE_URL`. O nome do banco precisa terminar em `_test`.

Os testes do frontend simulam a API e não precisam do Docker nem do backend:

```bash
cd frontend
npm test
```

Os testes de ponta a ponta (`e2e/`) abrem o navegador e usam as telas com a API e o banco de verdade, em portas próprias (3100 e 4300) e no banco `saiko_e2e`, criado automaticamente. Precisam do Docker e das dependências das três pastas:

```bash
npm install
npx playwright install chromium   # só na primeira vez
npm run e2e
```

A cada pull request e a cada push na `main`, o GitHub Actions roda os testes, o build, a checagem de tipos, o lint e a verificação de formatação (`.github/workflows/tests.yml`).

## Verificação e Formatação

```bash
# Em backend/
npm run typecheck
npm run lint

# Em frontend/ (o build já checa os tipos)
npm run build
npm run lint

# Na raiz: formata o projeto inteiro com o Prettier (rode npm install na raiz antes)
npm run format
```

## Infraestrutura de Produção

- **Frontend:** Netlify (SPA/PWA estático com fallback de rotas configurado)
- **Backend:** Render (Web Service Node.js)
- **Banco de Dados:** Neon (PostgreSQL gerenciado)

O deploy não aplica migrations. Quando um pull request trouxer uma, aplique-a na Neon **antes** do merge, com `npm run db:migrate` e a `DATABASE_URL` de produção.

## Padrões e Diretrizes

As convenções arquiteturais, regras de negócio e padrões de contribuição (incluindo [Conventional Commits](https://www.conventionalcommits.org/) e diretrizes de UI com `shadcn/ui`) estão descritas em [AGENTS.md](./AGENTS.md).
