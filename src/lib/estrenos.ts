// src/lib/estrenos.ts
// Próximos estrenos: junta los que anuncian Yelmo, Cinesa y Ocine. Solo lo usa
// scripts/generar-cartelera.ts, que escribe dos archivos en public/datos:
//   estrenos-fuentes.json → lo último que dijo cada cadena (si una falla, se
//                           conserva lo anterior: GitHub no puede leer Cinesa)
//   estrenos.json         → la lista ya unida, que es la que lee la app

import { fechaISO } from "@/lib/fechas";
import { mejorSinopsis } from "@/lib/presentacion";
import { decodificarEntidadesHtml, normalizarTitulo } from "@/lib/titulos";
import type { Estreno, EstrenoFuente } from "@/types";

export type FuentesEstrenos = Record<
  string,
  { actualizado_en: string; peliculas: EstrenoFuente[] }
>;

// Lo que una cadena anunció hace más de esto ya no es de fiar
const MAX_ANTIGUEDAD_MS = 14 * 24 * 60 * 60_000;

// Óperas, teatro (llevan la temporada en el título), conciertos y pases
// sorpresa: no son estrenos de cine
const EVENTOS =
  /^(?:óperas?|operas?|rbo|royal)\b|\bballet\b|national theatre|teatro real|met opera|a ciegas|secret flashback|world tour|live viewing|concierto|\b\d\d-\d\d\b/i; // "Tosca - MET 26-27"

/** Descarga cada cadena por separado y conserva lo anterior de la que falle */
export async function actualizarFuentes(
  fuentes: Record<string, () => Promise<EstrenoFuente[]>>,
  anterior: FuentesEstrenos,
): Promise<FuentesEstrenos> {
  const resultado = { ...anterior };
  await Promise.all(
    Object.entries(fuentes).map(async ([nombre, descargar]) => {
      try {
        const peliculas = await descargar();
        // Ninguno anunciado: casi seguro que la web ha fallado sin avisar
        if (peliculas.length === 0) throw new Error("lista vacía");
        resultado[nombre] = { actualizado_en: new Date().toISOString(), peliculas };
        console.log(`✅ Estrenos ${nombre}: ${peliculas.length}`);
      } catch (error) {
        console.warn(`⚠️ Estrenos ${nombre}: se conservan los anteriores (${error})`);
      }
    }),
  );
  return resultado;
}

/** De dos copias de las fuentes, lo más reciente de cada cadena */
export function combinarFuentes(a: FuentesEstrenos, b: FuentesEstrenos): FuentesEstrenos {
  const resultado = { ...a };
  for (const [nombre, datos] of Object.entries(b)) {
    if (!resultado[nombre] || resultado[nombre].actualizado_en < datos.actualizado_en) {
      resultado[nombre] = datos;
    }
  }
  return resultado;
}

/** ¿Se diferencian en una sola letra? ("yossoyrocky" = "yosoyrocky") */
function errataDe(a: string, b: string): boolean {
  const [corta, larga] = a.length <= b.length ? [a, b] : [b, a];
  if (corta.length < 8 || larga.length - corta.length > 1) return false;
  let i = 0;
  while (i < corta.length && corta[i] === larga[i]) i++;
  const salto = larga.length === corta.length ? 1 : 0;
  // Un número distinto es otra película: "Superman 2" y "Superman 3"
  if (/\d/.test((corta[i] ?? "") + (larga[i] ?? ""))) return false;
  return corta.slice(i + salto) === larga.slice(i + 1);
}

const mayusculas = (t: string) => t.replace(/[^\p{Lu}]/gu, "").length;

export function unirEstrenos(fuentes: FuentesEstrenos, hoy = fechaISO()): Estreno[] {
  const mapa = new Map<string, Estreno & { fechas: string[] }>();
  for (const { actualizado_en, peliculas } of Object.values(fuentes)) {
    if (Date.now() - Date.parse(actualizado_en) > MAX_ANTIGUEDAD_MS) continue;
    for (const p of peliculas) {
      const titulo = decodificarEntidadesHtml(p.titulo).replace(/\s+/g, " ").trim();
      const clave = normalizarTitulo(titulo);
      if (!clave || EVENTOS.test(titulo)) continue;
      const igual =
        mapa.get(clave) ??
        Array.from(mapa.values()).find((e) => errataDe(e.clave, clave));
      if (!igual) {
        mapa.set(clave, {
          ...p,
          titulo,
          clave,
          sinopsis: mejorSinopsis(p.sinopsis, null),
          fechas: [p.fecha],
        });
        continue;
      }
      igual.fechas.push(p.fecha);
      if (mayusculas(titulo) < mayusculas(igual.titulo) && igual.clave === clave) {
        igual.titulo = titulo;
      }
      igual.poster ||= p.poster;
      igual.genero ||= p.genero;
      igual.duracion ||= p.duracion;
      igual.clasificacion ||= p.clasificacion;
      igual.trailer ||= p.trailer;
      igual.sinopsis = mejorSinopsis(igual.sinopsis, p.sinopsis);
    }
  }

  return Array.from(mapa.values())
    .map(({ fechas, ...estreno }) => {
      // Si no coinciden, la que más cadenas digan; en caso de empate, la primera
      const veces = (f: string) => fechas.filter((x) => x === f).length;
      const fecha = [...fechas].sort(
        (a, b) => veces(b) - veces(a) || a.localeCompare(b),
      )[0];
      return { ...estreno, fecha };
    })
    .filter((e) => e.fecha > hoy)
    // En la misma fecha, primero las que tienen cartel
    .sort(
      (a, b) =>
        a.fecha.localeCompare(b.fecha) ||
        Number(!!b.poster) - Number(!!a.poster) ||
        a.titulo.localeCompare(b.titulo, "es"),
    );
}
