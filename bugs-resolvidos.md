# Registro de Troubleshooting e Decisões Técnicas — Saiko System

Registro dos principais problemas técnicos encontrados durante o desenvolvimento e o deploy do **Saiko System**, cobrindo particularidades de **Node.js 22/24 (ESM)**, **Prisma 7**, **TypeScript 6**, **Fastify 5**, **Tailwind CSS 4** e **PWA**.

---

## Ambiente, Runtime e Deploy

### 1. Módulo `@prisma/client` ausente no deploy (Render)
- **Sintoma:** ao iniciar o servidor no Render, o processo falhava com `Error: Cannot find module '@prisma/client'`.
- **Causa:** o cliente gerado do Prisma não é versionado no Git, e o script de build original executava apenas `tsup` sem gerar o client antes do empacotamento.
- **Solução:** atualizado o script de build em `backend/package.json` para `"build": "prisma generate && tsup"`, garantindo a geração do cliente em todo deploy.

### 2. Falha no boot em produção por ausência de `.env` (`process.loadEnvFile()`)
- **Sintoma:** o backend falhava ao iniciar no Render com `Error: ENOENT: no such file or directory, open '.env'`.
- **Causa:** diferentemente do `dotenv`, a API nativa `process.loadEnvFile()` do Node.js 22/24 lança exceção quando o arquivo `.env` não existe fisicamente — cenário padrão em produção, onde as variáveis são injetadas pela plataforma.
- **Solução:** adicionada verificação prévia com `existsSync` antes do carregamento:
  ```typescript
  import { existsSync } from 'node:fs'

  if (existsSync('.env')) process.loadEnvFile()
  ```

### 3. Variáveis de ambiente não carregadas a tempo em ESM (`DATABASE_URL` undefined)
- **Sintoma:** ao subir o servidor, qualquer query falhava com `SASL: SCRAM-SERVER-FIRST-MESSAGE: client password must be a string`, pois `process.env.DATABASE_URL` ainda estava `undefined` no momento da instanciação do Prisma.
- **Causa:** em módulos ESM (`"type": "module"`), todos os `import` estáticos são resolvidos e avaliados **antes** da execução do corpo do arquivo principal. Chamar `process.loadEnvFile()` no corpo de `server.ts` acontecia tarde demais, depois de `prisma.ts` já ter sido importado pelas rotas.
- **Solução:** extraído o carregamento para `backend/src/env.ts` e posicionado como o **primeiro import** de `backend/src/server.ts`, garantindo que as variáveis estejam disponíveis antes de qualquer outro módulo:
  ```typescript
  // backend/src/env.ts
  import { existsSync } from 'node:fs'
  if (existsSync('.env')) process.loadEnvFile()

  // backend/src/server.ts (primeira linha)
  import './env.js'
  ```
  > Em TypeScript com ESM, imports relativos utilizam extensão `.js` (resolvida corretamente pelo Node em runtime e por `tsx`/`tsup`).

### 4. Alerta de depreciação do TypeScript 6.0 no build do frontend
- **Sintoma:** `tsc -b` falhava com `TS5101: Option 'baseUrl' is deprecated and will stop functioning in TypeScript 7.0`.
- **Causa:** o template do Vite configura `"baseUrl": "."` em `tsconfig.app.json` para aliases (`@/*`), opção marcada como depreciada no TypeScript 6.0.
- **Solução:** adicionada a flag `"ignoreDeprecations": "6.0"` no `tsconfig` de transição, conforme orientação oficial do TypeScript.

### 5. Erro 404 / tela branca em recarregamentos de rota no Netlify (SPA)
- **Sintoma:** acessar diretamente rotas internas (ex.: `/admin/products`) ou recarregar a página em produção retornava erro 404.
- **Causa:** em SPAs com React Router, o servidor de arquivos estáticos precisa redirecionar rotas desconhecidas para `index.html`.
- **Solução:** configurado fallback de rotas (`/* -> /index.html`, status `200`) para o deploy no Netlify.

---

## Banco de Dados e Prisma 7

### 6. Prisma CLI sem acesso à `DATABASE_URL` em ambiente local
- **Sintoma:** `npm run db:migrate` retornava `PrismaConfigEnvError: Cannot resolve environment variable: DATABASE_URL`.
- **Causa:** o novo arquivo `prisma.config.ts` do Prisma 7 não carrega `.env` automaticamente quando `dotenv` não está instalado.
- **Solução:** adicionado o carregamento nativo via `process.loadEnvFile()` no topo de `prisma.config.ts`, mantendo o projeto sem dependência de `dotenv`.

