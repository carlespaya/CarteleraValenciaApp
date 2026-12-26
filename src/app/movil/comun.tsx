"use client";

// Piezas pequeñas que comparten las pantallas de la app Android.

import { useContext, useEffect, useRef } from "react";
import type { CartelCine, Sesion } from "@/types";
import type { Genero } from "@/lib/generos";
import { etiquetaFormato } from "@/lib/presentacion";
import { AccionSesionContext, type FichaSesion } from "../HojaSesion";

export type Tema = "oscuro" | "claro";

export interface PeliculaApp {
  titulo: string;
  genero?: string;
  duracion?: number;
  clasificacion?: string;
  poster?: string | null;
  sinopsis?: string | null;
  trailer?: string;
}

/** Una película con todos los cines donde se ve ese día */
export interface GrupoPelicula {
  pelicula: PeliculaApp;
  cines: { cine: CartelCine["cine"]; sesiones: Sesion[] }[];
  generos: Set<Genero>;
}

/** "150 min · Comedia, Drama" */
export function resumenPelicula(
  { pelicula, generos }: Pick<GrupoPelicula, "pelicula" | "generos">,
  maximoGeneros = 1,
): string {
  const genero =
    Array.from(generos).slice(0, maximoGeneros).join(", ") || pelicula.genero;
  return [pelicula.duracion && `${pelicula.duracion} min`, genero]
    .filter(Boolean)
    .join(" · ");
}

export function BotonSesion({
  sesion,
  cine,
  pelicula,
  tema,
}: FichaSesion & { tema: Tema }) {
  const abrirFicha = useContext(AccionSesionContext);
  const oscuro = tema === "oscuro";
  const formato = etiquetaFormato(sesion.formato);
  return (
    <button
      disabled={!sesion.disponible}
      onClick={() => abrirFicha?.({ sesion, cine, pelicula })}
      className={`flex min-h-[42px] items-center gap-1.5 rounded-xl border px-3 text-[15px] font-bold transition-colors disabled:opacity-40 ${
        oscuro
          ? "border-white/10 bg-white/5 text-white active:bg-amber-500/20"
          : "border-zinc-200 bg-white text-zinc-900 active:bg-amber-100"
      }`}
    >
      {sesion.hora}
      {formato && (
        <span className={`text-xs font-semibold ${oscuro ? "text-amber-300" : "text-amber-700"}`}>
          {formato}
        </span>
      )}
    </button>
  );
}

const DIAS = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

export function BarraFechas({
  fechas,
  activa,
  onElegir,
  tema,
}: {
  fechas: string[];
  activa: string;
  onElegir: (fecha: string) => void;
  tema: Tema;
}) {
  const oscuro = tema === "oscuro";
  const lista = useRef<HTMLDivElement>(null);

  // El día elegido siempre a la vista (al abrir una ficha con el viernes puesto)
  useEffect(() => {
    const caja = lista.current;
    const boton = caja?.querySelector<HTMLElement>("[aria-pressed=true]");
    if (caja && boton) {
      caja.scrollLeft = boton.offsetLeft - (caja.clientWidth - boton.offsetWidth) / 2;
    }
  }, [activa]);

  return (
    <div ref={lista} className="relative overflow-x-auto scrollbar-none">
      <div className="flex min-w-max gap-2 px-4">
        {fechas.map((fecha, i) => {
          const [anyo, mes, dia] = fecha.split("-").map(Number);
          const elegida = fecha === activa;
          // El mes solo hace falta cuando cambia
          const cambiaMes = i > 0 && Number(fechas[i - 1].slice(5, 7)) !== mes;
          return (
            <button
              key={fecha}
              aria-pressed={elegida}
              onClick={() => onElegir(fecha)}
              className={`flex min-h-[40px] items-center gap-1.5 rounded-xl border px-3 text-sm transition-colors ${
                elegida
                  ? oscuro
                    ? "border-amber-400/50 bg-amber-500/20 text-amber-300"
                    : "border-amber-400 bg-amber-100 text-amber-800"
                  : oscuro
                    ? "border-white/10 bg-white/5 text-zinc-300"
                    : "border-zinc-200 bg-white text-zinc-600"
              }`}
            >
              <span className="font-medium">
                {i === 0 ? "Hoy" : DIAS[new Date(anyo, mes - 1, dia).getDay()]}
              </span>
              <span className="font-black">{dia}</span>
              {cambiaMes && <span className="font-medium">{MESES[mes - 1]}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
