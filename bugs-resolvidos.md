# Registro de Bugs e Soluções (Saiko System v2)

**Data:** 27 de Junho de 2026 (Horário Local) / 28 de Junho de 2026 (UTC)

Durante o desenvolvimento do MVP, esbarramos em alguns erros interessantes — principalmente relacionados às novas atualizações do ecossistema JavaScript (Node 22/24 nativo, Prisma 7, TypeScript 6.0 e integrações de CORS). Aqui está o documentário de todos os bugs e como foram resolvidos:

## 1. Erro de módulo do Prisma no Deploy (Render)
- **Sintoma:** Ao iniciar o servidor no Render, o log mostrava `Error: Cannot find module '@prisma/client'`.
- **Causa:** Como a pasta `node_modules/@prisma/client` gerada automaticamente é ignorada pelo Git, o Render instalava os pacotes, mas o cliente do Prisma não existia.
- **Solução:** O script de build no `package.json` do backend foi alterado de `"build": "tsup"` para `"build": "prisma generate && tsup"`. Assim, o cliente é gerado fresquinho durante o deploy.

## 2. Crash no Node.js por falta de arquivo `.env` (Produção)
- **Sintoma:** O backend crashava no Render com o erro `Error: ENOENT: no such file or directory, open '.env'`.
- **Causa:** O Node 22/24 introduziu a função nativa `process.loadEnvFile()`. Diferente da velha biblioteca `dotenv`, essa função nativa **quebra a aplicação** se o arquivo não existir fisicamente (o que ocorre em produção, já que as variáveis são injetadas pelo painel do Render).
- **Solução:** Adicionamos uma verificação usando o `fs` nativo do Node antes de carregar o arquivo: 
  ```typescript
  import { existsSync } from 'node:fs'
  if (existsSync('.env')) process.loadEnvFile()
  ```

## 3. Prisma CLI não encontrava a variável DATABASE_URL (Local)
- **Sintoma:** Ao rodar `npm run db:migrate`, o Prisma 7 retornava `PrismaConfigEnvError: Cannot resolve environment variable: DATABASE_URL`.
- **Causa:** O novo formato de configuração via `prisma.config.ts` do Prisma 7 não usa o `dotenv` automaticamente no Node 24.
- **Solução:** Semelhante ao bug 2, injetamos a função nativa `process.loadEnvFile()` no topo do arquivo `prisma.config.ts` para que o CLI do Prisma consiga ler o `.env` local perfeitamente sem precisarmos instalar a biblioteca externa `dotenv`.

## 4. Falha ao rodar o Seed do Banco de Dados
- **Sintoma:** `npm run db:seed` falhava com o erro `PrismaClientInitializationError: PrismaClient needs to be constructed with a non-empty, valid PrismaClientOptions`. E logo após isso, dizia que a tabela `User` não existia.
- **Causa:** Foram dois fatores em um: 
  1. O arquivo `seed.ts` não possuía acesso às variáveis de ambiente nem usava o adapter do `@prisma/adapter-neon` para conexão correta.
  2. O banco de dados estava vazio porque a migração inicial nunca tinha sido criada em SQL (a pasta `prisma/migrations` estava vazia).
- **Solução:**
  1. Injetamos o `process.loadEnvFile()` no `seed.ts` e usamos a classe `PrismaNeon` para inicializar a conexão no padrão Serverless.
  2. Executamos `npx prisma migrate dev --name init` para forçar a criação da primeira migração e tabelas, e então o seed rodou com sucesso.

## 5. Alerta de Depreciação do TypeScript 6.0 no Build do Frontend
- **Sintoma:** O comando `tsc -b` gritava o erro `TS5101: Option 'baseUrl' is deprecated and will stop functioning in TypeScript 7.0`.
- **Causa:** O Vite cria o `tsconfig.app.json` usando `"baseUrl": "."` para os alias (como `@/*`), o que na versão nova do TS dispara o alerta de quebra futura.
- **Solução:** Como sugerido pela própria Microsoft, alteramos a flag para silenciar o aviso nas versões de transição, adicionando `"ignoreDeprecations": "6.0"` no TSConfig.

## 6. Erro 400 (Bad Request) ao salvar um SKU
- **Sintoma:** O erro `body/price Invalid input: expected number, received string` aparecia ao tentar salvar o SKU na interface.
- **Causa:** A validação do Zod no backend exigia um `number` (para o campo Decimal do banco), mas no `SkusPage.tsx`, o frontend passava o preço normalizado `"29.90"` ainda como uma string.
- **Solução:** Foi aplicado um `parseFloat(normalizePrice(...))` no momento da mutação (TanStack Query) antes de enviar para o Axios/Fetch.

