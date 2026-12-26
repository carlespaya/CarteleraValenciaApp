"use client";

import { useCallback, useEffect, useState, type ReactNode } from "react";

/**
 * Póster de una película o, si no tiene o no se puede cargar (sin conexión, o
 * un cine que no deja usar sus imágenes), lo que se pase como alternativa.
 */
export default function Poster({
  src,
  alternativa = null,
  ...img
}: {
  src: string | null | undefined;
  alternativa?: ReactNode;
} & Omit<React.ComponentPropsWithoutRef<"img">, "src">) {
  const [fallido, setFallido] = useState<string | null>(null);
  const falla = !!src && fallido === src;

  // Al recuperar la conexión se vuelve a intentar
  useEffect(() => {
    if (!falla) return;
    const reintentar = () => setFallido(null);
    window.addEventListener("online", reintentar);
    return () => window.removeEventListener("online", reintentar);
  }, [falla]);

  // En la web la imagen viene ya en el HTML y puede fallar antes de que React
  // esté listo para recibir el error
  const comprobar = useCallback(
    (nodo: HTMLImageElement | null) => {
      if (nodo?.complete && nodo.naturalWidth === 0 && nodo.currentSrc) {
        setFallido(src ?? null);
      }
    },
    [src],
  );

  if (!src || falla) return <>{alternativa}</>;
  return <img {...img} ref={comprobar} src={src} onError={() => setFallido(src)} />;
}
