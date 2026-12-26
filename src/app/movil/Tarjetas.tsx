"use client";

// Listados de la app: cuadrícula de carteles, película dentro de un cine y las
// siluetas que se ven mientras carga.

import { Bookmark, Film } from "lucide-react";
import type { CartelCine, Sesion } from "@/types";
import { generosDe } from "@/lib/generos";
import { primeraHora } from "@/lib/presentacion";
import { normalizarTitulo } from "@/lib/titulos";
import Poster from "../Poster";
import {
  BotonSesion,
  resumenPelicula,
  type GrupoPelicula,
  type PeliculaApp,
  type Tema,
} from "./comun";

export function RejillaPeliculas({
  grupos,
  deseadas,
  esHoy,
  tema,
  onAbrir,
}: {
  grupos: GrupoPelicula[];
  deseadas: Set<string>;
  esHoy: boolean;
  tema: Tema;
  onAbrir: (grupo: GrupoPelicula) => void;
}) {
  const oscuro = tema === "oscuro";
  return (
    <div className="grid grid-cols-2 gap-x-3.5 gap-y-6 sm:grid-cols-3 md:grid-cols-4">
      {grupos.map((grupo) => {
        const { pelicula, cines } = grupo;
        const hora = primeraHora(cines);
        return (
          <button
            key={pelicula.titulo}
            onClick={() => onAbrir(grupo)}
            className="flex flex-col text-left transition-transform active:scale-[0.98]"
          >
            <div
              className={`relative aspect-[2/3] w-full overflow-hidden rounded-2xl ${
                oscuro ? "bg-zinc-900" : "bg-zinc-200"
              }`}
            >
              <Poster
                src={pelicula.poster}
                alt=""
                loading="lazy"
                decoding="async"
                className="h-full w-full object-cover"
                alternativa={
                  <div className="flex h-full items-center justify-center text-zinc-500">
                    <Film size={36} />
                  </div>
                }
              />
              {deseadas.has(normalizarTitulo(pelicula.titulo)) && (
                <span className="absolute right-2 top-2 rounded-full bg-amber-500 p-1.5">
                  <Bookmark size={13} className="fill-black text-black" />
                </span>
              )}
              {hora && (
                <span className="absolute bottom-2 left-2 rounded-lg bg-black/80 px-2 py-1 text-xs font-semibold text-white">
                  {esHoy ? "Próxima" : "Desde"} {hora}
                </span>
              )}
            </div>
            <h3
              className={`mt-2.5 line-clamp-2 text-[15px] font-bold leading-snug ${
                oscuro ? "text-white" : "text-zinc-900"
              }`}
            >
              {pelicula.titulo}
            </h3>
            <p className={`mt-0.5 w-full truncate text-[13px] ${oscuro ? "text-zinc-400" : "text-zinc-600"}`}>
              {resumenPelicula(grupo)}
            </p>
            <p className={`text-[13px] font-semibold ${oscuro ? "text-amber-400" : "text-amber-700"}`}>
              {cines.length} {cines.length === 1 ? "cine" : "cines"}
            </p>
          </button>
        );
      })}
    </div>
  );
}

/** Una película dentro de la cartelera de un cine */
export function FilaPelicula({
  pelicula,
  titulo,
  sesiones,
  cine,
  tema,
  onAbrir,
}: {
  pelicula: PeliculaApp;
  titulo: string;
  sesiones: Sesion[];
  cine: CartelCine["cine"];
  tema: Tema;
  onAbrir: () => void;
}) {
  const oscuro = tema === "oscuro";
  const resumen = resumenPelicula({ pelicula, generos: new Set(generosDe(pelicula.genero)) }, 2);
  return (
    <div className="flex gap-4 py-4">
      <button
        onClick={onAbrir}
        aria-label={`Ver ${titulo}`}
        className={`h-[120px] w-20 flex-shrink-0 overflow-hidden rounded-xl ${
          oscuro ? "bg-zinc-900" : "bg-zinc-200"
        }`}
      >
        <Poster
          src={pelicula.poster}
          alt=""
          loading="lazy"
          decoding="async"
          className="h-full w-full object-cover"
          alternativa={
            <span className="flex h-full items-center justify-center text-zinc-500">
              <Film size={24} />
            </span>
          }
        />
      </button>
      <div className="min-w-0 flex-1">
        <button onClick={onAbrir} className="block w-full text-left">
          <h3 className={`text-base font-bold leading-snug ${oscuro ? "text-white" : "text-zinc-900"}`}>
            {titulo}
          </h3>
          {resumen && (
            <p className={`mt-0.5 text-[13px] ${oscuro ? "text-zinc-400" : "text-zinc-600"}`}>{resumen}</p>
          )}
        </button>
        <div className="mt-3 flex flex-wrap gap-2">
          {sesiones.map((s) => (
            <BotonSesion key={s.id} sesion={s} cine={cine} pelicula={{ ...pelicula, titulo }} tema={tema} />
          ))}
        </div>
      </div>
    </div>
  );
}

export function SiluetasPeliculas({ tema }: { tema: Tema }) {
  const color = tema === "oscuro" ? "bg-zinc-900" : "bg-zinc-200";
  return (
    <div role="status" aria-label="Cargando cartelera" className="grid animate-pulse grid-cols-2 gap-x-3.5 gap-y-6 sm:grid-cols-3 md:grid-cols-4">
      {Array.from({ length: 6 }, (_, i) => (
        <div key={i}>
          <div className={`aspect-[2/3] rounded-2xl ${color}`} />
          <div className={`mt-3 h-4 w-4/5 rounded ${color}`} />
          <div className={`mt-2 h-3 w-1/2 rounded ${color}`} />
        </div>
      ))}
    </div>
  );
}
