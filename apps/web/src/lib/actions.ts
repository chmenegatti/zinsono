import { db, type RequestModel } from "@/db";
import { useUiStore } from "@/lib/store";
import { ensureBaseEnv } from "@/lib/env";

const uid = () => crypto.randomUUID();
const SORT_GAP = 1000;

async function siblingsMaxSort(workspaceId: string, parentKey: string | null) {
  const [folders, requests] = await Promise.all([
    db.folders
      .where("workspaceId")
      .equals(workspaceId)
      .and((f) => f.parentId === parentKey)
      .toArray(),
    db.requests
      .where("workspaceId")
      .equals(workspaceId)
      .and((r) => r.folderId === parentKey)
      .toArray(),
  ]);
  const keys = [...folders, ...requests].map((n) => n.sortKey);
  return keys.length ? Math.max(...keys) : 0;
}

/* ---------- workspaces ---------- */

export async function ensureSeed() {
  const st = useUiStore.getState();
  // Transaction serializa chamadas concorrentes (StrictMode dispara 2x):
  // a segunda vê count>0 e não recria o workspace.
  await db.transaction("rw", db.workspaces, async () => {
    if ((await db.workspaces.count()) === 0) {
      await db.workspaces.add({
        id: uid(),
        name: "Meu Workspace",
        createdAt: Date.now(),
      });
    }
  });

  let activeId = st.activeWorkspaceId;
  if (!activeId || !(await db.workspaces.get(activeId))) {
    const first = await db.workspaces.orderBy("createdAt").first();
    activeId = first?.id ?? null;
    if (activeId) st.setActiveWorkspace(activeId);
  }
  if (activeId) await ensureBaseEnv(activeId);
}

export async function createWorkspace(name: string) {
  const id = uid();
  await db.workspaces.add({ id, name, createdAt: Date.now() });
  await ensureBaseEnv(id);
  useUiStore.getState().setActiveWorkspace(id);
}

export async function renameWorkspace(id: string, name: string) {
  await db.workspaces.update(id, { name });
}

export async function deleteWorkspace(id: string) {
  await db.transaction(
    "rw",
    db.workspaces,
    db.folders,
    db.requests,
    db.environments,
    db.cookies,
    async () => {
      await db.folders.where("workspaceId").equals(id).delete();
      await db.requests.where("workspaceId").equals(id).delete();
      await db.environments.where("workspaceId").equals(id).delete();
      await db.cookies.where("workspaceId").equals(id).delete();
      await db.workspaces.delete(id);
    },
  );
  const st = useUiStore.getState();
  if (st.activeWorkspaceId === id) st.setActiveWorkspace(null);
  await ensureSeed();
}

/* ---------- requests ---------- */

export async function createRequest(
  workspaceId: string,
  folderId: string | null,
): Promise<string> {
  const id = uid();
  const now = Date.now();
  const sortKey = (await siblingsMaxSort(workspaceId, folderId)) + SORT_GAP;
  await db.requests.add({
    id,
    workspaceId,
    folderId,
    name: "Nova request",
    method: "GET",
    url: "",
    params: [],
    headers: [],
    body: { type: "none", content: "", formItems: [] },
    auth: {
      type: "none",
      token: "",
      username: "",
      password: "",
      key: "",
      value: "",
      addTo: "header",
    },
    sortKey,
    createdAt: now,
    updatedAt: now,
  });
  const st = useUiStore.getState();
  st.setSelectedRequest(id);
  st.setEditingNode(id);
  return id;
}

export async function updateRequest(id: string, patch: Partial<RequestModel>) {
  await db.requests.update(id, { ...patch, updatedAt: Date.now() });
}

export async function renameRequest(id: string, name: string) {
  await updateRequest(id, { name });
}

export async function duplicateRequest(id: string) {
  const r = await db.requests.get(id);
  if (!r) return;
  const copy = structuredClone(r);
  copy.id = uid();
  copy.name = `${r.name} (cópia)`;
  copy.sortKey = r.sortKey + 1;
  copy.createdAt = copy.updatedAt = Date.now();
  await db.requests.add(copy);
  useUiStore.getState().setSelectedRequest(copy.id);
}

export async function deleteRequest(id: string) {
  await db.requests.delete(id);
  const st = useUiStore.getState();
  if (st.selectedRequestId === id) st.setSelectedRequest(null);
}

export async function bulkMoveRequests(ids: string[], folderId: string | null) {
  if (ids.length === 0) return;
  // recalcula sortKey no destino pra manter ordem estável
  const first = await db.requests.get(ids[0]);
  if (!first) return;
  const base = (await siblingsMaxSort(first.workspaceId, folderId)) + SORT_GAP;
  await db.transaction("rw", db.requests, async () => {
    let i = 0;
    for (const id of ids) {
      await db.requests.update(id, { folderId, sortKey: base + i * SORT_GAP });
      i++;
    }
  });
}

export async function bulkDeleteRequests(ids: string[]) {
  if (ids.length === 0) return;
  await db.requests.bulkDelete(ids);
  const st = useUiStore.getState();
  if (st.selectedRequestId && ids.includes(st.selectedRequestId))
    st.setSelectedRequest(null);
}

export async function moveRequest(
  id: string,
  folderId: string | null,
  sortKey: number,
) {
  await db.requests.update(id, { folderId, sortKey });
}

/* ---------- folders ---------- */

export async function createFolder(workspaceId: string, parentId: string | null) {
  const id = uid();
  const sortKey = (await siblingsMaxSort(workspaceId, parentId)) + SORT_GAP;
  await db.folders.add({ id, workspaceId, parentId, name: "Nova pasta", sortKey });
  useUiStore.getState().setEditingNode(id);
  return id;
}

export async function renameFolder(id: string, name: string) {
  await db.folders.update(id, { name });
}

export async function toggleFolderCollapsed(id: string) {
  const f = await db.folders.get(id);
  if (f) await db.folders.update(id, { collapsed: !f.collapsed });
}

export async function deleteFolder(id: string) {
  const selected = useUiStore.getState().selectedRequestId;
  await db.transaction("rw", db.folders, db.requests, async () => {
    const stack = [id];
    while (stack.length) {
      const fid = stack.pop()!;
      const children = await db.folders.where("parentId").equals(fid).toArray();
      stack.push(...children.map((c) => c.id));
      if (selected) {
        const inside = await db.requests
          .where("folderId")
          .equals(fid)
          .and((r) => r.id === selected)
          .count();
        if (inside > 0) useUiStore.getState().setSelectedRequest(null);
      }
      await db.requests.where("folderId").equals(fid).delete();
      await db.folders.delete(fid);
    }
  });
}

export async function moveFolder(
  id: string,
  parentId: string | null,
  sortKey: number,
) {
  // Impede mover pasta pra dentro de si mesma / descendente
  let cur = parentId;
  while (cur) {
    if (cur === id) return;
    const f = await db.folders.get(cur);
    cur = f?.parentId ?? null;
  }
  await db.folders.update(id, { parentId, sortKey });
}
