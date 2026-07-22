import { z } from "zod";

export const HTTP_METHODS = [
  "GET",
  "POST",
  "PUT",
  "PATCH",
  "DELETE",
  "HEAD",
  "OPTIONS",
] as const;

export const httpMethodSchema = z.enum(HTTP_METHODS);
export type HttpMethod = z.infer<typeof httpMethodSchema>;

export const keyValueSchema = z.object({
  id: z.string(),
  name: z.string(),
  value: z.string(),
  enabled: z.boolean().default(true),
});
export type KeyValue = z.infer<typeof keyValueSchema>;

export const executeOptionsSchema = z.object({
  timeoutMs: z.number().int().positive().max(300_000).default(30_000),
  followRedirects: z.boolean().default(true),
  validateTLS: z.boolean().default(true),
  maxResponseBytes: z
    .number()
    .int()
    .positive()
    .default(20 * 1024 * 1024),
});
export type ExecuteOptions = z.infer<typeof executeOptionsSchema>;

export const executeRequestSchema = z.object({
  method: httpMethodSchema,
  url: z.string().min(1),
  headers: z.array(keyValueSchema).default([]),
  body: z.string().nullable().default(null),
  options: executeOptionsSchema.prefault({}),
});
export type ExecuteRequest = z.infer<typeof executeRequestSchema>;

export interface Timings {
  dns?: number;
  connect?: number;
  tls?: number;
  ttfb: number;
  download: number;
  total: number;
}

export interface ExecuteResult {
  status: number;
  statusText: string;
  headers: [string, string][];
  bodyBase64: string;
  size: number;
  timings: Timings;
}
