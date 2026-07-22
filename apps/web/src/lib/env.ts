import { db, type Environment } from "@/db";
import { resolveMapValues, type VarMap } from "./template";

const uid = () => crypto.randomUUID();

export async function ensureBaseEnv(workspaceId: string) {
  await db.transaction("rw", db.environments, async () => {
    const bases = await db.environments
      .where("workspaceId")
      .equals(workspaceId)
      .and((e) => e.isBase)
      .toArray();
    if (bases.length === 0) {
      await db.environments.add({
        id: uid(),
        workspaceId,
        name: "Base",
        isBase: true,
        color: null,
        vars: [],
        sortKey: 0,
      });
    } else if (bases.length > 1) {
      // Self-heal: mantém o que tiver mais variáveis, remove duplicatas
      const keep = bases.reduce((a, b) => (b.vars.length > a.vars.length ? b : a));
      await db.environments.bulkDelete(
        bases.filter((b) => b.id !== keep.id).map((b) => b.id),
      );
    }
  });
}

export async function createSubEnv(workspaceId: string): Promise<string> {
  const id = uid();
  const existing = await db.environments
    .where("workspaceId")
    .equals(workspaceId)
    .toArray();
  const maxSort = existing.reduce((m, e) => Math.max(m, e.sortKey), 0);
  await db.environments.add({
    id,
    workspaceId,
    name: "Novo environment",
    isBase: false,
    color: "#7c5fd3",
    vars: [],
    sortKey: maxSort + 1000,
  });
  return id;
}

export async function updateEnv(id: string, patch: Partial<Environment>) {
  await db.environments.update(id, patch);
}

export async function deleteEnv(id: string) {
  await db.environments.delete(id);
}

/** Mapa de variáveis efetivo: base sobrescrito pelo sub-environment ativo. */
export function buildVarMap(
  environments: Environment[],
  activeSubId: string | null,
): VarMap {
  const map: VarMap = {};
  const base = environments.find((e) => e.isBase);
  const active = activeSubId
    ? environments.find((e) => e.id === activeSubId)
    : undefined;
  for (const env of [base, active]) {
    if (!env) continue;
    for (const v of env.vars) {
      if (v.enabled && v.name.trim()) map[v.name.trim()] = v.value;
    }
  }
  // Resolve variável que referencia outra variável ({{ base }}/api)
  return resolveMapValues(map);
}
