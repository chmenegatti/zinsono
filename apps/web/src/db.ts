import Dexie, { type EntityTable } from "dexie";
import type { HttpMethod, KeyValue, Timings } from "@zinsono/shared";

export interface Workspace {
  id: string;
  name: string;
  createdAt: number;
}

export interface Folder {
  id: string;
  workspaceId: string;
  parentId: string | null;
  name: string;
  sortKey: number;
  collapsed?: boolean;
}

export type BodyType = "none" | "json" | "text" | "form";
export type AuthType = "none" | "bearer" | "basic" | "apikey";

export interface RequestBody {
  type: BodyType;
  content: string;
  formItems: KeyValue[];
}

export interface RequestAuth {
  type: AuthType;
  token: string;
  username: string;
  password: string;
  key: string;
  value: string;
  addTo: "header" | "query";
}

export interface RequestModel {
  id: string;
  workspaceId: string;
  folderId: string | null;
  name: string;
  method: HttpMethod;
  url: string;
  params: KeyValue[];
  headers: KeyValue[];
  body: RequestBody;
  auth: RequestAuth;
  sortKey: number;
  createdAt: number;
  updatedAt: number;
}

export interface ResponseModel {
  id: string;
  requestId: string;
  status: number;
  statusText: string;
  headers: [string, string][];
  bodyBase64: string;
  size: number;
  timings: Timings;
  executedAt: number;
}

export interface Environment {
  id: string;
  workspaceId: string;
  name: string;
  isBase: boolean;
  color: string | null;
  vars: KeyValue[];
  sortKey: number;
}

export interface Cookie {
  id: string;
  workspaceId: string;
  domain: string;
  hostOnly: boolean;
  path: string;
  name: string;
  value: string;
  secure: boolean;
  httpOnly: boolean;
  expires: number | null; // epoch ms; null = sessão
  createdAt: number;
}

export const db = new Dexie("zinsono") as Dexie & {
  workspaces: EntityTable<Workspace, "id">;
  folders: EntityTable<Folder, "id">;
  requests: EntityTable<RequestModel, "id">;
  responses: EntityTable<ResponseModel, "id">;
  environments: EntityTable<Environment, "id">;
  cookies: EntityTable<Cookie, "id">;
};

// Índices: campos nullable (parentId/folderId) só são consultados
// com valor não-nulo; raiz é filtrada em JS a partir do índice workspaceId.
db.version(1).stores({
  workspaces: "id, createdAt",
  folders: "id, workspaceId, parentId",
  requests: "id, workspaceId, folderId",
});

db.version(2).stores({
  workspaces: "id, createdAt",
  folders: "id, workspaceId, parentId",
  requests: "id, workspaceId, folderId",
  responses: "id, requestId",
});

db.version(3).stores({
  workspaces: "id, createdAt",
  folders: "id, workspaceId, parentId",
  requests: "id, workspaceId, folderId",
  responses: "id, requestId",
  environments: "id, workspaceId",
});

db.version(4).stores({
  workspaces: "id, createdAt",
  folders: "id, workspaceId, parentId",
  requests: "id, workspaceId, folderId",
  responses: "id, requestId",
  environments: "id, workspaceId",
  cookies: "id, workspaceId, [workspaceId+domain]",
});
