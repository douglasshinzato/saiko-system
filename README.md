# Sistema de Consulta de Produtos por Código de Barras

Um sistema sob medida para lojas físicas (ex: equipamentos de pesca) permitindo que os funcionários consultem instantaneamente o preço e a descrição de produtos usando a câmera do celular como leitor de código de barras. 

## 🎯 Objetivo

Eliminar a dependência da memória dos funcionários e de consultas em grupos de mensagens. Qualquer funcionário pode escanear o código de barras de um produto e obter as informações de preço e detalhes na hora.

## ✨ Funcionalidades Principais (MVP)

- **Leitor de Código de Barras:** Consulta rápida usando a câmera do dispositivo via `html5-qrcode`.
- **Busca Manual:** Entrada de código manual caso a leitura pela câmera falhe.
- **Controle de Acesso por Papéis (Roles):**
  - **Administrador (`ADMIN`):** Acesso completo para cadastrar, editar, visualizar e remover produtos, SKUs e códigos de barras.
  - **Colaborador (`COLABORADOR`):** Permissão restrita à consulta de preços via scanner ou entrada manual.
- **PWA (Progressive Web App):** Instalável no celular para uma experiência similar a um app nativo, com carregamento rápido e atalho na tela inicial.

## 🏗️ Arquitetura e Modelo de Dados

O banco de dados (gerenciado com Prisma) segue a hierarquia:
`Product → Sku → Barcode`

- **Produto:** Informações gerais (Marca, Nome, Categoria).
- **SKU (Grupo de Preço):** Variações e preços do produto (ex: tamanhos P ao GG). Um produto pode ter vários SKUs.
- **Código de Barras:** Os códigos escaneáveis. Um SKU pode ter múltiplos códigos associados, mas cada código de barras é **único** e aponta para um único SKU, evitando ambiguidades.

*(Nota: a exclusão de todos os SKUs de um Produto causará a exclusão automática do Produto pai).*

## 💻 Tecnologias Utilizadas

### Frontend
- **Framework:** React com TypeScript e Vite.
- **Gerenciamento de Estado:** TanStack Query para requisições eficientes.
- **Estilização:** TailwindCSS + componentes do [shadcn/ui](https://ui.shadcn.com/). Suporte a Tema Claro, Escuro e Sistema.
- **Formulários e Validação:** React Hook Form + Zod.
- **PWA:** `vite-plugin-pwa`.

### Backend
- **Framework:** Node.js (LTS atual) e Fastify.
- **ORM e Banco de Dados:** Prisma conectando a um banco PostgreSQL (hospedado no Neon).
- **Validação:** Zod integrado ao Fastify via `fastify-type-provider-zod`.
- **Autenticação:** JWT salvo no localStorage (pronto para futura migração para Capacitor). A autorização baseada em *role* é estritamente garantida pelo backend.

## 🚀 Como Executar Localmente

### Pré-requisitos
- Node.js versão `22.21+` ou `24.10+` (exigido para o uso de `process.loadEnvFile()`).
- PostgreSQL.

### Instalação

1. Clone o repositório.
2. Instale as dependências executando na raiz ou dentro de `frontend`/`backend` conforme configurado.
3. Configure suas variáveis de ambiente:
   - Crie os arquivos `.env` no backend seguindo a estrutura padrão exigida, fornecendo a string de conexão do banco de dados e segredos do JWT. *(Nota: este projeto usa `process.loadEnvFile()` nativamente do Node.js, sem a dependência do pacote `dotenv`).*

4. Execute as migrations do banco de dados (no diretório backend):
   ```bash
   npx prisma migrate dev
   ```

5. Inicialize os servidores:
   - **Backend (Fastify):** execute o script de dev na pasta `backend`.
   - **Frontend (Vite):** execute o script de dev na pasta `frontend`. *(Nota: o acesso local com câmera exige HTTPS via `@vite/plugin-basic-ssl`).*

## 🌐 Deploy (Infraestrutura)
- **Frontend:** [Netlify](https://www.netlify.com/) (Estático).
- **Backend:** [Render](https://render.com/) (Web Service).
- **Banco de Dados:** [Neon](https://neon.tech/) (Serverless Postgres com *scale-to-zero*).

## 📄 Regras e Diretrizes de Código
Este projeto segue padrões rigorosos (descritos em detalhes em `AGENTS.md`):
- Commits obrigatoriamente no padrão [Conventional Commits](https://www.conventionalcommits.org/).
- Componentes visuais implementados via CLI do `shadcn/ui` (nunca do zero).
- Arquitetura enxuta e focada na simplicidade ("Think Before Coding" / "Simplicity First" / "Surgical Changes").
