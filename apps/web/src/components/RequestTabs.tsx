import type { KeyValue } from "@zinsono/shared";
import type {
  AuthType,
  BodyType,
  RequestAuth,
  RequestBody,
  RequestModel,
} from "@/db";
import { updateRequest } from "@/lib/actions";
import type { VarMap } from "@/lib/template";
import { CodeEditor, type EditorLang } from "./CodeEditor";
import { KeyValueEditor } from "./KeyValueEditor";
import type { TemplateCtx } from "./TemplateInput";

/* ---------- Body ---------- */

const BODY_TYPES: { value: BodyType; label: string }[] = [
  { value: "none", label: "Nenhum" },
  { value: "json", label: "JSON" },
  { value: "text", label: "Texto" },
  { value: "form", label: "Form URL-encoded" },
];

export function BodyTab({
  request,
  vars,
  template,
}: {
  request: RequestModel;
  vars: VarMap;
  template?: TemplateCtx;
}) {
  const body = request.body;
  const setBody = (patch: Partial<RequestBody>) =>
    void updateRequest(request.id, { body: { ...body, ...patch } });

  return (
    <div className="flex h-full flex-col">
      <div className="flex shrink-0 items-center gap-2 border-b border-border px-2 py-1.5">
        <select
          value={body.type}
          onChange={(e) => setBody({ type: e.target.value as BodyType })}
          className="cursor-pointer rounded bg-surface-2 px-2 py-1 text-[12px] outline-none"
        >
          {BODY_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
        {body.type === "json" && (
          <button
            onClick={() => {
              try {
                setBody({
                  content: JSON.stringify(JSON.parse(body.content), null, 2),
                });
              } catch {
                /* ignora se inválido */
              }
            }}
            className="rounded px-2 py-1 text-[11px] text-muted hover:bg-surface-2 hover:text-fg"
          >
            Formatar
          </button>
        )}
      </div>

      <div className="min-h-0 flex-1">
        {body.type === "none" ? (
          <div className="flex h-full items-center justify-center text-[12px] text-muted">
            Esta request não tem body
          </div>
        ) : body.type === "form" ? (
          <div className="overflow-y-auto">
            <KeyValueEditor
              items={body.formItems}
              onChange={(formItems) => setBody({ formItems })}
              namePlaceholder="campo"
              template={template}
            />
          </div>
        ) : (
          <CodeEditor
            value={body.content}
            onChange={(content) => setBody({ content })}
            language={(body.type === "json" ? "json" : "text") as EditorLang}
            vars={vars}
          />
        )}
      </div>
    </div>
  );
}

/* ---------- Auth ---------- */

const AUTH_TYPES: { value: AuthType; label: string }[] = [
  { value: "none", label: "Nenhuma" },
  { value: "bearer", label: "Bearer Token" },
  { value: "basic", label: "Basic Auth" },
  { value: "apikey", label: "API Key" },
];

function Field({
  label,
  value,
  onChange,
  type = "text",
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  type?: string;
}) {
  return (
    <label className="flex items-center gap-3 px-3 py-2 text-[12px]">
      <span className="w-24 shrink-0 text-muted">{label}</span>
      <input
        type={type}
        value={value}
        onChange={(e) => onChange(e.target.value)}
        spellCheck={false}
        className="flex-1 rounded bg-surface-2 px-2 py-1 font-mono outline-none focus:ring-1 focus:ring-accent"
      />
    </label>
  );
}

export function AuthTab({ request }: { request: RequestModel }) {
  const auth = request.auth;
  const setAuth = (patch: Partial<RequestAuth>) =>
    void updateRequest(request.id, { auth: { ...auth, ...patch } });

  return (
    <div className="flex h-full flex-col">
      <div className="shrink-0 border-b border-border px-2 py-1.5">
        <select
          value={auth.type}
          onChange={(e) => setAuth({ type: e.target.value as AuthType })}
          className="cursor-pointer rounded bg-surface-2 px-2 py-1 text-[12px] outline-none"
        >
          {AUTH_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {t.label}
            </option>
          ))}
        </select>
      </div>

      <div className="flex-1 overflow-y-auto py-2">
        {auth.type === "none" && (
          <div className="flex h-full items-center justify-center text-[12px] text-muted">
            Sem autenticação
          </div>
        )}
        {auth.type === "bearer" && (
          <Field
            label="Token"
            value={auth.token}
            onChange={(token) => setAuth({ token })}
          />
        )}
        {auth.type === "basic" && (
          <>
            <Field
              label="Usuário"
              value={auth.username}
              onChange={(username) => setAuth({ username })}
            />
            <Field
              label="Senha"
              value={auth.password}
              onChange={(password) => setAuth({ password })}
            />
          </>
        )}
        {auth.type === "apikey" && (
          <>
            <Field
              label="Chave"
              value={auth.key}
              onChange={(key) => setAuth({ key })}
            />
            <Field
              label="Valor"
              value={auth.value}
              onChange={(value) => setAuth({ value })}
            />
            <label className="flex items-center gap-3 px-3 py-2 text-[12px]">
              <span className="w-24 shrink-0 text-muted">Adicionar em</span>
              <select
                value={auth.addTo}
                onChange={(e) =>
                  setAuth({ addTo: e.target.value as "header" | "query" })
                }
                className="rounded bg-surface-2 px-2 py-1 outline-none"
              >
                <option value="header">Header</option>
                <option value="query">Query param</option>
              </select>
            </label>
          </>
        )}
      </div>
    </div>
  );
}

/* ---------- Query / Headers ---------- */

export function KvTab({
  request,
  field,
  namePlaceholder,
  template,
}: {
  request: RequestModel;
  field: "params" | "headers";
  namePlaceholder: string;
  template?: TemplateCtx;
}) {
  const items = request[field];
  return (
    <div className="h-full overflow-y-auto">
      <KeyValueEditor
        items={items}
        onChange={(next: KeyValue[]) =>
          void updateRequest(request.id, { [field]: next })
        }
        namePlaceholder={namePlaceholder}
        template={template}
      />
    </div>
  );
}