### 7. Falha ao executar o seed inicial do banco
- **Sintoma:** `npm run db:seed` falhava com `PrismaClientInitializationError` e, em seguida, erro de tabela `User` inexistente.
- **Causa:** dois fatores combinados: (1) `seed.ts` não carregava as variáveis de ambiente nem inicializava o Prisma com o driver adapter configurado; (2) a pasta `prisma/migrations` ainda não possuía a migração inicial aplicada.
- **Solução:** adicionado carregamento de ambiente e driver adapter no `seed.ts`, seguida da criação e aplicação da migração inicial (`npx prisma migrate dev --name init`).

### 8. Simplificação da camada de adapters do Prisma
- **Sintoma:** `backend/src/lib/prisma.ts` possuía lógica condicional baseada na URL do banco, dois adapters distintos (`@prisma/adapter-neon` e `@prisma/adapter-pg`), cache em `globalThis` e dependências extras (`@neondatabase/serverless`).
- **Causa:** o adapter HTTP serverless da Neon só é necessário em runtimes sem suporte a TCP (como Edge Workers). No Render (Node.js padrão), a conexão TCP direta com TLS já é suportada nativamente.
- **Solução:** removidos `@prisma/adapter-neon` e `@neondatabase/serverless` e padronizado o uso exclusivo de `@prisma/adapter-pg`, compatível tanto com o PostgreSQL via Docker local quanto com o Neon em produção (`sslmode=require`). O arquivo `prisma.ts` foi reduzido para 6 linhas sem ramificações.

### 9. Violação de chave estrangeira ao excluir SKU com códigos de barras
- **Sintoma:** excluir um SKU com códigos de barras vinculados falhava com erro de *Foreign Key Constraint*.
- **Causa:** a exclusão tentava remover o registro `Sku` diretamente enquanto ainda existiam registros filhos em `Barcode` referenciando `skuId`.
- **Solução:** atualizada a transação (`prisma.$transaction`) em `DELETE /skus/:id` (`backend/src/routes/skus.ts`) para executar `tx.barcode.deleteMany` antes de excluir o SKU — e, quando for o último SKU restante, excluir o produto pai na mesma transação.

---

## Backend, API e Contratos

### 10. Bloqueio de CORS em requisições `PUT` com `Authorization`
- **Sintoma:** requisições de edição (`PUT`) falhavam em navegadores mais estritos (como Firefox) com `Did not find method in CORS header 'Access-Control-Allow-Methods'`.
- **Causa:** requisições *preflight* (`OPTIONS`) contendo cabeçalho `Authorization` exigem declaração explícita dos métodos e cabeçalhos permitidos em cenários com HTTPS local e acesso via IP da rede.
- **Solução:** configurados explicitamente `methods` e `allowedHeaders` no plugin `@fastify/cors` em `backend/src/server.ts`:
  ```typescript
  methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS'],
  allowedHeaders: ['Content-Type', 'Authorization'],
  ```

### 11. Erro `404` ao listar SKUs individuais e códigos de barras
- **Sintoma:** após o cadastro de códigos de barras, a listagem retornava `404` para `GET /skus/:id` e `GET /barcodes/sku/:skuId`.
- **Causa:** as rotas de criação (`POST`) haviam sido implementadas, mas os endpoints correspondentes de leitura ainda não estavam registrados.
- **Solução:** implementadas `GET /:id` em `backend/src/routes/skus.ts` e `GET /sku/:skuId` em `backend/src/routes/barcodes.ts`, ambas protegidas por `requireAuth`.

### 12. Divergência de contrato na rota `GET /lookup/:barcode`
- **Sintoma:** após escanear um código válido, o frontend lançava `can't access property "brand", result.sku.product is undefined`.
- **Causa:** a interface `LookupResult` no frontend esperava `product` aninhado em `sku` (`result.sku.product`), enquanto o backend retornava `sku` e `product` no mesmo nível do JSON.
- **Solução:** alinhado o payload de resposta em `backend/src/routes/lookup.ts` para aninhar `product` dentro de `sku`, compatibilizando o contrato entre API e cliente.

