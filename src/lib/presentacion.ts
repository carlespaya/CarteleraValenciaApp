// src/lib/presentacion.ts
// Cómo se enseñan los datos de los cines: títulos sin gritar, formatos sin
// códigos internos y sinopsis solo si están en español.

import { momentoSesion } from "@/lib/fechas";
import type { Sesion } from "@/types";

// Palabras que van en minúscula dentro de un título (español y valenciano)
const MENORES = new Set(
  "a al amb con de del dels e el els en i in la las les lo los o of para per por sin the to u un una y".split(" "),
);
const ROMANO = /^(?:II|III|IV|VI{0,3}|IX|XI{0,3}|XIV|XV)$/;

/**
 * "LOS JUEGOS DEL HAMBRE: AMANECER EN LA COSECHA" → "Los Juegos del Hambre:
 * Amanecer en la Cosecha". Si no viene todo en mayúsculas, no se toca.
 */
export function tituloLegible(titulo: string): string {
  if (titulo !== titulo.toUpperCase() || !/\p{L}/u.test(titulo)) return titulo;
  return titulo.replace(/[\p{L}\p{N}]+/gu, (palabra, posicion: number) => {
    if (ROMANO.test(palabra) || /\p{N}/u.test(palabra)) return palabra;
    // Siglas: BTS, DJ, TV…
    if (palabra.length > 1 && !/[AEIOUYÁÉÍÓÚÀÈÒÏÜ]/.test(palabra)) return palabra;
    const minuscula = palabra.toLowerCase();
    const inicio = /^$|[:.\-–—(¡¿"«]\s*$/.test(titulo.slice(0, posicion));
    if (!inicio && MENORES.has(minuscula)) return minuscula;
    return palabra[0] + minuscula.slice(1);
  });
}

/** Lo que distingue a una sesión: "VOSE", "3D"… (vacío si es la normal, en castellano) */
export function etiquetaFormato(formato?: string): string {
  return (formato ?? "")
    .split(/\s+/)
    .filter((parte) => !/^(?:VE|2D|\d{5,})$/i.test(parte))
    .join(" ");
}

const ESPANOL = /\b(?:el|los|las|una|del|que|con|para|su|sus|por|se|y)\b/gi;
const INGLES = /\b(?:the|and|of|with|to|his|her|their|who|when|from|is|an)\b/gi;

function enEspanol(texto: string): boolean {
  return (texto.match(ESPANOL)?.length ?? 0) > (texto.match(INGLES)?.length ?? 0);
}

/** De dos sinopsis, la más completa que esté en español */
export function mejorSinopsis(
  a: string | null | undefined,
  b: string | null | undefined,
): string | null {
  const validas = [a, b].filter((s): s is string => !!s && enEspanol(s));
  return validas.sort((x, y) => y.length - x.length)[0] ?? null;
}

/** Hora de la primera sesión que queda ("18:35"), teniendo en cuenta la madrugada */
export function primeraHora(cines: { sesiones: Sesion[] }[]): string | null {
  let primera: Sesion | null = null;
  for (const { sesiones } of cines) {
    for (const s of sesiones) {
      if (!primera || momentoSesion(s.fecha, s.hora) < momentoSesion(primera.fecha, primera.hora)) {
        primera = s;
      }
    }
  }
  return primera?.hora ?? null;
}

/** Imagen del tráiler, para las películas que aún no tienen cartel */
export function miniaturaTrailer(trailer?: string): string | null {
  const id = trailer?.match(/(?:v=|youtu\.be\/|embed\/)([\w-]{11})/)?.[1];
  return id ? `https://i.ytimg.com/vi/${id}/mqdefault.jpg` : null;
}
