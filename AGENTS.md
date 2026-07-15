# Plano de Implementação — Sistema de Consulta de Produtos por Código de Barras

## 1. Contexto e Objetivo

App sob medida, desenvolvido como projeto **freelancer** (não como atividade de funcionário) para uma loja de equipamentos de pesca. O problema real: hoje a consulta de preço é feita por memória dos funcionários, grupos de WhatsApp e anotações físicas — gera lentidão, dependência de funcionário experiente e risco de informar preço errado.

**Objetivo do v1:** qualquer funcionário escaneia o código de barras com a câmera do celular e vê instantaneamente o preço e a descrição do produto.

## 2. Escopo do MVP

**Dentro do escopo:**
- Cadastro de produto (marca, nome, categoria)
- Cadastro de SKU / grupo de preço (descrição, preço) vinculado a um produto
- Cadastro de múltiplos códigos de barras vinculados a um SKU
- Consulta por scanner (câmera) — escaneia, resolve o SKU, exibe produto + descrição + preço
- Entrada manual de código (fallback se a câmera falhar)
- Login simples para funcionários (JWT)
- **Controle de acesso por role (2 papéis):**
  - **Admin:** permissão total — cadastrar, consultar, editar e excluir produtos, SKUs e códigos de barras.
  - **Colaborador:** permissão restrita — apenas consulta de preço via scanner/busca manual. Sem acesso a telas de cadastro/edição/exclusão.

**Fora do escopo (v1):**
- Controle de quantidade/estoque físico (confirmado com o cliente: não é prioridade agora)
- Qualquer função de ERP: vendas, caixa, financeiro, emissão de nota fiscal
- App nativo Android via Capacitor (fica como upsell futuro, não incluso)
- Testes automatizados (Vitest entra numa fase posterior, não no MVP)
- Tela de resolução de ambiguidade (não é mais necessária — ver modelo de dados abaixo)

## 3. Modelo de Dados

Arquitetura: `Product → Sku → Barcode`. Um produto tem vários SKUs (grupos de preço); um SKU tem vários códigos de barras associados.

```prisma
model Product {
  id        String   @id @default(uuid())
  brand     String
  name      String
  category  String
  skus      Sku[]
  createdAt DateTime @default(now())
  updatedAt DateTime @updatedAt
}

model Sku {
  id          String    @id @default(uuid())
  productId   String
  product     Product   @relation(fields: [productId], references: [id])
  sku         String    // ex: CALCA-FLEX-NORMAL
  description String    // ex: "P ao GG"
  price       Decimal
  barcodes    Barcode[]
  createdAt   DateTime  @default(now())
  updatedAt   DateTime  @updatedAt
}

model Barcode {
  id        String   @id @default(uuid())
  skuId     String
  sku       Sku      @relation(fields: [skuId], references: [id])
  barcode   String   @unique // restrição única — evita ambiguidade por design
  createdAt DateTime @default(now())
}

model User {
  id           String   @id @default(uuid())
  name         String
  username     String   @unique
  passwordHash String
  role         Role     @default(COLABORADOR)
  createdAt    DateTime @default(now())
}

enum Role {
  ADMIN
  COLABORADOR
}
```

**Nota de design importante:** `barcode` tem constraint `@unique` — isso elimina a necessidade de uma tela de "resolução de ambiguidade" (um código de barras nunca aponta para mais de um SKU). A validação de duplicidade na hora de cadastrar (impedir vincular um código já usado em outro SKU) substitui esse fluxo.

**Regra de negócio a implementar com cuidado (risco de perda de dado):** ao excluir o último SKU de um produto, o produto pai deve ser excluído automaticamente (clean-up de órfão) — testar manualmente esse fluxo antes da entrega.

## 4. Stack Técnica

**Frontend:**
- TypeScript, React, Vite
- TanStack Query (cache e mutações de estado de servidor)
- TailwindCSS + shadcn/ui
- React Router
- React Hook Form + Zod (reaproveitar os mesmos schemas Zod do backend)
- html5-qrcode (leitura de código de barras via câmera)
- vite-plugin-pwa (manifest + service worker, instalável)
- @vite/plugin-basic-ssl (HTTPS local — obrigatório para acesso à câmera em dev)
- ESLint

