"use client";

import type { ReactNode } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useCerrarConAtras } from "@/lib/atras";
import type { Tema } from "./comun";

/** Panel que sube desde abajo (elegir cine, filtros) */
export default function Hoja({
  titulo,
  tema,
  onCerrar,
  children,
}: {
  titulo: string;
  tema: Tema;
  onCerrar: () => void;
  children: ReactNode;
}) {
  useCerrarConAtras(true, onCerrar);
  const oscuro = tema === "oscuro";
  return createPortal(
    <div role="dialog" aria-label={titulo} className="fixed inset-0 z-[65] flex flex-col justify-end">
      <button aria-label="Cerrar" onClick={onCerrar} className="absolute inset-0 bg-black/60" />
      <div
        className={`relative flex max-h-[85vh] flex-col rounded-t-3xl border-t ${
          oscuro ? "border-zinc-800 bg-zinc-950 text-white" : "border-zinc-200 bg-white text-zinc-900"
        }`}
      >
        <div className="flex items-center justify-between py-3 pl-5 pr-3">
          <h2 className="text-lg font-black">{titulo}</h2>
          <button
            aria-label="Cerrar"
            onClick={onCerrar}
            className="flex h-10 w-10 items-center justify-center text-zinc-500"
          >
            <X size={21} />
          </button>
        </div>
        <div className="overflow-y-auto overscroll-contain px-5 pb-8">{children}</div>
      </div>
    </div>,
    document.body,
  );
}
