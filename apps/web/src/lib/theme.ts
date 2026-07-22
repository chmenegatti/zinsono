import { useCallback, useSyncExternalStore } from "react";

export interface ThemeDef {
  id: string;
  name: string;
  dark: boolean;
  swatch: { bg: string; surface: string; accent: string; fg: string };
}

export const THEMES: ThemeDef[] = [
  {
    id: "dark",
    name: "Zinsono Dark",
    dark: true,
    swatch: { bg: "#21242c", surface: "#1a1c23", accent: "#7c5fd3", fg: "#d5d8df" },
  },
  {
    id: "light",
    name: "Zinsono Light",
    dark: false,
    swatch: { bg: "#ffffff", surface: "#f5f5f8", accent: "#6a4fc0", fg: "#33333d" },
  },
  {
    id: "material",
    name: "Material",
    dark: true,
    swatch: { bg: "#263238", surface: "#1e272c", accent: "#26a69a", fg: "#cfd8dc" },
  },
  {
    id: "one-dark",
    name: "One Dark",
    dark: true,
    swatch: { bg: "#282c34", surface: "#21252b", accent: "#61afef", fg: "#abb2bf" },
  },
  {
    id: "dracula",
    name: "Dracula",
    dark: true,
    swatch: { bg: "#282a36", surface: "#21222c", accent: "#bd93f9", fg: "#f8f8f2" },
  },
  {
    id: "solarized-dark",
    name: "Solarized Dark",
    dark: true,
    swatch: { bg: "#002b36", surface: "#00252e", accent: "#268bd2", fg: "#93a1a1" },
  },
  {
    id: "solarized-light",
    name: "Solarized Light",
    dark: false,
    swatch: { bg: "#fdf6e3", surface: "#f4edda", accent: "#268bd2", fg: "#586e75" },
  },
  {
    id: "high-contrast",
    name: "High Contrast",
    dark: true,
    swatch: { bg: "#000000", surface: "#0a0a0a", accent: "#ffcc00", fg: "#ffffff" },
  },
];

const STORAGE_KEY = "zinsono.theme";
const DEFAULT = "dark";
const listeners = new Set<() => void>();

function current(): string {
  const t = document.documentElement.dataset.theme;
  return t && THEMES.some((x) => x.id === t) ? t : DEFAULT;
}

export function setTheme(id: string) {
  document.documentElement.dataset.theme = id;
  localStorage.setItem(STORAGE_KEY, id);
  listeners.forEach((l) => l());
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useTheme() {
  const theme = useSyncExternalStore(subscribe, current);
  const isDark = THEMES.find((t) => t.id === theme)?.dark ?? true;
  const cycle = useCallback(() => {
    const ids = THEMES.map((t) => t.id);
    const idx = ids.indexOf(current());
    setTheme(ids[(idx + 1) % ids.length]);
  }, []);
  return { theme, isDark, setTheme, cycle };
}
