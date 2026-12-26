"use client";

// Ficha de una película a pantalla completa: de qué va, el tráiler y todos los
// cines y horarios del día elegido.

import { useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, Bookmark, Film, Navigation, Play } from "lucide-react";
import { useCerrarConAtras } from "@/lib/atras";
import { esAntiguo, haceCuanto } from "@/lib/fechas";
import Poster from "../Poster";
import { BotonFavorito } from "./SelectorCines";
import { BotonSesion, resumenPelicula, type GrupoPelicula, type Tema } from "./comun";

export default function FichaPelicula({
  grupo,
  cines,
  cargando,
  fechas,
  filtros,
  estreno,
  favoritos,
  onAlternarFavorito,
  distancia,
  enLista,
  onAlternarLista,
  tema,
  onCerrar,
}: {
  grupo: GrupoPelicula;
  /** Cines del día elegido (vacío si ese día no la ponen) */
  cines: GrupoPelicula["cines"];
  cargando: boolean;
  fechas: ReactNode;
  /** Filtros puestos, para poder quitarlos desde aquí */
  filtros?: ReactNode;
  /** "Viernes 8 de enero", si aún no hay sesiones a la venta */
  estreno?: string | null;
  favoritos: Set<string>;
  onAlternarFavorito: (cineId: string) => void;
  distancia: (cineId: string) => string | null;
  enLista: boolean;
  onAlternarLista: () => void;
  tema: Tema;
  onCerrar: () => void;
}) {
  useCerrarConAtras(true, onCerrar);
  const [completa, setCompleta] = useState(false);
  const oscuro = tema === "oscuro";
  const { pelicula } = grupo;
  const resumen = resumenPelicula(grupo, 3);
  const secundario = oscuro ? "text-zinc-400" : "text-zinc-600";
  const larga = (pelicula.sinopsis?.length ?? 0) > 160;

  // En <body>: dentro de la página, el desenfoque de "actualizando" impediría
  // que ocupara toda la pantalla
  return createPortal(
    <div
      role="dialog"
      aria-label={pelicula.titulo}
      className={`fixed inset-0 z-[55] overflow-y-auto overscroll-contain ${
        oscuro ? "bg-black text-white" : "bg-zinc-50 text-zinc-900"
      }`}
    >
      <div className="relative">
        {/* El propio cartel, desenfocado, da color a cada ficha */}
        <div aria-hidden className="absolute inset-x-0 top-0 h-80 overflow-hidden">
          <Poster
            src={pelicula.poster}
            alt=""
            className={`h-full w-full scale-125 object-cover blur-2xl ${oscuro ? "opacity-50" : "opacity-40"}`}
          />
          <div
            className={`absolute inset-0 bg-gradient-to-t ${
              oscuro ? "from-black via-black/40 to-black/20" : "from-zinc-50 via-zinc-50/40 to-transparent"
            }`}
          />
        </div>

        <div className="relative px-4 pt-3">
          <button
            aria-label="Volver"
            onClick={onCerrar}
            className={`-ml-1 flex h-11 w-11 items-center justify-center rounded-full ${
              oscuro ? "bg-black/40 text-white" : "bg-white/70 text-zinc-900"
            }`}
          >
            <ArrowLeft size={22} />
          </button>

          <div className="mt-4 flex items-end gap-4">
            <div
              className={`h-48 w-32 flex-shrink-0 overflow-hidden rounded-2xl shadow-xl ${
                oscuro ? "bg-zinc-900 shadow-black/60" : "bg-zinc-200 shadow-zinc-400/50"
              }`}
            >
              <Poster
                src={pelicula.poster}
                alt=""
                className="h-full w-full object-cover"
                alternativa={
                  <div className="flex h-full items-center justify-center text-zinc-500">
                    <Film size={32} />
                  </div>
                }
              />
            </div>
            <div className="min-w-0 flex-1 pb-1">
              <h1 className="break-words text-2xl font-black leading-tight tracking-tight">{pelicula.titulo}</h1>
              {resumen && <p className={`mt-2 text-sm ${secundario}`}>{resumen}</p>}
              {pelicula.clasificacion && (
                <p className={`text-sm ${secundario}`}>
                  {/^tp$/i.test(pelicula.clasificacion) ? "Todos los públicos" : pelicula.clasificacion}
                </p>
              )}
            </div>
          </div>

          <div className="mt-5 flex gap-3">
            <button
              onClick={onAlternarLista}
              aria-pressed={enLista}
              className={`flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl border text-sm font-bold ${
                enLista
                  ? "border-amber-500 bg-amber-500 text-black"
                  : oscuro
                    ? "border-amber-500/40 text-amber-300"
                    : "border-amber-500 text-amber-800"
              }`}
            >
              <Bookmark size={17} className={enLista ? "fill-black" : ""} />
              {enLista ? "En tu lista" : "Quiero verla"}
            </button>
            {pelicula.trailer && (
              <a
                href={pelicula.trailer}
                target="_blank"
                rel="noopener noreferrer"
                className={`flex min-h-[46px] flex-1 items-center justify-center gap-2 rounded-xl border text-sm font-bold ${
                  oscuro ? "border-white/15 text-white" : "border-zinc-300 text-zinc-800"
                }`}
              >
                <Play size={16} /> Tráiler
              </a>
            )}
          </div>

          {pelicula.sinopsis && (
            <div className="mt-5">
              <p
                className={`whitespace-pre-line text-[15px] leading-relaxed ${
                  oscuro ? "text-zinc-300" : "text-zinc-700"
                } ${larga && !completa ? "line-clamp-3" : ""}`}
              >
                {pelicula.sinopsis}
              </p>
              {larga && (
                <button
                  onClick={() => setCompleta(!completa)}
                  className={`py-1.5 text-sm font-semibold ${oscuro ? "text-amber-400" : "text-amber-700"}`}
                >
                  {completa ? "Leer menos" : "Leer más"}
                </button>
              )}
            </div>
          )}
        </div>
      </div>

      {estreno ? (
        <div
          className={`mx-4 mb-12 mt-6 rounded-2xl border p-4 ${
            oscuro ? "border-white/10 bg-white/5" : "border-zinc-200 bg-white"
          }`}
        >
          <p className="text-base font-bold">Estreno: {estreno}</p>
          <p className={`mt-1 text-sm ${secundario}`}>
            {enLista
              ? "Está en tu lista: te avisaremos cuando haya sesiones en Valencia."
              : "Pulsa «Quiero verla» y te avisaremos cuando haya sesiones en Valencia."}
          </p>
        </div>
      ) : (
      <>
      <div
        className={`sticky top-0 z-10 mt-4 border-b py-2.5 ${
          oscuro ? "border-white/5 bg-black" : "border-zinc-200 bg-zinc-50"
        }`}
      >
        {fechas}
      </div>

      {/* Alto mínimo: al cambiar de día no salta la posición mientras carga */}
      <div className="min-h-[calc(100vh-62px)] px-4 pb-12">
        {filtros && <div className="flex flex-wrap gap-2 pt-3">{filtros}</div>}
        {cargando ? (
          <p className="py-10 text-center text-sm text-zinc-500">Cargando horarios…</p>
        ) : cines.length === 0 ? (
          <p className={`py-10 text-center text-sm ${secundario}`}>
            {filtros ? "No hay sesiones este día con estos filtros" : "No hay sesiones este día"}
          </p>
        ) : (
          <div className={`divide-y ${oscuro ? "divide-white/10" : "divide-zinc-200"}`}>
            {cines.map(({ cine, sesiones }) => {
              const lejos = distancia(cine.id);
              const antiguo = esAntiguo(sesiones[0]?.actualizado_en);
              return (
                <section key={cine.id} className="py-4">
                  <div className="-my-2.5 -ml-3 flex items-center">
                    <BotonFavorito
                      cine={cine}
                      favorito={favoritos.has(cine.id)}
                      onAlternar={onAlternarFavorito}
                      tema={tema}
                    />
                    <h2 className="-ml-0.5 min-w-0 flex-1 text-[15px] font-bold">{cine.nombre}</h2>
                    {lejos && (
                      <span
                        className={`flex flex-shrink-0 items-center gap-1 text-[13px] font-semibold ${
                          oscuro ? "text-blue-400" : "text-blue-700"
                        }`}
                      >
                        <Navigation size={11} /> {lejos}
                      </span>
                    )}
                  </div>
                  {antiguo && (
                    <p className={`mt-0.5 text-xs ${oscuro ? "text-amber-400" : "text-amber-700"}`}>
                      Actualizado {haceCuanto(sesiones[0].actualizado_en)} · puede haber cambios
                    </p>
                  )}
                  <div className="mt-2.5 flex flex-wrap gap-2">
                    {sesiones.map((s) => (
                      <BotonSesion key={s.id} sesion={s} cine={cine} pelicula={pelicula} tema={tema} />
                    ))}
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </div>
      </>
      )}
    </div>,
    document.body,
  );
}
