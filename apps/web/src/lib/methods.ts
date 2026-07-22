import type { HttpMethod } from "@zinsono/shared";

/* Cores por método, estilo Insomnia clássico */
export const METHOD_COLORS: Record<HttpMethod, string> = {
  GET: "#9b6fd9",
  POST: "#6bbd6e",
  PUT: "#d9a343",
  PATCH: "#c9c15b",
  DELETE: "#e06c60",
  HEAD: "#8b90a0",
  OPTIONS: "#5b9dd9",
};

export const METHOD_ABBR: Record<HttpMethod, string> = {
  GET: "GET",
  POST: "POST",
  PUT: "PUT",
  PATCH: "PTCH",
  DELETE: "DEL",
  HEAD: "HEAD",
  OPTIONS: "OPT",
};
