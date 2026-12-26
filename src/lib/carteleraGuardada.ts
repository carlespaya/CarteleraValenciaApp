// src/lib/carteleraGuardada.ts
// Última cartelera descargada de cada día, guardada en el propio dispositivo:
// se ve al instante al abrir y también sin conexión.

import type { CarteleraDia } from "@/types";

const ALMACEN = "cinevalencia-cartelera";
const ESPERA_MS = 15_000;

async function abrir(): Promise<Cache | null> {
  try {
    return await caches.open(ALMACEN);
  } catch {
    return null; // navegador sin Cache API o en modo privado
  }
}

const direccion = (urlDatos: string, fecha: string) => `${urlDatos}/${fecha}.json`;

export async function leerGuardada(
  urlDatos: string,
  fecha: string,
): Promise<CarteleraDia | null> {
  try {
    const respuesta = await (await abrir())?.match(direccion(urlDatos, fecha));
    return respuesta ? await respuesta.json() : null;
  } catch {
    return null;
  }
}

/**
 * Descarga la cartelera de un día y la guarda. Devuelve null si ese día aún no
 * está publicado; lanza un error si no hay conexión.
 */
export async function descargarDia(
  urlDatos: string,
  fecha: string,
  sinCache = false,
): Promise<CarteleraDia | null> {
  const url = direccion(urlDatos, fecha);
  const respuesta = await fetch(url, {
    cache: sinCache ? "no-store" : "default",
    signal: AbortSignal.timeout?.(ESPERA_MS),
  });
  if (respuesta.status === 404) return null;
  if (!respuesta.ok) throw new Error(`Cartelera ${fecha}: ${respuesta.status}`);
  const texto = await respuesta.text();
  const datos = JSON.parse(texto) as CarteleraDia;
  try {
    await (await abrir())?.put(
      url,
      new Response(texto, { headers: { "content-type": "application/json" } }),
    );
  } catch {
    // Sin espacio: se ve igualmente, solo que no quedará para otra vez
  }
  return datos;
}

/** Borra los días que ya no están en `fechas` */
export async function limpiarGuardadas(urlDatos: string, fechas: string[]) {
  const almacen = await abrir();
  if (!almacen) return;
  const vigentes = new Set(
    fechas.map((f) => new URL(direccion(urlDatos, f), window.location.href).href),
  );
  for (const peticion of await almacen.keys()) {
    if (!vigentes.has(peticion.url)) await almacen.delete(peticion);
  }
}
