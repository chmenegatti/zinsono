# Zinsono — Plano

Clone web do Insomnia **clássico** (layout 3 painéis, sem abas de documento).

## Decisões

- Escopo de protocolo: **REST/HTTP apenas** (GraphQL/WS/SSE fora do MVP)
- Persistência: **IndexedDB no browser** (Dexie), local-first, sem login
- Backend existe só como **proxy de execução** de requests (CORS) — stateless

## Stack

- **Monorepo**: pnpm workspaces + Turborepo
  - `apps/web` — React 19 + Vite + TypeScript
  - `apps/server` — Fastify + undici (proxy HTTP)
  - `packages/shared` — tipos + schemas Zod (spec de request, resposta, timings)
- **UI**: Tailwind CSS v4 + shadcn/ui (Radix). Temas via CSS variables.
- **Editor**: CodeMirror 6 (JSON/XML, folding, highlight)
- **Estado**: Zustand
- **Painéis**: react-resizable-panels
- **Dados**: Dexie (IndexedDB)

## Arquitetura de envio

```
web (spec da request + env resolvido)
  → POST /api/execute (Fastify)
    → undici request (captura timings: DNS, TCP, TLS, TTFB, download)
  ← { status, headers, body(base64), cookies, size, timings }
```

- Body volta base64 pra suportar binário; web decide render (JSON pretty, raw, HTML preview, imagem).
- Limite de tamanho de resposta configurável (default 20MB).
- Redirects, TLS insecure toggle e timeout controlados por opções da request.

## Modelo de dados (Dexie)

- `workspaces` — id, name, createdAt
- `environments` — id, workspaceId, name, vars (Record<string,string>), isActive
- `folders` — id, workspaceId, parentId?, name, sortKey
- `requests` — id, workspaceId, folderId?, name, method, url, params[], headers[], body {type: none|json|text|form|multipart|file, content}, auth {type: none|bearer|basic|apikey, ...}, options {timeout, followRedirects, validateTLS}, sortKey
- `responses` — id, requestId, status, headers, bodyRef, size, timings, executedAt (histórico, cap N por request)
- `settings` — theme, atalhos, etc.

## Layout clássico

3 colunas redimensionáveis:

1. **Sidebar**: seletor de workspace, dropdown de environment, filtro, árvore pastas/requests (drag-and-drop, menu de contexto: rename/duplicate/delete)
2. **Request**: linha método+URL+Send; abas **Body | Auth | Query | Headers | Docs**
3. **Response**: barra status·tempo·tamanho; abas **Preview | Headers | Cookies | Timeline**

## Environments / templating

- Sintaxe `{{ varName }}` em URL, headers, params, body
- Autocomplete no editor; highlight de var resolvida/não-resolvida
- Base environment + sub-environments por workspace (merge)

## Temas

- CSS variables (`--bg`, `--fg`, `--accent`, ...) + `data-theme` no root
- MVP: dark (default) e light; depois extras estilo Insomnia (Purple/Material/One Dark)
- Persistido em `settings`

## Atalhos

- `Ctrl+Enter` — enviar
- `Ctrl+P` — quick switcher de request
- `Ctrl+E` — editor de environment
- `Ctrl+N` — nova request

## Fases

1. ✅ **Scaffold**: monorepo, Tailwind, temas dark/light, layout 3 painéis resizable
2. ✅ **CRUD**: workspaces/pastas/requests, Dexie, sidebar com drag-and-drop
3. ✅ **Envio**: proxy Fastify, response viewer (pretty/raw/preview/timeline), histórico
4. ✅ **Environments**: templating `{{ }}`, auth, query params, headers editor
5. ✅ **Polish**: troca de tema (8 temas), atalhos, import/export (Insomnia v4 JSON, cURL), gerar código
6. ✅ **Extras**: cookie jar (jar persistente + auto-injeção), duplicar/mover requests em massa (multi-select)
