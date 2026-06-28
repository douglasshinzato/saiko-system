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
