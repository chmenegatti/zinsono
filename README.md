# Zinsono

Cliente REST web inspirado no **Insomnia clássico** (layout de 3 painéis, sem abas de documento). Local-first: seus dados ficam no navegador (IndexedDB), sem conta nem login. Um proxy Node executa as requests para contornar o CORS e capturar timings reais.

![layout](https://img.shields.io/badge/layout-3%20pain%C3%A9is-7c5fd3) ![stack](https://img.shields.io/badge/stack-React%2019%20%2B%20Fastify-26a69a)

## Recursos

- **Workspaces, pastas e requests** — árvore com drag-and-drop, menu de contexto, renomear inline
- **Envio de requests REST** — proxy Fastify + undici; status, headers, tamanho e **timeline** (conexão / TTFB / download)
- **Viewer de resposta** — JSON/HTML/XML com syntax highlight que **segue o tema**, preview de HTML em iframe, imagens inline, headers, cookies, timeline e histórico (últimas 20)
- **Editor de request** — Body (CodeMirror: JSON, texto, form url-encoded), Auth (Bearer / Basic / API Key), Query params e Headers
- **Environments & variáveis** — variáveis `{{ var }}` com base + sub-environments; **pills clicáveis** na URL (estilo Insomnia) que abrem um modal pra ver o valor resolvido, editar e trocar de environment; variável pode referenciar outra variável (resolução recursiva); compatível com nunjucks `{{ _.var }}` / `{{ _['var'] }}`
- **Response tags (auto-request)** — encadeie requests: um campo pode referenciar o valor de outra resposta via JSONPath (ex.: `$.access_token`), com trigger `always` / `no-history` / `never` que reexecuta a request referenciada automaticamente
- **Cookie jar** — cookies persistidos por workspace, reenviados automaticamente (domain/path/secure conforme RFC 6265), com gerenciador
- **Temas** — 8 temas (Zinsono Dark/Light, Material, One Dark, Dracula, Solarized Dark/Light, High Contrast)
- **Tamanho de fonte configurável** — zoom da interface + fonte de body/resposta, persistidos
- **Import / Export** — importa Insomnia **v4 e v5** (JSON ou YAML), **HAR** (HTTP Archive) e comandos **cURL**; exporta em Insomnia v4 (JSON). Detecção automática de formato
- **Gerar código** — cURL e `fetch` a partir da request (com templates resolvidos)
- **Multi-seleção** — Ctrl/Shift+click para mover/excluir requests em massa
- **Atalhos** — `Ctrl+Enter` enviar · `Ctrl+P` quick switcher · `Ctrl+E` environments · `Ctrl+Alt+N` nova request

## Stack

| Camada | Tecnologia |
|--------|-----------|
| Monorepo | pnpm workspaces |
| Frontend | React 19, Vite, TypeScript, Tailwind CSS v4 |
| Editor | CodeMirror 6 |
| Estado | Zustand |
| Dados | Dexie (IndexedDB) |
| Backend | Fastify + undici (proxy de execução) |
| Painéis | react-resizable-panels |

## Estrutura

```
apps/
  web/       React + Vite (interface)
  server/    Fastify (proxy /api/execute + serve o build em produção)
packages/
  shared/    tipos e schemas Zod compartilhados
```

## Desenvolvimento

Requer Node ≥ 20 e pnpm.

```bash
pnpm install
pnpm dev          # web em :5173, server em :4000 (Vite faz proxy de /api)
```

Outros scripts:

```bash
pnpm typecheck    # checa tipos nos 3 pacotes
pnpm build        # build de produção do frontend
```

## Docker

A imagem única faz o build do frontend e sobe o Fastify servindo os estáticos **e** o proxy na mesma porta (`3456`), anexado à rede externa `nemesis-starter_nemesis`.

```bash
# build (usa a rede do host para baixar dependências)
docker build --network=host -t zinsono:latest .

# subir
docker compose up -d --no-build
```

Acesse em **http://localhost:3456**.

Variáveis de ambiente (definidas no `docker-compose.yml`):

| Var | Padrão | Descrição |
|-----|--------|-----------|
| `PORT` | `3456` | porta HTTP |
| `HOST` | `0.0.0.0` | interface de bind |
| `NODE_ENV` | `production` | ativa o serviço de estáticos |

## Arquitetura de envio

O navegador não faz a request diretamente (CORS). O fluxo é:

```
web  ──POST /api/execute──▶  Fastify  ──undici──▶  API alvo
     ◀── status, headers, body(base64), timings ──
```

O body volta em base64 (suporta binário); o frontend decide como renderizar (JSON, HTML, imagem, texto). Cookies e templates `{{ }}` são resolvidos no cliente antes do envio.

## Privacidade

Tudo é local. Workspaces, requests, environments, histórico e cookies vivem no IndexedDB do seu navegador. O servidor é **stateless** — apenas encaminha a request e devolve a resposta.