### 13. Erro de payload vazio em requisições `DELETE` no Fastify
- **Sintoma:** exclusões pela interface falhavam com `Body cannot be empty when content-type is set to 'application/json'`.
- **Causa:** o cliente HTTP do frontend enviava o cabeçalho `Content-Type: application/json` incondicionalmente, inclusive em requisições sem corpo (`DELETE` e `GET`), levando o parser do Fastify a rejeitar o payload vazio.
- **Solução:** ajustado o wrapper `frontend/src/lib/api.ts` para definir `Content-Type: application/json` somente quando um `body` é enviado.

### 14. Validação de unicidade de SKU por produto
- **Sintoma:** era possível cadastrar o mesmo código de SKU mais de uma vez sob o mesmo produto.
- **Causa:** as rotas `POST` e `PUT` de SKU não verificavam previamente a existência de outro registro com o mesmo par `(productId, sku)`.
- **Solução:** adicionada verificação via `prisma.sku.findFirst` em `backend/src/routes/skus.ts`, retornando `409 Conflict` com mensagem descritiva em caso de duplicidade.

---

## Frontend, PWA e Interface

### 15. Erro `400 Bad Request` ao salvar preço de SKU
- **Sintoma:** a API retornava `body/price Invalid input: expected number, received string` ao criar ou editar um SKU.
- **Causa:** o schema Zod no backend esperava um `number`, mas o formulário em `SkusPage.tsx` enviava o valor normalizado ainda como `string` (ex.: `"29.90"`).
- **Solução:** convertida a string normalizada com `parseFloat(...)` antes de disparar a mutação no TanStack Query.

### 16. Leitor de câmera não inicializava no modal de cadastro
- **Sintoma:** clicar em "Usar Câmera" no modal de códigos de barras falhava silenciosamente sem exibir o preview de vídeo.
- **Causa:** o elemento container (`#html5-qr-reader`) recebia a classe `hidden` (`display: none`) antes de ativar a câmera. A biblioteca `html5-qrcode` requer que o container esteja visível no DOM para calcular as dimensões do vídeo durante a inicialização.
- **Solução:** removida a alternância de `hidden`, mantendo o container renderizado no fluxo do DOM com altura recolhida até o início do stream.

### 17. PWA não atendia aos critérios de instalação no Android Chrome
- **Sintoma:** o prompt de instalação ("Instalar aplicativo") não era oferecido no Chrome para Android.
- **Causa:** auditoria via Lighthouse apontou ausência de meta tags (`theme-color`, `apple-touch-icon`, link explícito de manifest) no `index.html`, além de falta de `start_url` e ícones com `purpose: 'any maskable'` na configuração do manifest.
- **Solução:** adicionadas as meta tags no `index.html` e completada a configuração do `vite-plugin-pwa` em `vite.config.ts` conforme os requisitos de instalabilidade do Chromium.

### 18. Conflito de espaçamento em cabeçalhos com `space-y-*` (Tailwind CSS)
- **Sintoma:** o espaçamento vertical entre título e subtítulo na página de SKUs ficava inconsistente com o restante da interface.
- **Causa:** o container pai aplicava `space-y-2` (seletor de filhos adjacentes com maior especificidade), sobrescrevendo o `mt-1` aplicado diretamente no subtítulo.
- **Solução:** removida a classe `space-y-2` do container e aplicadas margens explícitas diretamente nos elementos (`mb-1.5` e `mt-0.5`).

### 19. Bloqueio de CORS em HTTPS local mascarado como credenciais inválidas
- **Sintoma:** ao tentar fazer login localmente, a tela exibia `"Usuário ou senha incorretos."` mesmo com credenciais válidas, enquanto o console do navegador registrava `CORS Allow Origin Not Matching Origin` (`Access-Control-Allow-Origin: http://localhost:5173`).
- **Causa:** dois fatores combinados: (1) o frontend roda em HTTPS via `@vitejs/plugin-basic-ssl` (`https://localhost:5173`), mas `FRONTEND_URL` estava configurado como `http://localhost:5173`; (2) o bloco `catch` de `frontend/src/pages/LoginPage.tsx` tratava qualquer erro (incluindo falhas de CORS ou rede) como credenciais inválidas.
- **Solução:** atualizado `FRONTEND_URL` em `backend/.env` e `backend/.env.example` para `https://localhost:5173` e ajustado `LoginPage.tsx` para diferenciar `ApiError` com status `401` (`Usuário ou senha incorretos.`), outros erros retornados pela API e falhas de conexão (`Não foi possível conectar ao servidor.`).