**Backend:**
- TypeScript, Node.js (LTS atual — 22.21+ ou 24.10+)
- Fastify
- Prisma
- Zod + fastify-type-provider-zod (rotas tipadas a partir do schema Zod)
- tsup (build) / tsx (dev)
- Carregamento de variável de ambiente nativo: `process.loadEnvFile()` no topo do entrypoint — **sem dotenv** (Node atual já suporta nativamente; só usar dotenv se precisar de interpolação de variável)
- ESLint

**Autenticação:** JWT armazenado em localStorage. Token de validade longa (30-60 dias), sem rotação de refresh token — adequado ao número pequeno de usuários (funcionários da loja). Escolha deliberada pensando em compatibilidade futura com Capacitor (localStorage funciona idêntico dentro do WebView do Capacitor, sem necessidade de refatorar essa parte se o app nativo for desenvolvido depois).

**Autorização por role:** o payload do JWT inclui o campo `role` (`ADMIN` ou `COLABORADOR`). A verificação de permissão **precisa ser feita no backend**, em cada rota de escrita (criar/editar/excluir produto, SKU ou código de barras) — um middleware/hook do Fastify que lê o `role` do token e bloqueia com 403 se não for `ADMIN`. Esconder os botões de cadastro/edição na interface pro Colaborador é só cosmético; sem a verificação no servidor, qualquer usuário consegue chamar a rota diretamente.

## 5. Infraestrutura

| Camada | Onde | Custo |
|---|---|---|
| Frontend (estático) | Netlify (plano Free — permite uso comercial) | R$0 |
| Backend (Fastify) | Render — workspace Hobby (R$0) + instância **Starter** do web service | ~US$7/mês (~R$36-40 com IOF) |
| Banco de dados | Neon — plano Free, com scale-to-zero | R$0 |

**Cron de keep-alive (Neon):** configurar um cron (GitHub Actions) batendo num endpoint do backend a cada ~4 minutos, **somente durante o horário comercial da loja**, para evitar que o banco entre em scale-to-zero durante o uso ativo. Consumo estimado: ~55-75 das 100 CU-hours gratuitas/mês — dentro do limite free.

**Decisão tomada e descartada:** Vercel (Function nativa do Fastify) e Supabase como BaaS completo foram avaliados e descartados — Vercel por custo (Pro obrigatório para uso comercial, ~R$104/mês) e Supabase por ter sido substituído pela decisão de manter backend Fastify próprio com Neon.

**Capacitor (Android):** avaliado e definido como **upgrade futuro**, não incluso no v1. Se for desenvolvido depois: `npx cap add android`, gerar `.apk` assinado, distribuir direto (sem Play Store) já que é cliente único.

## 6. Pontos de Risco a Testar com Cuidado Antes da Entrega

1. **Limpeza de órfão** — excluir o último SKU de um produto deve apagar o produto pai, sem deixar registro órfão nem apagar dado errado.
2. **Constraint de unicidade do código de barras** — garantir que a validação de duplicidade dá erro amigável, não erro de banco crú, quando alguém tenta cadastrar um código já existente.
3. **Autorização por role aplicada no backend, não só no frontend** — testar manualmente que um usuário `COLABORADOR` recebe 403 ao chamar diretamente (via curl/Postman, não só pela UI) uma rota de criar/editar/excluir — esconder botão na tela não é controle de acesso.

## 7. Ordem Sugerida de Implementação

1. Schema Prisma + migrations no Neon (incluindo `Role` enum no model `User`)
2. Backend: rota de login (JWT, com `role` no payload) e middleware de autorização por role
3. Backend: rotas CRUD de Product/Sku/Barcode com fastify-type-provider-zod, protegidas por `role: ADMIN` nas rotas de escrita
4. Backend: rota de busca por barcode (acessível a `ADMIN` e `COLABORADOR`)
5. Frontend: tela de login + scanner (html5-qrcode) + tela de resultado
6. Frontend: telas de cadastro (produto, SKU, código de barras) — visíveis apenas para `ADMIN`
7. PWA: manifest, service worker, ícone, teste de instalação no Android
8. Deploy: Netlify (frontend) + Render Starter (backend) + Neon (banco)
9. Cron de keep-alive (GitHub Actions)
10. Teste manual dos três pontos de risco (seção 6) com dados reais da loja, incluindo teste de autorização com usuário Colaborador

## 8. Convenções de Código e Qualidade

