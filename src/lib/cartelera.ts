// src/lib/cartelera.ts
// Construye la cartelera de un día juntando todas las fuentes y la enriquece
// con OMDb. La usa scripts/generar-cartelera.ts, que la guarda como JSON.

import { enriquecerPeliculas } from "@/lib/omdb";
import { scrapearTodosCines } from "@/lib/scrapers/reservaentradas";
import { scrapearYelmo } from "@/lib/scrapers/yelmo";
import { scrapearOcine } from "@/lib/scrapers/ocine";
import { scrapearCinesa } from "@/lib/scrapers/cinesa";
import { scrapearKinepolis } from "@/lib/scrapers/kinepolis";
import { fechaISO, horaActual, momentoSesion } from "@/lib/fechas";
import { mejorSinopsis } from "@/lib/presentacion";
import { normalizarTitulo } from "@/lib/titulos";
import type { CartelCine, CarteleraDia, Pelicula } from "@/types";

// Pasado este tiempo sin poder actualizar un cine, sus horarios ya no son de
// fiar y es mejor decir que no los tenemos
const MAX_ANTIGUEDAD_MS = 72 * 60 * 60_000;

/**
 * Cada cine da unos datos de la película y se deja otros. Lo que le falte a uno
 * se rellena con lo que diga otro cine de la misma película.
 */
function completarPeliculas(cines: CartelCine[]) {
  const conocido = new Map<string, Partial<Pelicula>>();
  const todas = cines.flatMap((c) => c.peliculas.map((p) => p.pelicula));
  for (const p of todas) {
    // Los datos conservados de versiones anteriores pueden traer la sinopsis de
    // OMDb (en inglés) y los carteles de Cinesa que no se pueden usar
    p.sinopsis = mejorSinopsis(p.sinopsis, null);
    if (p.poster?.includes("moviexchange.com")) p.poster = null;

    const clave = normalizarTitulo(p.titulo);
    if (!clave) continue;
    const c = conocido.get(clave) ?? {};
    conocido.set(clave, {
      poster: c.poster || p.poster,
      genero: c.genero || p.genero,
      duracion: c.duracion || p.duracion,
      clasificacion: c.clasificacion || p.clasificacion,
      trailer: c.trailer || p.trailer,
      sinopsis: mejorSinopsis(c.sinopsis, p.sinopsis),
    });
  }
  for (const p of todas) {
    const c = conocido.get(normalizarTitulo(p.titulo));
    if (!c) continue;
    p.poster ||= c.poster;
    p.genero ||= c.genero;
    p.duracion ||= c.duracion;
    p.clasificacion ||= c.clasificacion;
    p.trailer ||= c.trailer;
    p.sinopsis ||= c.sinopsis;
  }
}

function tieneSesionesFuturas(cartel: CartelCine): boolean {
  const ahora = `${fechaISO()} ${horaActual()}`;
  return cartel.peliculas.some((p) =>
    p.sesiones.some((s) => momentoSesion(s.fecha, s.hora) >= ahora),
  );
}

/**
 * Lo que se publica de un cine que ha fallado: lo último que teníamos de él
 * (con su fecha de actualización original) o, si es demasiado viejo, nada.
 */
function recuperar(
  cartel: CartelCine,
  previo: CartelCine | undefined,
): CartelCine {
  const antiguedad = previo ? Date.now() - Date.parse(previo.actualizado_en) : Infinity;
  if (previo && !previo.error && antiguedad < MAX_ANTIGUEDAD_MS) return previo;
  return {
    cine: cartel.cine,
    peliculas: [],
    actualizado_en: previo?.actualizado_en ?? cartel.actualizado_en,
    error: "Sin datos recientes",
  };
}

/**
 * `anterior` es la cartelera que se generó la vez pasada para ese día: si un
 * cine falla ahora, se conserva lo último que teníamos de él.
 */
