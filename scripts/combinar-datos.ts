// scripts/combinar-datos.ts
// Junta public/datos con otra copia de los datos, cine a cine:
//   npx tsx scripts/combinar-datos.ts <carpeta con la otra copia>
//
// Generar la cartelera tarda unos minutos. Si mientras tanto el PC (o GitHub)
// ha subido datos nuevos a la rama "datos", subir los nuestros sin más los
// borraría. Se ejecuta justo antes de subir.

import path from "node:path";
import {
  combinarDias,
  escribirEstrenos,
  escribirJson,
  escribirResumen,
  leerDia,
  leerFuentesEstrenos,
  leerJson,
} from "@/lib/resumen";

import { combinarFuentes } from "@/lib/estrenos";

const DIR_DATOS = path.join(process.cwd(), "public", "datos");
const otra = process.argv[2];
if (!otra) throw new Error("Falta la carpeta con la otra copia de los datos");

const fechas =
  leerJson<{ fechas: string[] }>(path.join(DIR_DATOS, "indice.json"))?.fechas ?? [];
let recuperados = 0;
for (const fecha of fechas) {
  const nuestro = leerDia(DIR_DATOS, fecha);
  const suyo = leerDia(otra, fecha);
  if (!nuestro || !suyo) continue;
  const combinado = combinarDias(nuestro, suyo);
  recuperados += combinado.cines.filter((c) => suyo.cines.includes(c)).length;
  escribirJson(path.join(DIR_DATOS, `${fecha}.json`), combinado);
}
escribirResumen(DIR_DATOS, fechas);
escribirEstrenos(
  DIR_DATOS,
  combinarFuentes(leerFuentesEstrenos(DIR_DATOS), leerFuentesEstrenos(otra)),
);
console.log(`🔀 Datos combinados: ${recuperados} carteles más recientes en la otra copia`);
