"use client";

import { SlidersHorizontal, X } from "lucide-react";
import {
  FRANJAS,
  IDIOMAS,
  SIN_FILTROS,
  type Filtros,
  type Franja,
  type Idioma,
} from "@/lib/filtros";
import Hoja from "./Hoja";
import type { Tema } from "./comun";

/** Los filtros puestos, cada uno con su forma de quitarlo */
function activos(filtros: Filtros): { nombre: string; sin: Filtros }[] {
  return [
    filtros.idioma && { nombre: IDIOMAS[filtros.idioma], sin: { ...filtros, idioma: null } },
    filtros.franja && { nombre: FRANJAS[filtros.franja].nombre, sin: { ...filtros, franja: null } },
    filtros.misCines && { nombre: "Mis cines", sin: { ...filtros, misCines: false } },
  ].filter((x): x is { nombre: string; sin: Filtros } => !!x);
}

export const hayFiltros = (filtros: Filtros) => activos(filtros).length > 0;

/** Botón "Filtros" y los que están puestos, para la fila de géneros */
export function ChipsFiltros({
  filtros,
  onCambiar,
  onAbrir,
  tema,
}: {
  filtros: Filtros;
  onCambiar: (filtros: Filtros) => void;
  onAbrir?: () => void;
  tema: Tema;
}) {
  const oscuro = tema === "oscuro";
  const base = "flex min-h-[36px] items-center gap-1.5 whitespace-nowrap rounded-full border px-3 text-sm font-semibold";
  return (
    <>
      {onAbrir && (
        <button
          onClick={onAbrir}
          aria-haspopup="dialog"
          className={`${base} ${
            oscuro ? "border-white/15 text-zinc-200" : "border-zinc-300 bg-white text-zinc-700"
          }`}
        >
          <SlidersHorizontal size={15} /> Filtros
        </button>
      )}
      {activos(filtros).map(({ nombre, sin }) => (
        <button
          key={nombre}
          aria-label={`Quitar filtro ${nombre}`}
          onClick={() => onCambiar(sin)}
          className={`${base} ${
            oscuro
              ? "border-amber-400/40 bg-amber-500/20 text-amber-300"
              : "border-amber-400 bg-amber-100 text-amber-800"
          }`}
        >
          {nombre} <X size={14} />
        </button>
      ))}
    </>
  );
}

function Opciones<T extends string>({
  titulo,
  opciones,
  valor,
  onElegir,
  tema,
}: {
  titulo: string;
  opciones: { valor: T; nombre: string; detalle?: string }[];
  valor: T | null;
  onElegir: (valor: T | null) => void;
  tema: Tema;
}) {
  const oscuro = tema === "oscuro";
  return (
    <fieldset className="mb-6">
      <legend className={`mb-2 text-sm font-semibold ${oscuro ? "text-zinc-400" : "text-zinc-600"}`}>
        {titulo}
      </legend>
      <div className={`grid gap-2 ${opciones.length === 3 ? "grid-cols-3" : "grid-cols-2"}`}>
        {opciones.map((o) => {
          const elegida = valor === o.valor;
          return (
            <button
              key={o.valor}
              aria-pressed={elegida}
              // Tocar la que ya está puesta la quita
              onClick={() => onElegir(elegida ? null : o.valor)}
              className={`min-h-[48px] rounded-xl border px-2 py-2 text-sm font-bold ${
                elegida
                  ? oscuro
                    ? "border-amber-400/50 bg-amber-500/20 text-amber-300"
                    : "border-amber-400 bg-amber-100 text-amber-800"
                  : oscuro
                    ? "border-white/10 bg-white/5 text-zinc-200"
                    : "border-zinc-200 bg-zinc-50 text-zinc-700"
              }`}
            >
              {o.nombre}
              {o.detalle && <span className="mt-0.5 block text-xs font-medium opacity-80">{o.detalle}</span>}
            </button>
          );
        })}
      </div>
    </fieldset>
  );
}

export default function PanelFiltros({
  filtros,
  hayFavoritos,
  resultado,
  onCambiar,
  onCerrar,
  tema,
}: {
  filtros: Filtros;
  hayFavoritos: boolean;
  /** "Ver 12 películas" */
  resultado: string;
  onCambiar: (filtros: Filtros) => void;
  onCerrar: () => void;
  tema: Tema;
}) {
  const oscuro = tema === "oscuro";
  return (
    <Hoja titulo="Filtros" tema={tema} onCerrar={onCerrar}>
      <Opciones
        titulo="Idioma"
        valor={filtros.idioma}
        onElegir={(idioma) => onCambiar({ ...filtros, idioma })}
        opciones={(Object.keys(IDIOMAS) as Idioma[]).map((valor) => ({
          valor,
          nombre: IDIOMAS[valor],
        }))}
        tema={tema}
      />
      <Opciones
        titulo="Hora"
        valor={filtros.franja}
        onElegir={(franja) => onCambiar({ ...filtros, franja })}
        opciones={(Object.keys(FRANJAS) as Franja[]).map((valor) => ({
          valor,
          nombre: FRANJAS[valor].nombre,
          detalle: FRANJAS[valor].horas,
        }))}
        tema={tema}
      />
      <label className="mb-6 flex items-center justify-between gap-4">
        <span>
          <span className={`block text-[15px] font-bold ${hayFavoritos ? "" : "opacity-50"}`}>Solo mis cines</span>
          <span className={`block text-[13px] ${oscuro ? "text-zinc-400" : "text-zinc-600"}`}>
            {hayFavoritos
              ? "Los que has marcado con el corazón"
              : "Marca antes algún cine con el corazón, en «Por cine»"}
          </span>
        </span>
        <input
          type="checkbox"
          role="switch"
          checked={filtros.misCines}
          disabled={!hayFavoritos}
          onChange={(e) => onCambiar({ ...filtros, misCines: e.target.checked })}
          className="peer sr-only"
        />
        <span
          aria-hidden
          className={`flex h-7 w-12 flex-shrink-0 items-center rounded-full p-0.5 transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-amber-500 ${
            filtros.misCines ? "bg-amber-500" : oscuro ? "bg-zinc-700" : "bg-zinc-300"
          } ${hayFavoritos ? "" : "opacity-50"}`}
        >
          <span
            className={`h-6 w-6 rounded-full bg-white shadow transition-transform ${
              filtros.misCines ? "translate-x-5" : ""
            }`}
          />
        </span>
      </label>
      <div className="flex gap-3">
        {hayFiltros(filtros) && (
          <button
            onClick={() => onCambiar(SIN_FILTROS)}
            className={`min-h-[48px] rounded-xl border px-4 text-sm font-bold ${
              oscuro ? "border-white/15 text-zinc-200" : "border-zinc-300 text-zinc-700"
            }`}
          >
            Quitar
          </button>
        )}
        <button
          onClick={onCerrar}
          className="min-h-[48px] flex-1 rounded-xl bg-amber-500 text-sm font-bold text-black"
        >
          {resultado}
        </button>
      </div>
    </Hoja>
  );
}
