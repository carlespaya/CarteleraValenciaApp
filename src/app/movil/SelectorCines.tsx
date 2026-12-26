"use client";

// Elegir cine y marcar los favoritos, que salen siempre los primeros.

import { useState } from "react";
import { ChevronDown, Heart, Navigation } from "lucide-react";
import type { CartelCine } from "@/types";
import Hoja from "./Hoja";
import type { Tema } from "./comun";

type Cine = CartelCine["cine"];

export function BotonFavorito({
  cine,
  favorito,
  onAlternar,
  tema,
}: {
  cine: Cine;
  favorito: boolean;
  onAlternar: (id: string) => void;
  tema: Tema;
}) {
  return (
    <button
      aria-label={favorito ? `Quitar ${cine.nombre} de favoritos` : `Marcar ${cine.nombre} como favorito`}
      aria-pressed={favorito}
      onClick={() => onAlternar(cine.id)}
      className="flex h-11 w-11 flex-shrink-0 items-center justify-center"
    >
      <Heart
        size={19}
        className={
          favorito
            ? "fill-amber-500 text-amber-500"
            : tema === "oscuro"
              ? "text-zinc-500"
              : "text-zinc-400"
        }
      />
    </button>
  );
}

export default function SelectorCines({
  cines,
  elegido,
  favoritos,
  distancia,
  onElegir,
  onAlternarFavorito,
  tema,
}: {
  /** Ya ordenados: favoritos primero y luego por cercanía */
  cines: { cine: Cine; peliculas: number }[];
  elegido: Cine;
  favoritos: Set<string>;
  distancia: (cineId: string) => string | null;
  onElegir: (id: string) => void;
  onAlternarFavorito: (id: string) => void;
  tema: Tema;
}) {
  const [abierto, setAbierto] = useState(false);
  const oscuro = tema === "oscuro";
  const lejos = distancia(elegido.id);
  const secundario = oscuro ? "text-zinc-400" : "text-zinc-600";

  return (
    <>
      <div
        className={`flex items-center rounded-2xl border ${
          oscuro ? "border-white/10 bg-white/5" : "border-zinc-200 bg-white"
        }`}
      >
        <button
          onClick={() => setAbierto(true)}
          aria-haspopup="dialog"
          className="flex min-w-0 flex-1 items-center gap-2 py-3 pl-4 text-left"
        >
          <span className="min-w-0 flex-1">
            <span className={`block text-base font-bold ${oscuro ? "text-white" : "text-zinc-900"}`}>
              {elegido.nombre}
            </span>
            <span className={`block truncate text-[13px] ${secundario}`}>
              {[lejos && `A ${lejos}`, elegido.direccion].filter(Boolean).join(" · ")}
            </span>
          </span>
          <ChevronDown size={20} className="flex-shrink-0 text-zinc-500" />
        </button>
        <BotonFavorito
          cine={elegido}
          favorito={favoritos.has(elegido.id)}
          onAlternar={onAlternarFavorito}
          tema={tema}
        />
      </div>

      {abierto && (
        <Hoja titulo="Elige un cine" tema={tema} onCerrar={() => setAbierto(false)}>
          <p className={`-mt-1 mb-2 text-sm ${secundario}`}>
            Marca con el corazón los cines a los que vas: saldrán siempre los primeros.
          </p>
          <ul className={`divide-y ${oscuro ? "divide-white/10" : "divide-zinc-200"}`}>
            {cines.map(({ cine, peliculas }) => {
              const metros = distancia(cine.id);
              return (
                <li key={cine.id} className="-mr-3 flex items-center">
                  <button
                    onClick={() => {
                      onElegir(cine.id);
                      setAbierto(false);
                    }}
                    className="flex min-w-0 flex-1 items-center gap-3 py-3 text-left"
                  >
                    <span className="min-w-0 flex-1">
                      <span
                        className={`block text-[15px] font-bold ${
                          cine.id === elegido.id ? (oscuro ? "text-amber-300" : "text-amber-700") : ""
                        }`}
                      >
                        {cine.nombre}
                      </span>
                      <span className={`block truncate text-[13px] ${secundario}`}>
                        {peliculas === 0
                          ? "Sin sesiones"
                          : `${peliculas} ${peliculas === 1 ? "película" : "películas"}`}
                        {cine.ciudad && ` · ${cine.ciudad}`}
                      </span>
                    </span>
                    {metros && (
                      <span
                        className={`flex flex-shrink-0 items-center gap-1 text-[13px] font-semibold ${
                          oscuro ? "text-blue-400" : "text-blue-700"
                        }`}
                      >
                        <Navigation size={11} /> {metros}
                      </span>
                    )}
                  </button>
                  <BotonFavorito
                    cine={cine}
                    favorito={favoritos.has(cine.id)}
                    onAlternar={onAlternarFavorito}
                    tema={tema}
                  />
                </li>
              );
            })}
          </ul>
        </Hoja>
      )}
    </>
  );
}