## 7. Bloqueio de CORS na Edição de Produtos (Firefox/Navegadores Estritos)
- **Sintoma:** Ao tentar editar um produto via requisição `PUT`, ocorria o erro `Did not find method in CORS header 'Access-Control-Allow-Methods'`.
- **Causa:** Embora a biblioteca `@fastify/cors` libere o `PUT` por padrão, requisições de preflight (o famoso `OPTIONS`) com header de `Authorization` às vezes exigem que as permissões sejam explicitamente cuspidas nos cabeçalhos HTTP da resposta, especialmente quando IPs de rede local ou a flag `--host` estão sendo usados.
- **Solução:** Modificamos a configuração no `server.ts` para explicitar tudo mastigado para o navegador:
  ```typescript
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  ```

## 8. Tela Branca no Frontend em recarregamentos (Netlify SPA)
- **Sintoma:** Ao acessar diretamente uma rota (ex: `/admin/products`) ou ao dar refresh na página após o deploy, o Netlify exibia uma tela branca ou Erro 404.
- **Causa:** Como o frontend é uma Single Page Application (React Router), todas as rotas virtuais devem ser redirecionadas para o `index.html`. O Netlify não sabe disso por padrão.
- **Solução:** Criado o arquivo `netlify.toml` na raiz do projeto contendo a regra mágica de `[[redirects]]` com `from = "/*"` para `to = "/index.html"`, resolvendo permanentemente o problema de roteamento.

## 9. Leitor de Câmera não abrindo no modal de Cadastro
- **Sintoma:** Ao clicar no botão "Usar Câmera" para adicionar um código de barras, nada acontecia (falha silenciosa).
- **Causa:** O container da câmera (`div id="html5-qr-reader"`) estava com a classe CSS `hidden` enquanto inativo. A biblioteca `html5-qrcode` exige que a `div` esteja visível no DOM no momento da inicialização para conseguir calcular as dimensões do vídeo. Com `display: none`, a inicialização falhava.
- **Solução:** Removida a classe condicional `hidden`, mantendo o container sempre com display block, porém com altura zero até a câmera ligar.

## 10. Erro 404 ao listar Códigos de Barras
- **Sintoma:** Após cadastrar um código de barras com sucesso, ele não aparecia na lista. O DevTools do navegador acusava erros `GET 404` para as rotas `/barcodes/sku/:id` e `/skus/:id`.
- **Causa:** As rotas para criar os itens existiam (`POST`), mas as rotas para ler os itens de um SKU específico e listar seus códigos de barras nunca tinham sido criadas no Backend.
- **Solução:** Implementadas as rotas faltantes (`app.get('/:id')` em `skus.ts` e `app.get('/sku/:skuId')` em `barcodes.ts`), ambas protegidas com `requireAuth`.

## 11. PWA não oferecendo instalação no Android Chrome
- **Sintoma:** O banner de "Adicionar à Tela Inicial" / "Instalar App" não aparecia nos celulares Android.
- **Causa:** O Lighthouse PWA Installability Check apontava falta de tags essenciais (`theme-color`, `apple-touch-icon`, `link rel="manifest"`) no arquivo `index.html`. Além disso, o arquivo de manifesto gerado pelo Vite não especificava o `start_url` e nenhum ícone estava marcado com a propriedade `purpose: 'any maskable'` exigida pelo Chrome Android moderno.
- **Solução:** As meta tags faltantes foram injetadas manualmente no `index.html` e a configuração do `vite-plugin-pwa` foi expandida no `vite.config.ts` para atender aos rigorosos critérios do SO.

## 12. Crash "undefined" na tela principal do Scanner
- **Sintoma:** Ao escanear o código com sucesso, o React crashava com o erro `can't access property "brand", result.sku.product is undefined`.
- **Causa:** Inconsistência de contrato de API. O Frontend esperava que o objeto `product` viesse aninhado dentro de `sku` (`result.sku.product`), mas a rota do Backend (`GET /lookup/:barcode`) os devolvia de forma separada/paralela na resposta.
- **Solução:** O formato do JSON na resposta da rota `lookup.ts` do backend foi ajustado para aninhar a chave `product` dentro de `sku`, fazendo um "match" perfeito com a interface `LookupResult` do Frontend.

## 13. Conflito de margens no cabeçalho (Tailwind CSS)
- **Sintoma:** O espaçamento (margin) entre o Título e o Subtítulo da página de gerenciamento de SKUs estava excessivamente distante e estranho.
- **Causa:** Conflito de especificidade do Tailwind CSS. O container pai usava `space-y-2` (que adiciona `8px` de topo usando um seletor pseudo-irmão super forte), enquanto o subtítulo possuía um `mt-1` (`4px`) manual. A regra mais forte venceu e empurrou tudo.
- **Solução:** Removida a classe `space-y-2` do container principal e aplicadas margens explícitas e curtas (`mb-1.5` e `mt-0.5`) diretamente nos elementos, garantindo um layout justinho.

