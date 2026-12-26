"use client";

// Próximos estrenos, por fecha. Con el marcador se añaden a "Quiero ver" y la
// app avisa cuando haya sesiones.

import { useEffect, useMemo, useState } from "react";
import { Bookmark, Film } from "lucide-react";
import type { Estreno } from "@/types";
import { generosDe } from "@/lib/generos";
import { miniaturaTrailer, tituloLegible } from "@/lib/presentacion";
import Poster from "../Poster";
import { resumenPelicula, type GrupoPelicula, type Tema } from "./comun";

/** null mientras se cargan; [] si no hay o no se han podido descargar */
export function useEstrenos(urlDatos: string, activo: boolean): Estreno[] | null {
  const [estrenos, setEstrenos] = useState<Estreno[] | null>(null);
  useEffect(() => {
    if (!activo) return;
    let vigente = true;
    leerEstrenos(urlDatos).then((lista) => vigente && setEstrenos(lista));
    return () => {
      vigente = false;
    };
  }, [urlDatos, activo]);
  return estrenos;
}

const GUARDADOS = "cinevalencia-estrenos";

async function leerEstrenos(urlDatos: string): Promise<Estreno[]> {
  try {
    const respuesta = await fetch(`${urlDatos}/estrenos.json`);
    if (!respuesta.ok) throw new Error(String(respuesta.status));
    const lista = (await respuesta.json()) as Estreno[];
    localStorage.setItem(GUARDADOS, JSON.stringify(lista));
    return lista;
  } catch {
    // Sin conexión: los últimos que se descargaron
    try {
      return JSON.parse(localStorage.getItem(GUARDADOS) ?? "[]");
    } catch {
      return [];
    }
  }
}

export function grupoDeEstreno(e: Estreno): GrupoPelicula {
  return {
    pelicula: {
      ...e,
      titulo: tituloLegible(e.titulo),
      poster: e.poster ?? miniaturaTrailer(e.trailer),
    },
    cines: [],
    generos: new Set(generosDe(e.genero)),
  };
}

/** "Viernes 8 de enero" */
export function fechaEstreno(fecha: string): string {
  const [a, m, d] = fecha.split("-").map(Number);
  const texto = new Date(a, m - 1, d).toLocaleDateString("es-ES", {
    weekday: "long",
    day: "numeric",
    month: "long",
  });
  return texto.charAt(0).toUpperCase() + texto.slice(1).replace(",", "");
}

export default function Estrenos({
  estrenos,
  hoy,
  deseadas,
  onAlternarLista,
  onAbrir,
  tema,
}: {
  estrenos: Estreno[] | null;
  hoy: string;
  deseadas: Set<string>;
  onAlternarLista: (grupo: GrupoPelicula) => void;
  onAbrir: (estreno: Estreno) => void;
  tema: Tema;
}) {
  const oscuro = tema === "oscuro";
  const porFecha = useMemo(() => {
    const mapa = new Map<string, Estreno[]>();
    for (const e of estrenos ?? []) {
      if (e.fecha > hoy) mapa.set(e.fecha, [...(mapa.get(e.fecha) ?? []), e]);
    }
    return Array.from(mapa);
  }, [estrenos, hoy]);
  const secundario = oscuro ? "text-zinc-400" : "text-zinc-600";

  if (estrenos === null) {
    return <p className="py-16 text-center text-sm text-zinc-500">Cargando estrenos…</p>;
  }
  if (porFecha.length === 0) {
    return (
      <p className={`py-16 text-center text-sm ${secundario}`}>
        No se han podido cargar los próximos estrenos
      </p>
    );
  }
  return (
    <div>
      <p className={`mb-2 text-[13px] ${secundario}`}>
        Fechas anunciadas por los cines; pueden cambiar. Marca una película y te avisaremos
        cuando haya sesiones.
      </p>
      {porFecha.map(([fecha, lista]) => (
        <section key={fecha} className="pt-3">
          <h2 className={`text-base font-black ${oscuro ? "text-white" : "text-zinc-900"}`}>
            {fechaEstreno(fecha)}
          </h2>
          <div className={`divide-y ${oscuro ? "divide-white/10" : "divide-zinc-200"}`}>
            {lista.map((e) => {
              const grupo = grupoDeEstreno(e);
              const enLista = deseadas.has(e.clave);
              const resumen = resumenPelicula(grupo, 2);
              return (
                <div key={e.clave} className="flex items-center gap-1 py-3">
                  <button onClick={() => onAbrir(e)} className="flex min-w-0 flex-1 items-center gap-4 text-left">
                    <span
                      className={`h-24 w-16 flex-shrink-0 overflow-hidden rounded-xl ${
                        oscuro ? "bg-zinc-900" : "bg-zinc-200"
                      }`}
                    >
                      <Poster
                        src={grupo.pelicula.poster}
                        alt=""
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover"
                        alternativa={
                          <span className="flex h-full items-center justify-center text-zinc-500">
                            <Film size={22} />
                          </span>
                        }
                      />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className={`block text-[15px] font-bold leading-snug ${oscuro ? "text-white" : "text-zinc-900"}`}>
                        {grupo.pelicula.titulo}
                      </span>
                      {resumen && <span className={`mt-0.5 block text-[13px] ${secundario}`}>{resumen}</span>}
                    </span>
                  </button>
                  <button
                    aria-label={enLista ? `Quitar ${grupo.pelicula.titulo} de tu lista` : `Quiero ver ${grupo.pelicula.titulo}`}
                    aria-pressed={enLista}
                    onClick={() => onAlternarLista(grupo)}
                    className="-mr-2 flex h-12 w-12 flex-shrink-0 items-center justify-center"
                  >
                    <Bookmark
                      size={21}
                      className={enLista ? "fill-amber-500 text-amber-500" : "text-zinc-500"}
                    />
                  </button>
                </div>
              );
            })}
          </div>
        </section>
      ))}
    </div>
  );
}
