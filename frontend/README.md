# Frontend do Saiko System

PWA em React + TypeScript + Vite para consultar preços pela câmera do celular e gerenciar o catálogo. A visão geral do projeto e a instalação completa estão no [README principal](../README.md).

## Rodar em desenvolvimento

Com o backend rodando na porta 3000:

```bash
npm install
cp .env.example .env
npm run dev
```

O Vite serve o app em `https://localhost:5173` e encaminha `/api` para o backend.

### Pelo celular

1. Conecte o celular à mesma rede do computador.
2. Abra o endereço `Network` que o Vite mostra no terminal, como `https://192.168.0.10:5173`.
3. Aceite o aviso de certificado. Ele é gerado localmente, e o HTTPS é exigido para liberar a câmera.

O `npm run dev` fica acessível a toda a rede. Use apenas em redes confiáveis.

## Variável de ambiente

| Variável | Desenvolvimento | Produção |
| --- | --- | --- |
| `VITE_API_URL` | Deixe sem definir, para usar o proxy `/api`. | Obrigatória no build: URL pública da API. |

## Comandos

| Comando | O que faz |
| --- | --- |
| `npm run dev` | Servidor de desenvolvimento |
| `npm run build` | Checa os tipos e gera a versão de produção em `dist/` |
| `npm run preview` | Serve a versão gerada em `dist/` |
| `npm run lint` | Verifica o código com o `oxlint` |
| `npm test` | Roda os testes, com a API simulada |

## Organização de `src/`

| Pasta | Conteúdo |
| --- | --- |
| `pages/` | Telas: login, scanner e administração (`admin/`) |
| `routes/` | Rotas e proteção por login e papel |
| `components/ui/` | Componentes do shadcn/ui, instalados pela CLI |
| `components/layout/` | Estrutura comum das telas |
| `hooks/` | Autenticação e leitura pela câmera |
| `lib/` | Cliente da API, cache de consultas, tema e utilitários |
| `types/` | Tipos das respostas da API |