export async function construirCartelera(
  fecha: string,
  anterior: CarteleraDia | null,
): Promise<{ data: CarteleraDia; incompleta: boolean }> {
  const inicio = Date.now();
  let incompleta = false;

  const [reservaResult, yelmoResult, ocineResult, cinesaResult, kinepolisResult] =
    await Promise.allSettled([
      scrapearTodosCines(fecha),
      scrapearYelmo(fecha),
      scrapearOcine(fecha),
      scrapearCinesa(fecha),
      scrapearKinepolis(fecha),
    ]);

  const todos: CartelCine[] = [];
  const fallo = (fuente: string, motivo: unknown) => {
    incompleta = true;
    console.error(
      `❌ ${fuente} [${fecha}] falló:`,
      motivo instanceof Error ? motivo.message : motivo,
    );
  };

  if (reservaResult.status === "fulfilled") {
    todos.push(...reservaResult.value);
  } else {
    fallo("ReservaEntradas", reservaResult.reason);
  }

  if (yelmoResult.status === "fulfilled") {
    todos.push(...yelmoResult.value);
  } else {
    fallo("Yelmo", yelmoResult.reason);
  }

  if (ocineResult.status === "fulfilled") {
    const ocine = ocineResult.value;
    todos.push({
      cine: {
        id: ocine.cine.id,
        nombre: ocine.cine.nombre,
        slug: ocine.cine.id,
        ciudad: "Valencia",
        direccion: "Calle Menorca, 19, Valencia",
        url: "https://ocinepremiumaqua.es/",
        fuente: "ocine",
        activo: true,
      },
      peliculas: ocine.peliculas,
      actualizado_en: new Date().toISOString(),
    });
  } else {
    fallo("Ocine", ocineResult.reason);
  }

  if (cinesaResult.status === "fulfilled") {
    todos.push(...cinesaResult.value);
  } else {
    fallo("Cinesa", cinesaResult.reason);
  }

  if (kinepolisResult.status === "fulfilled") {
    todos.push(kinepolisResult.value);
  } else {
    fallo("Kinépolis", kinepolisResult.reason);
  }

  // Si un cine falla puntualmente, mantenemos lo último que teníamos de él
  const cines = todos.map((cartel) => {
    const previo = anterior?.cines.find((c) => c.cine.id === cartel.cine.id);
    // Cero películas donde antes había sesiones por venir: casi siempre es la
    // web del cine que ha fallado sin avisar, no que las haya quitado todas
    const vaciado =
      cartel.peliculas.length === 0 && !!previo && tieneSesionesFuturas(previo);
    if (!cartel.error && !vaciado) return cartel;
    if (vaciado && !cartel.error) {
      console.warn(`⚠️ ${cartel.cine.nombre} [${fecha}]: 0 películas y antes había; se conserva lo anterior`);
    }
    incompleta = true;
    return recuperar(cartel, previo);
  });
  for (const previo of anterior?.cines ?? []) {
    if (!cines.some((c) => c.cine.id === previo.cine.id)) {
      cines.push(recuperar(previo, previo));
    }
  }

  completarPeliculas(cines);

  // Enriquecimiento con OMDb: solo los pósters que falten (sus sinopsis están en
  // inglés y a veces son de otra película con un título parecido). Las
  // puntuaciones (IMDb, Rotten…) no se publican para no sesgar al usuario.
  const titulosUnicos = Array.from(
    new Set(cines.flatMap((c) => c.peliculas.map((p) => p.pelicula.titulo))),
  );
  const datosOmdb = await enriquecerPeliculas(titulosUnicos);

  const cinesEnriquecidos: CartelCine[] = cines.map((cartel) => ({
    ...cartel,
    peliculas: cartel.peliculas.map((entry) => {
      const omdb = datosOmdb.get(entry.pelicula.titulo);
      const { imdb, rottenTomatoes, metacritic, ...pelicula } = entry.pelicula;
      return {
        ...entry,
        pelicula: {
          ...pelicula,
          poster: pelicula.poster || omdb?.poster || null,
        },
      };
    }),
  }));

  const segundos = ((Date.now() - inicio) / 1000).toFixed(1);
  console.log(
    `🎬 Cartelera ${fecha}: ${cinesEnriquecidos.length} cines, ${titulosUnicos.length} películas (${segundos} s)${incompleta ? " — incompleta" : ""}`,
  );

  return {
    data: {
      fecha,
      cines: cinesEnriquecidos,
      actualizado_en: new Date().toISOString(),
    },
    incompleta,
  };
}
