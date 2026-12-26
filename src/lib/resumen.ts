// src/lib/resumen.ts
// Lectura y escritura de los JSON de public/datos, compartida por los scripts
// que los generan (generar-cartelera), los juntan (combinar-datos) y los
// vigilan (salud). No se usa en la web.

import fs from "node:fs";
import path from "node:path";
import { unirEstrenos, type FuentesEstrenos } from "@/lib/estrenos";
import { normalizarTitulo } from "@/lib/titulos";
import type { CartelCine, CarteleraDia } from "@/types";

export function leerJson<T>(archivo: string): T | null {
  try {
    return JSON.parse(fs.readFileSync(archivo, "utf8")) as T;
  } catch {
    return null;
  }
}

export function escribirJson(archivo: string, datos: unknown) {
  fs.mkdirSync(path.dirname(archivo), { recursive: true });
  fs.writeFileSync(archivo, JSON.stringify(datos));
}

export function leerDia(dir: string, fecha: string): CarteleraDia | null {
  return leerJson<CarteleraDia>(path.join(dir, `${fecha}.json`));
}

/**
 * Junta dos versiones del mismo día quedándose, cine a cine, con la mejor: la
 * que no falló y, si las dos sirven, la más reciente.
 */
export function combinarDias(a: CarteleraDia, b: CarteleraDia): CarteleraDia {
  const mejor = (x: CartelCine, y: CartelCine) => {
    if (!!x.error !== !!y.error) return x.error ? y : x;
    return Date.parse(y.actualizado_en) > Date.parse(x.actualizado_en) ? y : x;
  };
  const cines = a.cines.map((cartel) => {
    const otro = b.cines.find((c) => c.cine.id === cartel.cine.id);
    return otro ? mejor(cartel, otro) : cartel;
  });
  for (const cartel of b.cines) {
    if (!cines.some((c) => c.cine.id === cartel.cine.id)) cines.push(cartel);
  }
  return { ...a, cines };
}

/** Guarda lo que anuncia cada cadena y la lista de estrenos ya unida */
export function escribirEstrenos(dir: string, fuentes: FuentesEstrenos) {
  escribirJson(path.join(dir, "estrenos-fuentes.json"), fuentes);
  escribirJson(path.join(dir, "estrenos.json"), unirEstrenos(fuentes));
}

export function leerFuentesEstrenos(dir: string): FuentesEstrenos {
  return leerJson<FuentesEstrenos>(path.join(dir, "estrenos-fuentes.json")) ?? {};
}

/**
 * Escribe indice.json y peliculas.json a partir de los días ya generados.
 * peliculas.json es un resumen ligero para los avisos de "Quiero verla": qué
 * películas hay en los próximos días y en qué cines (el aviso en segundo plano
 * de la app solo descarga ese archivo).
 */
export function escribirResumen(dir: string, fechas: string[]) {
  escribirJson(path.join(dir, "indice.json"), {
    fechas,
    actualizado_en: new Date().toISOString(),
  });

  const peliculas = new Map<
    string,
    { clave: string; titulo: string; fechas: Set<string>; cines: Set<string> }
  >();
  for (const fecha of fechas) {
    for (const cartel of leerDia(dir, fecha)?.cines ?? []) {
      for (const { pelicula, sesiones } of cartel.peliculas) {
        if (sesiones.length === 0) continue;
        const clave = normalizarTitulo(pelicula.titulo);
        if (!clave) continue;
        if (!peliculas.has(clave)) {
          peliculas.set(clave, { clave, titulo: pelicula.titulo, fechas: new Set(), cines: new Set() });
        }
        peliculas.get(clave)!.fechas.add(fecha);
        peliculas.get(clave)!.cines.add(cartel.cine.nombre);
      }
    }
  }
  escribirJson(
    path.join(dir, "peliculas.json"),
    Array.from(peliculas.values()).map((p) => ({
      clave: p.clave,
      titulo: p.titulo,
      fechas: Array.from(p.fechas).sort(),
      cines: Array.from(p.cines).sort(),
    })),
  );
}
