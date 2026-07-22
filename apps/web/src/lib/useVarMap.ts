import { useLiveQuery } from "dexie-react-hooks";
import { db, type Environment } from "@/db";
import { useUiStore } from "./store";
import { buildVarMap } from "./env";
import type { VarMap } from "./template";

const EMPTY: VarMap = {};

export function useVarMap(workspaceId: string | null): VarMap {
  const activeSubId = useUiStore((s) =>
    workspaceId ? (s.activeEnvByWorkspace[workspaceId] ?? null) : null,
  );
  const envs = useLiveQuery(
    () =>
      workspaceId
        ? db.environments.where("workspaceId").equals(workspaceId).toArray()
        : Promise.resolve<Environment[]>([]),
    [workspaceId],
  );
  if (!envs) return EMPTY;
  return buildVarMap(envs, activeSubId);
}
