// scripts/salud.ts
// Revisa public/datos y escribe qué cines tienen problemas (nada si todo va
// bien). El workflow abre con ello un aviso en GitHub, que llega por correo.
//   npx tsx scripts/salud.ts

import path from "node:path";
import { leerDia, leerJson } from "@/lib/resumen";

// Yelmo y Cinesa dependen de que el PC esté encendido: con menos margen
// avisaría cada noche
const HORAS_AVISO = 30;

const DIR_DATOS = path.join(process.cwd(), "public", "datos");
const fechas =
  leerJson<{ fechas: string[] }>(path.join(DIR_DATOS, "indice.json"))?.fechas ?? [];

const cines = new Map<string, { nombre: string; peliculas: number; actualizado: number }>();
for (const fecha of fechas) {
  for (const { cine, peliculas, actualizado_en, error } of leerDia(DIR_DATOS, fecha)?.cines ?? []) {
    const c = cines.get(cine.id) ?? { nombre: cine.nombre, peliculas: 0, actualizado: 0 };
    c.peliculas += peliculas.length;
    if (!error) c.actualizado = Math.max(c.actualizado, Date.parse(actualizado_en) || 0);
    cines.set(cine.id, c);
  }
}

if (cines.size === 0) console.log("- **No hay datos de ningún cine**");
for (const c of Array.from(cines.values())) {
  const horas = (Date.now() - c.actualizado) / 3_600_000;
  if (c.peliculas === 0) {
    console.log(`- **${c.nombre}**: sin películas en los próximos ${fechas.length} días`);
  } else if (horas > HORAS_AVISO) {
    const desde = new Date(c.actualizado).toLocaleString("es-ES", {
      timeZone: "Europe/Madrid",
      dateStyle: "short",
      timeStyle: "short",
    });
    console.log(`- **${c.nombre}**: sin actualizar desde el ${desde}`);
  }
}
