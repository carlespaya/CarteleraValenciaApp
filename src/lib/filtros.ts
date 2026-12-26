// src/lib/filtros.ts
// Filtros de sesiones de la app: idioma, franja horaria y "solo mis cines".

import type { Sesion } from "@/types";

export type Idioma = "original" | "castellano";
export type Franja = "manana" | "tarde" | "noche";

export interface Filtros {
  idioma: Idioma | null;
  franja: Franja | null;
  misCines: boolean;
}

export const SIN_FILTROS: Filtros = { idioma: null, franja: null, misCines: false };

export const IDIOMAS: Record<Idioma, string> = {
  original: "Versión original",
  castellano: "En castellano",
};

export const FRANJAS: Record<Franja, { nombre: string; horas: string }> = {
  manana: { nombre: "Mañana", horas: "antes de las 15:00" },
  tarde: { nombre: "Tarde", horas: "de 15:00 a 20:00" },
  noche: { nombre: "Noche", horas: "desde las 20:00" },
};

function franjaDe(hora: string): Franja {
  if (hora >= "20:00" || hora < "04:00") return "noche"; // la madrugada también
  return hora < "15:00" ? "manana" : "tarde";
}

/** VOSE, VO, VOSI… (los cines solo marcan el idioma cuando no es castellano) */
function idiomaDe(formato = ""): Idioma | null {
  if (/\bVO/i.test(formato)) return "original";
  if (/\bCAT|\bCA\b|valenci/i.test(formato)) return null; // en catalán o valenciano
  return "castellano";
}

export function pasaFiltros(sesion: Sesion, filtros: Filtros): boolean {
  return (
    (!filtros.idioma || idiomaDe(sesion.formato) === filtros.idioma) &&
    (!filtros.franja || franjaDe(sesion.hora) === filtros.franja)
  );
}
