import { parse as parseYaml } from "yaml";
import { importInsomnia } from "./insomnia";
import { importInsomniaV5 } from "./insomnia5";
import { importHar } from "./har";

export interface ImportResult {
  workspaceId: string;
  format: string;
}

function parseText(text: string, filename: string): unknown {
  const isYaml = /\.ya?ml$/i.test(filename);
  if (isYaml) return parseYaml(text);
  // .json / .har são JSON; se falhar, tenta YAML (arquivos sem extensão clara)
  try {
    return JSON.parse(text);
  } catch {
    return parseYaml(text);
  }
}

/** Detecta o formato do arquivo e importa. Suporta Insomnia v4/v5, HAR. */
export async function importFile(
  text: string,
  filename: string,
): Promise<ImportResult> {
  const data = parseText(text, filename);
  if (!data || typeof data !== "object") {
    throw new Error("Arquivo vazio ou inválido");
  }
  const root = data as Record<string, unknown>;
  const type = String(root.type ?? "");
  const log = root.log as { entries?: unknown } | undefined;

  // Insomnia v4: { __export_format: 4, resources: [...] }
  if (Array.isArray(root.resources) && root.__export_format) {
    return { workspaceId: await importInsomnia(root), format: "Insomnia v4" };
  }
  // Insomnia v5: type "collection.insomnia.rest/5.x" ou "environment..." / tem `collection`
  if (
    type.startsWith("collection.insomnia.rest/5") ||
    type.startsWith("environment.insomnia.rest/5") ||
    Array.isArray(root.collection)
  ) {
    return { workspaceId: await importInsomniaV5(root), format: "Insomnia v5" };
  }
  // HAR: { log: { entries: [...] } }
  if (log && Array.isArray(log.entries)) {
    return { workspaceId: await importHar(root), format: "HAR" };
  }

  throw new Error(
    "Formato não reconhecido. Esperado Insomnia v4/v5 (JSON/YAML) ou HAR.",
  );
}