### 20. Falha de conexão com a API ao testar pelo celular na rede local
- **Sintoma:** ao acessar o frontend pelo IP da rede local no celular (`https://<IP-local>:5173`) e tentar fazer login, a aplicação exibia `"Não foi possível conectar ao servidor."`.
- **Causa:** sem `VITE_API_URL` definida, `frontend/src/lib/api.ts` usava `http://localhost:3000` como fallback — que no celular aponta para o próprio dispositivo, além de esbarrar em bloqueios de *Mixed Content* (`https` chamando `http`) e CORS ao usar IP da rede.
- **Solução:** adicionado proxy `/api` em `frontend/vite.config.ts` (`server.proxy`) encaminhando para `http://localhost:3000`, e atualizado `frontend/src/lib/api.ts` para usar `'/api'` em desenvolvimento (`import.meta.env.DEV`) quando `VITE_API_URL` não estiver definida, preservando a prioridade de `VITE_API_URL` em produção. O `frontend/.env.example` ainda definia `VITE_API_URL="http://localhost:3000"`, o que anulava o proxy em quem o copiava; a variável agora vem comentada.

### 21. Contagem de códigos do SKU parada em 0 após adicionar um código
- **Sintoma:** ao adicionar um código de barras e voltar para a página de SKUs, o SKU continuava com `0 códigos` até a página ser recarregada.
- **Causa:** `BarcodesPage.tsx` invalidava apenas a query `['barcodes', skuId]`, mas a contagem vem de `['skus', productId]`, mantida em cache por 5 minutos (`staleTime` em `queryClient.ts`). O mesmo tipo de cache desatualizado afetava os cabeçalhos das páginas de SKUs e de códigos após edições, e o preço exibido no scanner.
- **Solução:** a mutação de códigos também invalida `['skus']` (com `refetchType: 'all'`, pois a página de SKUs está desmontada nesse momento); a edição de produto invalida `['product', id]` e `['sku']`; a edição de SKU invalida `['sku', id]`; e a consulta do scanner deixou de usar cache (`staleTime: 0` e `gcTime: 0`).

### 22. Erro 500 ao excluir um produto com SKUs
- **Sintoma:** excluir pela tela de produtos um item que tinha SKUs falhava com erro 500 (`P2003`), embora a confirmação avisasse que os SKUs e códigos também seriam excluídos.
- **Causa:** `DELETE /products/:id` excluía apenas o registro `Product`, enquanto ainda havia SKUs referenciando `productId`.
- **Solução:** a rota (`backend/src/routes/products.ts`) passou a excluir códigos de barras, SKUs e produto, nessa ordem, em uma única transação. Editar ou excluir um produto inexistente agora retorna `404` em vez de `500`.

### 23. Tela de erro e câmera ligada ao sair do scanner antes de a câmera abrir
- **Sintoma:** tocar em "Escanear" e trocar de tela antes de a câmera abrir mostrava `Unexpected Application Error`, e a câmera continuava ligada.
- **Causa:** `Html5Qrcode.stop()` lança o erro de forma síncrona quando a câmera ainda não iniciou, então o `.catch()` da limpeza em `useBarcodeScan.ts` não o capturava. A câmera terminava de abrir depois, sem ninguém para desligá-la.
- **Solução:** a parada foi movida para uma função `async` com `try/catch`, e `startScan` desliga a câmera se a pessoa saiu ou cancelou enquanto ela abria. O hook também ignora leituras feitas durante o desligamento e um segundo toque no botão.

### 24. SKU repetido aceito quando o código tinha um espaço
- **Sintoma:** era possível cadastrar `CS-7` e `CS-7 ` (com espaço no fim) no mesmo produto, e campos preenchidos só com espaços eram aceitos em produtos e SKUs.
- **Causa:** os schemas de produto e SKU validavam o tamanho do texto sem remover os espaços em volta.
- **Solução:** adicionado `.trim()` aos campos de texto nos schemas do backend e nos formulários. Registros já salvos não são alterados.

### 25. Tela de SKUs aberta depois de o produto ser excluído
- **Sintoma:** ao excluir o último SKU, a tela continuava aberta com "Nenhum SKU cadastrado ainda.", e cadastrar outro SKU ali falhava com "Produto não encontrado.".
- **Causa:** a API exclui o produto junto com o último SKU, mas a tela só atualizava a lista.
- **Solução:** `SkusPage.tsx` volta para a lista de produtos quando o SKU excluído era o último.