### 8.1 Dependências
- Priorizar **versões estáveis** das bibliotecas. Não usar a última versão se ela for RC, beta ou recém-lançada sem histórico de estabilidade.
- Antes de instalar qualquer dependência, verificar a versão LTS/stable no npm e preferir releases com ampla adoção.
- **Exceção obrigatória — Node.js:** usar **22.21+ ou 24.10+** especificamente. Essas são as versões mínimas onde `process.loadEnvFile()` nativo é estável, sustentando a decisão de não usar dotenv. Nunca escolher uma versão mais antiga de Node "por estabilidade" sem remover essa dependência.
- **Exceção obrigatória — compatibilidade inter-pacotes:** se um pacote exige uma versão específica de outro para funcionar, usar essa versão mesmo que não seja a mais recente. Exemplo: se `vite-plugin-pwa` exige Vite 8, usar Vite 8 — não fazer downgrade para Vite 7 "por estabilidade" quebrando a compatibilidade.

### 8.2 Git Conventional Commits
Todos os commits devem seguir a convenção [Conventional Commits](https://www.conventionalcommits.org/):

```
<tipo>[escopo opcional]: <descrição curta>

[corpo opcional]

[rodapé opcional]
```

**Tipos permitidos:**
| Tipo | Quando usar |
|---|---|
| `feat` | Nova funcionalidade |
| `fix` | Correção de bug |
| `chore` | Tarefas de manutenção (deps, config) |
| `refactor` | Refatoração sem mudança de comportamento |
| `style` | Formatação, sem lógica alterada |
| `docs` | Documentação |
| `test` | Adição ou ajuste de testes |
| `ci` | Mudanças em CI/CD |
| `perf` | Melhorias de performance |
| `build` | Mudanças no sistema de build |

**Exemplos:**
```
feat(auth): add JWT middleware with role verification
fix(barcode): return 409 on duplicate barcode instead of raw db error
chore(deps): bump prisma to 5.x stable
refactor(scanner): extract barcode lookup into a reusable hook
```

### 8.3 Componentes shadcn/ui
- **Nunca criar componentes UI do zero** quando um equivalente shadcn/ui existir.
- Instalar sempre via CLI oficial:
  ```bash
  npx shadcn@latest add <nome-do-componente>
  ```
- Reutilizar o componente instalado em todas as telas que precisarem dele — não duplicar nem criar variantes ad-hoc.
- Manter o padrão visual shadcn/ui em todo o projeto (cores, espaçamento, tipografia do design system).

### 8.4 Tema Light / Dark / System
- Implementar seguindo o método oficial do shadcn/ui para Vite:
  https://ui.shadcn.com/docs/dark-mode/vite
- O tema deve ter **três modos**: Light, Dark e System (segue a preferência do SO).
- O seletor de tema deve estar acessível globalmente (ex: header ou menu de configurações).
- Nunca usar `className` com cores hardcoded (ex: `text-gray-900`); usar sempre tokens do design system (`text-foreground`, `bg-background`, etc.) para garantir que o tema funcione corretamente.

### 8.5 Reutilização e Limpeza de Código
- Sempre verificar se já existe um componente, hook ou utilitário que resolve o problema antes de criar um novo.
- Extrair lógica repetida em hooks customizados (`useXxx`) ou funções utilitárias em `lib/`.
- Manter arquivos concisos: se um arquivo ultrapassar ~200 linhas, avaliar se pode ser dividido.
- Sem `console.log` de debug no código commitado — usar logs estruturados no backend (Fastify logger) e remover logs temporários antes do commit.

### 8.6 Think Before Coding

Don't assume. Don't hide confusion. Surface tradeoffs.

Before implementing:
- State your assumptions explicitly. If uncertain, ask.
- If multiple interpretations exist, present them - don't pick silently.
- If a simpler approach exists, say so. Push back when warranted.
- If something is unclear, stop. Name what's confusing. Ask.

### 8.7 Simplicity First

Minimum code that solves the problem. Nothing speculative.
- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

Ask yourself: "Would a senior engineer say this is overcomplicated?" If yes, simplify.

### 8.8 Surgical Changes

Touch only what you must. Clean up only your own mess.

When editing existing code:
- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it - don't delete it.

When your changes create orphans:
- Remove imports/variables/functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.

The test: Every changed line should trace directly to the user's request.