## 14. Erro de Body Vazio em requisições DELETE (Fastify)
- **Sintoma:** Ao tentar excluir um código de barras, SKU ou Produto pela interface, a requisição falhava com o erro `Body cannot be empty when content-type is set to 'application/json'`.
- **Causa:** O Fastify tenta processar o payload se a requisição indicar `Content-Type: application/json`. Como o cliente `fetch` no frontend estava forçando esse cabeçalho para todas as requisições, o Fastify reclamava quando a requisição não tinha corpo (ex: `DELETE` ou `GET`).
- **Solução:** O wrapper da API (`frontend/src/lib/api.ts`) foi alterado para injetar o `Content-Type` de forma condicional, apenas quando um `body` realmente existir na chamada.

## 15. Falta de validação de SKU duplicado
- **Sintoma:** O sistema permitia cadastrar o mesmo código de SKU (ex: `CALCA-FLEX-NORMAL`) várias vezes para o mesmo produto, sem retornar erro, causando duplicidade.
- **Causa:** Não havia checagem no backend (`POST` e `PUT`) para verificar se o SKU já existia vinculado àquele `productId` antes de inserir ou atualizar no banco de dados.
- **Solução:** Adicionada uma consulta `prisma.sku.findFirst` nas rotas de criação e edição (`backend/src/routes/skus.ts`). Caso já exista, a API retorna `409 Conflict` com uma mensagem amigável para o usuário.

## 16. Erro de Chave Estrangeira ao excluir SKU
- **Sintoma:** Ao tentar deletar um SKU que continha códigos de barras vinculados, ocorria um erro de *Foreign Key Constraint* (Violação de Chave Estrangeira) e a exclusão falhava.
- **Causa:** O banco de dados (por segurança) impede a exclusão de um registro (SKU) se houverem outros (Barcodes) que dependem dele, e o código estava tentando excluir apenas o SKU.
- **Solução:** Atualizada a transação do banco na rota `DELETE /:id` em `backend/src/routes/skus.ts`. Agora, chamamos `tx.barcode.deleteMany` para excluir os códigos de barras associados primeiro, e somente depois excluímos o SKU (e, quando for o caso, o produto pai).

## 17. Complexidade desnecessária no setup de adapters do Prisma
- **Sintoma:** O arquivo `src/lib/prisma.ts` tinha uma função factory com branch logic baseada na URL (`isNeon`), dois adapters (`@prisma/adapter-neon` e `@prisma/adapter-pg`), um hack de `globalThis` para singleton, e duas dependências extras (`@neondatabase/serverless`, `@prisma/adapter-neon`).
- **Causa:** A escolha inicial de usar o `@prisma/adapter-neon` (driver HTTP serverless da Neon) era desnecessária para o ambiente Render, que tem suporte a TCP normal. O adapter Neon serverless só é obrigatório em runtimes sem suporte a TCP (Vercel Edge, Cloudflare Workers).
- **Solução:** Removidos `@prisma/adapter-neon` e `@neondatabase/serverless`. O `@prisma/adapter-pg` funciona tanto com o Docker Postgres local quanto com o Neon em produção via connection string com `sslmode=require`. O `prisma.ts` ficou com 6 linhas simples e sem branch logic.

## 18. Erro `client password must be a string` — variáveis de ambiente não carregadas no momento certo (ESM)
- **Sintoma:** Após simplificar o adapter (bug #17), o servidor subia mas qualquer query retornava 500 com `SASL: SCRAM-SERVER-FIRST-MESSAGE: client password must be a string`. O `DATABASE_URL` estava `undefined` em runtime.
- **Causa:** Em ESM (`"type": "module"`), o motor JavaScript resolve e executa **todos os `import` estáticos antes de rodar qualquer linha do corpo do módulo**. O `server.ts` chamava `process.loadEnvFile()` no próprio corpo, mas todas as rotas (e com elas o `prisma.ts`) já tinham sido importadas e executadas antes disso — então o `PrismaPg` era instanciado com `DATABASE_URL = undefined`.
- **Solução:** Extraída a lógica de carregamento de env para um módulo dedicado `src/env.ts`, que é o **primeiro** `import` do `server.ts`. Por ser o primeiro import, o Node executa `env.ts` inteiro (incluindo o `loadEnvFile()`) antes de processar qualquer outro módulo. Quando o `prisma.ts` é instanciado, `DATABASE_URL` já existe no `process.env`.
  ```typescript
  // src/env.ts
  import { existsSync } from 'node:fs'
  if (existsSync('.env')) process.loadEnvFile()

  // src/server.ts — primeira linha
  import './env.js'
  ```
  > **Nota:** o import usa extensão `.js` (não `.ts`) por convenção obrigatória do TypeScript ESM — o runtime Node só conhece `.js`, e tanto o `tsx` quanto o `tsup` resolvem `.js` para o arquivo `.ts` correspondente.
