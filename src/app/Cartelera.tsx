"use client";

import { useState, useEffect, useMemo, useRef, useContext } from "react";
import {
  MapPin,
  Clock,
  Film,
  Search,
  RefreshCw,
  Ticket,
  X,
  Download,
  UserRound,
  Bookmark,
  Star,
  Sun,
  Moon,
  Calendar,
  ChevronDown,
  ArrowLeft,
  Navigation,
  LocateFixed,
} from "lucide-react";
import type { CartelCine, CarteleraDia, Sesion } from "@/types";
import { tarifasDeSesion } from "@/lib/obtenerPrecioSesion";
import { GENEROS, generosDe, type Genero } from "@/lib/generos";
import Poster from "./Poster";
import { BarraFechas, type GrupoPelicula } from "./movil/comun";
import Estrenos, {
  fechaEstreno,
  grupoDeEstreno,
  useEstrenos,
} from "./movil/Estrenos";
import FichaPelicula from "./movil/FichaPelicula";
import PanelFiltros, { ChipsFiltros, hayFiltros } from "./movil/PanelFiltros";
import SelectorCines from "./movil/SelectorCines";
import { SIN_FILTROS, pasaFiltros, type Filtros } from "@/lib/filtros";
import {
  FilaPelicula,
  RejillaPeliculas,
  SiluetasPeliculas,
} from "./movil/Tarjetas";
import { mejorSinopsis, tituloLegible } from "@/lib/presentacion";
import { useCerrarConAtras } from "@/lib/atras";
import HojaSesion, { AccionSesionContext, type FichaSesion } from "./HojaSesion";
import MiCine, { FormEntrada } from "./MiCine";
import {
  alternarDeseo,
  alternarFavorito,
  useMiCine,
  type EntradaCine,
} from "@/lib/miCine";
import { pedirPermisoAvisos, sincronizarDeseos } from "@/lib/avisos";
import {
  descargarDia,
  leerGuardada,
  limpiarGuardadas,
} from "@/lib/carteleraGuardada";
import {
  decodificarEntidadesHtml,
  esMismaPelicula,
  normalizarTitulo,
} from "@/lib/titulos";
import {
  DIAS_CARTELERA,
  esAntiguo,
  fechaISO,
  haceCuanto,
  horaActual,
  momentoSesion,
  proximosDias,
} from "@/lib/fechas";

// Dónde están los JSON de la cartelera (uno por día): en la web, junto a la
// propia página; en la app Android, en la web publicada.
// true al compilar la app Android (scripts/construir-apk.mjs): diseño compacto
const ES_APP = process.env.NEXT_PUBLIC_APP === "1";

const URL_DATOS =
  process.env.NEXT_PUBLIC_DATOS_URL ||
  `${process.env.NEXT_PUBLIC_BASE_PATH ?? ""}/datos`;

type Tema = "oscuro" | "claro";

// ─── Coordenadas de cada cine (fijas, no dependen del scraper) ────────────────
// Usadas solo para calcular la distancia al usuario y ordenar/mostrar "cerca de ti".
const COORDENADAS_CINE: Record<string, { lat: number; lng: number }> = {
  "cineslys-valencia": { lat: 39.4686948, lng: -0.3751891 },
  "abcpark-valencia": { lat: 39.4692855, lng: -0.3728573 },
  "cinesbabel-valencia": { lat: 39.4697628, lng: -0.3572612 },
  "alucine-valencia": { lat: 39.6570395, lng: -0.2207468 },
  "cinestudio-dor-valencia": { lat: 39.4640889, lng: -0.3670555 },
  "cines-axion-xativa": { lat: 39.003865, lng: -0.526597 },
  "cines-axion-premium-gandia": { lat: 38.9727076, lng: -0.1701798 },
  "cines-mn4-alfafar": { lat: 39.4161682, lng: -0.3803651 },
  "abc-gran-turia": { lat: 39.4649198, lng: -0.415964 },
  "abc-saler": { lat: 39.4533532, lng: -0.3547327 },
  "abc-gandia": { lat: 38.9686579, lng: -0.1685971 },
  "yelmo-campanar": { lat: 39.4775213, lng: -0.3955859 },
  "yelmo-vidanova": { lat: 39.6713665, lng: -0.2666327 },
  "ocine-aqua": { lat: 39.4564727, lng: -0.3462646 },
  "cinesa-bonaire": { lat: 39.4711452, lng: -0.4893709 },
  "kinepolis-valencia": { lat: 39.513224, lng: -0.424361 },
};

interface Coords {
  lat: number;
  lng: number;
}

// Distancia entre dos puntos geográficos en km (fórmula de Haversine)
function distanciaKm(a: Coords, b: Coords): number {
  const R = 6371;
  const dLat = ((b.lat - a.lat) * Math.PI) / 180;
  const dLng = ((b.lng - a.lng) * Math.PI) / 180;
  const lat1 = (a.lat * Math.PI) / 180;
  const lat2 = (b.lat * Math.PI) / 180;
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.asin(Math.sqrt(h));
}

function formatearDistancia(km: number): string {
  return km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(1)} km`;
}

interface PeliculaEnriquecida {
  id: string;
  titulo: string;
  genero?: string;
  duracion?: number;
  clasificacion?: string;
  poster?: string | null;
  sinopsis?: string | null;
  trailer?: string;
  director?: string | null;
  actores?: string | null;
  imdb?: string | null;
  rottenTomatoes?: string | null;
  metacritic?: string | null;
}

interface CartelEnriquecido {
  cine: CartelCine["cine"];
  peliculas: { pelicula: PeliculaEnriquecida; sesiones: Sesion[] }[];
  actualizado_en: string;
  error?: string;
}

// ─── Utilidades para unificar la misma película cuando aparece con títulos
// distintos según el cine/fuente de datos (mayúsculas, coletillas de
// formato, entidades HTML sin decodificar, prefijos de saga, traducciones) ──



function tieneColetilla(titulo: string): boolean {
  const t = titulo.toLowerCase();
  return t.includes("live action") || t.includes("3d");
}

function esTodoMayusculas(titulo: string): boolean {
  const letras = titulo.replace(/[^a-zA-Z]/g, "");
  return letras.length > 0 && letras === letras.toUpperCase();
}

// Entre dos variantes del mismo título, elige la más "limpia" para mostrar:
// preferimos sin coletilla de formato, luego sin estar todo en mayúsculas,
// y en caso de empate la más corta.
function elegirMejorTitulo(actual: string, candidato: string): string {
  const actualLimpio = decodificarEntidadesHtml(actual);
  const candidatoLimpio = decodificarEntidadesHtml(candidato);

  const actualColetilla = tieneColetilla(actualLimpio);
  const candidatoColetilla = tieneColetilla(candidatoLimpio);
  if (actualColetilla && !candidatoColetilla) return candidatoLimpio;
  if (candidatoColetilla && !actualColetilla) return actualLimpio;

  const actualMayus = esTodoMayusculas(actualLimpio);
  const candidatoMayus = esTodoMayusculas(candidatoLimpio);
  if (actualMayus && !candidatoMayus) return candidatoLimpio;
  if (candidatoMayus && !actualMayus) return actualLimpio;

  return candidatoLimpio.length < actualLimpio.length
    ? candidatoLimpio
    : actualLimpio;
}

// Combina los metadatos de dos variantes de la misma película sin perder datos
function elegirMejorPelicula(
  a: PeliculaEnriquecida,
  b: PeliculaEnriquecida,
): PeliculaEnriquecida {
  const resultado: PeliculaEnriquecida = { ...a };
  if (!resultado.poster && b.poster) resultado.poster = b.poster;
  if (!resultado.imdb && b.imdb) resultado.imdb = b.imdb;
  if (!resultado.rottenTomatoes && b.rottenTomatoes)
    resultado.rottenTomatoes = b.rottenTomatoes;
  if (!resultado.duracion && b.duracion) resultado.duracion = b.duracion;
  if (!resultado.genero && b.genero) resultado.genero = b.genero;
  if (!resultado.clasificacion && b.clasificacion)
    resultado.clasificacion = b.clasificacion;
  resultado.sinopsis = mejorSinopsis(a.sinopsis, b.sinopsis);
  if (!resultado.trailer && b.trailer) resultado.trailer = b.trailer;
  if (!resultado.director && b.director) resultado.director = b.director;
  if (!resultado.actores && b.actores) resultado.actores = b.actores;
  if (!resultado.metacritic && b.metacritic)
    resultado.metacritic = b.metacritic;

  resultado.titulo = elegirMejorTitulo(resultado.titulo, b.titulo);
  return resultado;
}

// Fusiona dos listas de "cine + sesiones" combinando sesiones por cine y
// descartando solo duplicados exactos (mismo id de sesión), sin perder nada.
function fusionarListasDeCines(
  a: { cine: CartelEnriquecido["cine"]; sesiones: Sesion[] }[],
  b: { cine: CartelEnriquecido["cine"]; sesiones: Sesion[] }[],
): { cine: CartelEnriquecido["cine"]; sesiones: Sesion[] }[] {
  const resultado = a.map((item) => ({
    cine: item.cine,
    sesiones: [...item.sesiones],
  }));

  for (const item of b) {
    const existente = resultado.find((r) => r.cine.id === item.cine.id);
    if (existente) {
      const idsExistentes = new Set(existente.sesiones.map((s) => s.id));
      for (const sesion of item.sesiones) {
        if (!idsExistentes.has(sesion.id)) {
          existente.sesiones.push(sesion);
          idsExistentes.add(sesion.id);
        }
      }
    } else {
      resultado.push({ cine: item.cine, sesiones: [...item.sesiones] });
    }
  }

  return resultado;
}

const SIN_CARTELES: CartelEnriquecido[] = [];

// ─── Utilidades de fechas ─────────────────────────────────────────────────────

const DIAS_SEMANA_CORTO = ["Dom", "Lun", "Mar", "Mié", "Jue", "Vie", "Sáb"];
const MESES_CORTO = [
  "Ene",
  "Feb",
  "Mar",
  "Abr",
  "May",
  "Jun",
  "Jul",
  "Ago",
  "Sep",
  "Oct",
  "Nov",
  "Dic",
];

/** Convierte "2026-08-26" → { diaSemana: "Mar", dia: 26, mes: "Ago", esHoy: true } */
function parsearFechaISO(iso: string) {
  // Parsear sin zona horaria para evitar desfase de día
  const [anyo, mes, dia] = iso.split("-").map(Number);
  const d = new Date(anyo, mes - 1, dia);
  const esHoy = iso === fechaISO();
  return {
    diaSemana: DIAS_SEMANA_CORTO[d.getDay()],
    dia,
    mes: MESES_CORTO[d.getMonth()],
    esHoy,
  };
}

// ─── Hook de geolocalización ───────────────────────────────────────────────────

type EstadoUbicacion =
  | "inactivo"
  | "cargando"
  | "concedido"
  | "denegado"
  | "no_soportado";

// ─── Aviso de actualización (solo en la app) ──────────────────────────────────
// La app compara su versión con la última release de GitHub, que lleva el APK.

const VERSION_APP = process.env.NEXT_PUBLIC_VERSION_APP ?? "";
const URL_ACTUALIZACIONES = process.env.NEXT_PUBLIC_URL_ACTUALIZACIONES ?? "";

// "1.2.10" > "1.2.9"
function esVersionMasNueva(candidata: string, actual: string): boolean {
  const a = candidata.split(".").map(Number);
  const b = actual.split(".").map(Number);
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    if ((a[i] ?? 0) !== (b[i] ?? 0)) return (a[i] ?? 0) > (b[i] ?? 0);
  }
  return false;
}

function useActualizacionDisponible() {
  const [nueva, setNueva] = useState<{ version: string; url: string } | null>(
    null,
  );

  useEffect(() => {
    if (!ES_APP || !VERSION_APP || !URL_ACTUALIZACIONES) return;
    fetch(URL_ACTUALIZACIONES)
      .then((res) => (res.ok ? res.json() : null))
      .then((release) => {
        if (!release) return;
        const version = String(release.tag_name ?? "").replace(/^v/, "");
        const apk = (release.assets ?? []).find((a: { name: string }) =>
          a.name.endsWith(".apk"),
        );
        if (version && apk && esVersionMasNueva(version, VERSION_APP)) {
          setNueva({ version, url: apk.browser_download_url });
        }
      })
      .catch(() => {
        // Sin conexión o sin releases: simplemente no se avisa
      });
  }, []);

  return nueva;
}

function useUbicacionUsuario() {
  const [coords, setCoords] = useState<Coords | null>(null);
  const [estado, setEstado] = useState<EstadoUbicacion>("inactivo");

  function pedirUbicacion() {
    if (!("geolocation" in navigator)) {
      setEstado("no_soportado");
      return;
    }
    setEstado("cargando");
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setCoords({ lat: pos.coords.latitude, lng: pos.coords.longitude });
        setEstado("concedido");
      },
      () => {
        setEstado("denegado");
      },
      { enableHighAccuracy: false, timeout: 10000, maximumAge: 10 * 60 * 1000 },
    );
  }

  return { coords, estado, pedirUbicacion };
}

// ─── Sub-componentes ──────────────────────────────────────────────────────────

function FormatoBadge({ formato, tema }: { formato?: string; tema: Tema }) {
  const coloresOscuro: Record<string, string> = {
    VOSE: "bg-amber-500/20 text-amber-300 border border-amber-400/30",
    VE: "bg-slate-500/20 text-slate-200 border border-slate-400/20",
    "3D": "bg-cyan-500/20 text-cyan-300 border border-cyan-400/30",
    IMAX: "bg-purple-500/20 text-purple-300 border border-purple-400/30",
    "4DX": "bg-emerald-500/20 text-emerald-300 border border-emerald-400/30",
  };

  const coloresClaro: Record<string, string> = {
    VOSE: "bg-amber-100 text-amber-700 border border-amber-300",
    VE: "bg-slate-100 text-slate-600 border border-slate-300",
    "3D": "bg-cyan-100 text-cyan-700 border border-cyan-300",
    IMAX: "bg-purple-100 text-purple-700 border border-purple-300",
    "4DX": "bg-emerald-100 text-emerald-700 border border-emerald-300",
  };

  const colores = tema === "oscuro" ? coloresOscuro : coloresClaro;
  const fmt = formato ?? "VO";

  let clase =
    tema === "oscuro"
      ? "bg-zinc-800/80 text-zinc-400 border border-zinc-700"
      : "bg-zinc-100 text-zinc-500 border border-zinc-300";

  for (const [k, v] of Object.entries(colores)) {
    if (fmt.includes(k)) {
      clase = v;
      break;
    }
  }

  return (
    <span
      className={`px-2 py-1 rounded-full text-[10px] font-bold tracking-wide backdrop-blur ${clase}`}
    >
      {fmt}
    </span>
  );
}

function SesionBtn({
  sesion,
  tema,
  cineNombre,
  cine,
  pelicula,
}: {
  sesion: Sesion;
  tema: Tema;
  cineNombre: string;
  cine?: CartelEnriquecido["cine"];
  pelicula?: PeliculaEnriquecida;
}) {
  const [mostrarTooltip, setMostrarTooltip] = useState(false);

  const tarifasInfo = tarifasDeSesion(cineNombre, sesion.fecha, sesion.formato);
  // En la app, tocar la sesión abre su ficha en vez de ir directo a comprar
  const abrirFicha = useContext(AccionSesionContext);

  const ahora = new Date();
  const [hora, minuto] = sesion.hora.split(":").map(Number);

  const esProxima =
    ahora.getHours() === hora &&
    minuto - ahora.getMinutes() > 0 &&
    minuto - ahora.getMinutes() <= 30;

  return (
    <div
      className="relative inline-block"
      onMouseEnter={() => setMostrarTooltip(true)}
      onMouseLeave={() => setMostrarTooltip(false)}
    >
      <a
        href={sesion.url_compra}
        target="_blank"
        rel="noopener noreferrer"
        onClick={(e) => {
          if (!abrirFicha || !cine || !pelicula) return;
          e.preventDefault();
          abrirFicha({ sesion, cine, pelicula });
        }}
        className={`group relative block min-w-[72px] rounded-xl border backdrop-blur px-3 py-2 transition-all duration-200
        ${
          sesion.disponible
            ? tema === "oscuro"
              ? "border-white/10 bg-white/[0.03] hover:bg-amber-500/15 hover:border-amber-400/40 hover:-translate-y-1 hover:shadow-lg hover:shadow-amber-500/10"
              : "border-zinc-200 bg-zinc-50 hover:bg-amber-50 hover:border-amber-400/60 hover:-translate-y-1 hover:shadow-lg hover:shadow-amber-500/10"
            : tema === "oscuro"
              ? "opacity-40 pointer-events-none border-zinc-700 bg-zinc-900"
              : "opacity-40 pointer-events-none border-zinc-300 bg-zinc-100"
        }`}
      >
        {/* Indicador de sesión inminente */}
        {esProxima && (
          <span className="absolute -top-1.5 -right-1.5 flex h-3 w-3">
            <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-amber-400 opacity-75"></span>
            <span className="relative inline-flex rounded-full h-3 w-3 bg-amber-500"></span>
          </span>
        )}

        <div className="text-center">
          <div
            className={`font-black text-base tracking-wide transition-colors ${
              tema === "oscuro"
                ? "text-white group-hover:text-amber-300"
                : "text-zinc-900 group-hover:text-amber-600"
            }`}
          >
            {sesion.hora}
          </div>

          <div className="mt-1 flex justify-center">
            <FormatoBadge formato={sesion.formato} tema={tema} />
          </div>
        </div>
      </a>

      {/* Tooltip individual aislado */}
      {mostrarTooltip && tarifasInfo.length > 0 && (
        <div
          className={`absolute bottom-full left-1/2 -translate-x-1/2 mb-2 z-50 w-44 p-3 rounded-xl shadow-2xl border text-xs animate-in fade-in zoom-in-95 duration-150
          ${
            tema === "oscuro"
              ? "bg-zinc-950 border-zinc-800 text-zinc-200 shadow-black"
              : "bg-white border-zinc-200 text-zinc-800 shadow-zinc-300"
          }`}
        >
          <div className="font-black text-amber-500 mb-1.5 border-b pb-1 border-zinc-800/50">
            Tarifas Previstas
          </div>
          <div className="space-y-1">
            {tarifasInfo.map(([etiqueta, precio]) => (
              <div key={etiqueta} className="flex justify-between gap-2">
                <span className="text-zinc-500">{etiqueta}</span>
                <span className="font-bold">{precio.toFixed(2)}€</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function TarjetaPelicula({
  pelicula,
  sesiones,
  tema,
  cineNombre,
  cine,
}: {
  pelicula: PeliculaEnriquecida;
  sesiones: Sesion[];
  tema: Tema;
  cineNombre: string;
  cine: CartelEnriquecido["cine"];
}) {
  return (
    <div
      className={`
      group
      rounded-2xl
      overflow-visible

      border

      transition-all
      duration-300

      hover:-translate-y-1
      hover:shadow-2xl

      ${
        tema === "oscuro"
          ? `
          bg-gradient-to-br
          from-zinc-900/95
          via-zinc-900
          to-black
          border-white/5
          hover:border-amber-500/30
          hover:shadow-black/40
          `
          : `
          bg-gradient-to-br
          from-white
          via-zinc-50
          to-zinc-100
          border-zinc-200
          hover:border-amber-400/50
          hover:shadow-zinc-300/50
          `
      }`}
    >
      <div className="p-5 flex gap-5">
        <div
          className={`
          w-24
          h-36
          rounded-xl
          overflow-hidden
          flex-shrink-0
          shadow-lg
          ${tema === "oscuro" ? "bg-zinc-800" : "bg-zinc-200"}
          `}
        >
          <Poster
              src={pelicula.poster}
              alt={pelicula.titulo}
              loading="lazy"
              decoding="async"
              className="
              w-full
              h-full
              object-cover
              transition-transform
              duration-500
              group-hover:scale-105
              "
            alternativa={
              <div className="w-full h-full flex items-center justify-center">
                <Film
                  size={30}
                  className={
                    tema === "oscuro" ? "text-zinc-600" : "text-zinc-400"
            }
          />
            </div>
            }
          />
        </div>

        <div className="flex-1">
          <h3
            className={`
            text-xl
            font-black
            leading-tight
            mb-3
            ${tema === "oscuro" ? "text-white" : "text-zinc-900"}
            `}
          >
            {decodificarEntidadesHtml(pelicula.titulo)}
          </h3>

          <div className="flex flex-wrap gap-2 mb-4">
            {pelicula.genero && (
              <span
                className={`text-xs px-3 py-1 rounded-full ${
                  tema === "oscuro"
                    ? "bg-zinc-800 text-zinc-300"
                    : "bg-zinc-200 text-zinc-600"
                }`}
              >
                {pelicula.genero}
              </span>
            )}

            {pelicula.duracion && (
              <span
                className={`text-xs px-3 py-1 rounded-full ${
                  tema === "oscuro"
                    ? "bg-zinc-800 text-zinc-300"
                    : "bg-zinc-200 text-zinc-600"
                }`}
              >
                {pelicula.duracion} min
              </span>
            )}

            {pelicula.clasificacion && (
              <span
                className={`text-xs px-3 py-1 rounded-full ${
                  tema === "oscuro"
                    ? "bg-zinc-800 text-zinc-300"
                    : "bg-zinc-200 text-zinc-600"
                }`}
              >
                {pelicula.clasificacion}
              </span>
            )}
          </div>

          <div className="mt-5 flex flex-wrap gap-2">
            {sesiones.map((s) => (
              <SesionBtn
                key={s.id}
                sesion={s}
                tema={tema}
                cineNombre={cineNombre}
                cine={cine}
                pelicula={pelicula}
              />
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

// ─── Dropdown selector de cine ────────────────────────────────────────────────

function SelectorCine({
  carteles,
  cineSeleccionado,
  onChange,
  ubicacionUsuario,
  tema,
}: {
  carteles: CartelEnriquecido[];
  cineSeleccionado: string;
  onChange: (id: string) => void;
  ubicacionUsuario: Coords | null;
  tema: Tema;
}) {
  const [abierto, setAbierto] = useState(false);
  const ref = useRef<HTMLDivElement>(null);

  const cartelesOrdenados = useMemo(() => {
    if (!ubicacionUsuario) return carteles;

    return [...carteles].sort((a, b) => {
      const coordA = COORDENADAS_CINE[a.cine.id];
      const coordB = COORDENADAS_CINE[b.cine.id];

      if (!coordA || !coordB) return 0;

      return (
        distanciaKm(ubicacionUsuario, coordA) -
        distanciaKm(ubicacionUsuario, coordB)
      );
    });
  }, [carteles, ubicacionUsuario]);

  const cineActual =
    cartelesOrdenados.find((c) => c.cine.id === cineSeleccionado) ??
    cartelesOrdenados[0];

  useEffect(() => {
    function handleClick(e: MouseEvent) {
      if (ref.current && !ref.current.contains(e.target as Node)) {
        setAbierto(false);
      }
    }

    document.addEventListener("mousedown", handleClick);

    return () => document.removeEventListener("mousedown", handleClick);
  }, []);

  return (
    <div ref={ref} className="relative mb-6">
      <button
        onClick={() => setAbierto(!abierto)}
        className={`
        w-full

        rounded-2xl

        border

        backdrop-blur-xl

        px-5
        py-4

        transition-all
        duration-300

        ${
          tema === "oscuro"
            ? `
            border-white/10
            bg-gradient-to-br
            from-zinc-900/90
            to-black
            hover:border-amber-500/40
            hover:shadow-xl
            hover:shadow-black/40
            `
            : `
            border-zinc-200
            bg-gradient-to-br
            from-white
            to-zinc-50
            hover:border-amber-500/50
            hover:shadow-xl
            hover:shadow-zinc-300/40
            `
        }`}
      >
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-4">
            <div
              className={`
              w-12
              h-12

              rounded-xl

              border

              flex
              items-center
              justify-center
              ${
                tema === "oscuro"
                  ? "bg-amber-500/15 border-amber-400/30"
                  : "bg-amber-100 border-amber-300"
              }
              `}
            >
              <Ticket
                size={18}
                className={
                  tema === "oscuro" ? "text-amber-400" : "text-amber-600"
                }
              />
            </div>

            <div className="text-left">
              <div
                className={`font-bold text-lg ${
                  tema === "oscuro" ? "text-white" : "text-zinc-900"
                }`}
              >
                {cineActual?.cine.nombre}
              </div>

              <div className="text-sm text-zinc-500 mt-1">
                {cineActual?.cine.direccion}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-3">
            {ubicacionUsuario &&
              cineActual &&
              COORDENADAS_CINE[cineActual.cine.id] && (
                <div
                  className={`
                  rounded-full
                  ${ES_APP ? "whitespace-nowrap" : ""}

                  border

                  px-3
                  py-1

                  text-xs
                  font-semibold
                  ${
                    tema === "oscuro"
                      ? "bg-blue-500/15 border-blue-400/20 text-blue-300"
                      : "bg-blue-50 border-blue-200 text-blue-700"
                  }
                  `}
                >
                  {formatearDistancia(
                    distanciaKm(
                      ubicacionUsuario,
                      COORDENADAS_CINE[cineActual.cine.id],
                    ),
                  )}
                </div>
              )}

            <ChevronDown
              size={20}
              className={`transition-transform duration-300 ${
                tema === "oscuro" ? "text-zinc-400" : "text-zinc-500"
              } ${abierto ? "rotate-180" : ""}`}
            />
          </div>
        </div>
      </button>

      {abierto && (
        <div
          className={`
          absolute

          left-0
          right-0
          top-full

          mt-3

          rounded-2xl

          border

          backdrop-blur-2xl

          shadow-2xl

          overflow-hidden

          z-50
          ${
            tema === "oscuro"
              ? "border-white/10 bg-zinc-900/95"
              : "border-zinc-200 bg-white/95"
          }
          `}
        >
          {cartelesOrdenados.map((cartel) => {
            const activo = cartel.cine.id === cineSeleccionado;

            const coord = COORDENADAS_CINE[cartel.cine.id];

            const distancia =
              ubicacionUsuario && coord
                ? distanciaKm(ubicacionUsuario, coord)
                : null;

            return (
              <button
                key={cartel.cine.id}
                onClick={() => {
                  onChange(cartel.cine.id);
                  setAbierto(false);
                }}
                className={`
                w-full

                px-5
                py-4

                flex
                items-center
                justify-between

                transition-all

                ${
                  activo
                    ? "bg-amber-500/10"
                    : tema === "oscuro"
                      ? "hover:bg-white/5"
                      : "hover:bg-zinc-100"
                }
                `}
              >
                <div>
                  <div
                    className={`
                    font-semibold

                    ${
                      activo
                        ? tema === "oscuro"
                          ? "text-amber-300"
                          : "text-amber-600"
                        : tema === "oscuro"
                          ? "text-white"
                          : "text-zinc-900"
                    }
                    `}
                  >
                    {cartel.cine.nombre}
                  </div>

                  <div className="text-sm text-zinc-500 mt-1">
                    {cartel.cine.direccion}
                  </div>
                </div>

                <div className="text-right">
                  {distancia !== null && (
                    <div
                      className={`text-sm font-semibold ${
                        tema === "oscuro" ? "text-blue-300" : "text-blue-600"
                      }`}
                    >
                      {formatearDistancia(distancia)}
                    </div>
                  )}

                  <div className="text-xs text-zinc-500 mt-1">
                    {cartel.peliculas.length} películas
                  </div>
                </div>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── Vista por CINE ───────────────────────────────────────────────────────────

function VistaPorCine({
  carteles,
  cineSeleccionado,
  onCambiarCine,
  onAbrirPelicula,
  tituloDe,
  favoritos,
  filtrado,
  ubicacionUsuario,
  tema,
}: {
  carteles: CartelEnriquecido[];
  cineSeleccionado: string;
  onCambiarCine: (id: string) => void;
  onAbrirPelicula: (pelicula: PeliculaEnriquecida) => void;
  /** Título para mostrar en la app (el mejor escrito de todos los cines) */
  tituloDe: (pelicula: PeliculaEnriquecida) => string;
  favoritos: Set<string>;
  filtrado: boolean;
  ubicacionUsuario: Coords | null;
  tema: Tema;
}) {
  const cartel =
    carteles.find((c) => c.cine.id === cineSeleccionado) ?? carteles[0];
  if (!cartel) return null;

  return (
    <div>
      {ES_APP ? (
        <div className="mb-6">
          <SelectorCines
            cines={carteles.map((c) => ({ cine: c.cine, peliculas: c.peliculas.length }))}
            elegido={cartel.cine}
            favoritos={favoritos}
            distancia={(id) =>
              ubicacionUsuario && COORDENADAS_CINE[id]
                ? formatearDistancia(distanciaKm(ubicacionUsuario, COORDENADAS_CINE[id]))
                : null
            }
            onElegir={onCambiarCine}
            onAlternarFavorito={(id) => {
              // Se queda a la vista el mismo cine aunque cambie el orden
              onCambiarCine(cartel.cine.id);
              alternarFavorito(id);
            }}
            tema={tema}
          />
        </div>
      ) : (
        <SelectorCine
          carteles={carteles}
          cineSeleccionado={cartel.cine.id}
          onChange={onCambiarCine}
          ubicacionUsuario={ubicacionUsuario}
          tema={tema}
        />
      )}
      {!cartel.error && (
        <p
          className={`-mt-3 mb-4 px-1 text-xs ${
            esAntiguo(cartel.actualizado_en)
              ? tema === "oscuro"
                ? "text-amber-400"
                : "text-amber-700"
              : "text-zinc-500"
          }`}
        >
          Actualizado {haceCuanto(cartel.actualizado_en)}
          {esAntiguo(cartel.actualizado_en) && " · puede haber cambios"}
        </p>
      )}
      <div
        className={
          !ES_APP
            ? "grid gap-3"
            : `divide-y ${tema === "oscuro" ? "divide-white/10" : "divide-zinc-200"}`
        }
      >
        {cartel.peliculas.length > 0 ? (
          cartel.peliculas.map((e) => ES_APP ? (
            <FilaPelicula
              key={e.pelicula.id}
              pelicula={e.pelicula}
              titulo={tituloDe(e.pelicula)}
              sesiones={e.sesiones}
              cine={cartel.cine}
              tema={tema}
              onAbrir={() => onAbrirPelicula(e.pelicula)}
            />
          ) : (
            <TarjetaPelicula
              key={e.pelicula.id}
              pelicula={e.pelicula}
              sesiones={e.sesiones}
              tema={tema}
              cineNombre={cartel.cine.nombre}
              cine={cartel.cine}
            />
          ))
        ) : (
          <div
            className={`text-center py-10 text-sm border rounded-xl ${
              tema === "oscuro"
                ? "text-zinc-600 border-zinc-800"
                : "text-zinc-400 border-zinc-200"
            }`}
          >
            {cartel.error ? (
              <>
                Ahora mismo no tenemos los horarios de este cine.
                <a
                  href={cartel.cine.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`mt-2 block font-semibold underline underline-offset-2 ${
                    tema === "oscuro" ? "text-amber-400" : "text-amber-700"
                  }`}
                >
                  Verlos en su web
                </a>
              </>
            ) : (
              filtrado
                ? "No hay sesiones con estos filtros"
                : "No quedan sesiones este día"
            )}
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Vista por PELÍCULA ───────────────────

/** Junta la misma película de todos los cines, de más a menos sesiones */
function agruparPeliculas(
  carteles: CartelEnriquecido[],
  ubicacionUsuario: Coords | null,
) {
  const mapa = new Map<
    string,
    {
      pelicula: PeliculaEnriquecida;
      cines: { cine: CartelEnriquecido["cine"]; sesiones: Sesion[] }[];
      // Unión de los géneros que da cada cine para esta película
      generos: Set<Genero>;
    }
  >();

  for (const cartel of carteles) {
    for (const entry of cartel.peliculas) {
      // Si el título normaliza a una cadena vacía (caso extremo), usamos un
      // fallback para no perder nunca sesiones por descartar la entrada.
      const clave =
        normalizarTitulo(entry.pelicula.titulo) ||
        entry.pelicula.titulo.trim().toLowerCase() ||
        entry.pelicula.id;

      const peliculaDecodificada: PeliculaEnriquecida = {
        ...entry.pelicula,
        titulo: decodificarEntidadesHtml(entry.pelicula.titulo),
      };

      if (!mapa.has(clave)) {
        mapa.set(clave, {
          pelicula: peliculaDecodificada,
          cines: [],
          generos: new Set(),
        });
      }

      const grupo = mapa.get(clave)!;
      generosDe(entry.pelicula.genero).forEach((g) => grupo.generos.add(g));
      grupo.pelicula = elegirMejorPelicula(
        grupo.pelicula,
        peliculaDecodificada,
      );

      const cineExistente = grupo.cines.find(
        (c) => c.cine.id === cartel.cine.id,
      );

      // ✅ Evita duplicar el mismo cine si la API lo devuelve fragmentado,
      // pero sin perder ninguna sesión (deduplicado solo por id exacto)
      if (cineExistente) {
        const idsExistentes = new Set(
          cineExistente.sesiones.map((s) => s.id),
        );
        for (const sesion of entry.sesiones) {
          if (!idsExistentes.has(sesion.id)) {
            cineExistente.sesiones.push(sesion);
            idsExistentes.add(sesion.id);
          }
        }
      } else {
        grupo.cines.push({
          cine: cartel.cine,
          sesiones: [...entry.sesiones],
        });
      }
    }
  }

  // ─── Segunda pasada: fusionar variantes cuando el título normalizado de
  // una está completamente contenido en el de la otra (ej. "STAR WARS: THE
  // MANDALORIAN AND GROGU" vs "THE MANDALORIAN AND GROGU"). Solo aplica si
  // el título más corto supera UMBRAL_CONTENCION, para no mezclar por error
  // películas distintas con nombres cortos.
  const claves = Array.from(mapa.keys());
  for (let i = 0; i < claves.length; i++) {
    const claveA = claves[i];
    if (!mapa.has(claveA)) continue;

    for (let j = i + 1; j < claves.length; j++) {
      const claveB = claves[j];
      if (!mapa.has(claveB)) continue;

      const [corta, larga] =
        claveA.length <= claveB.length ? [claveA, claveB] : [claveB, claveA];

      const grupoA = mapa.get(claveA)!;
      const grupoB = mapa.get(claveB)!;

      if (
        !esMismaPelicula(
          corta,
          larga,
          grupoA.pelicula.duracion,
          grupoB.pelicula.duracion,
        )
      ) {
        continue;
      }

      grupoA.pelicula = elegirMejorPelicula(grupoA.pelicula, grupoB.pelicula);
      grupoA.cines = fusionarListasDeCines(grupoA.cines, grupoB.cines);
      grupoB.generos.forEach((g) => grupoA.generos.add(g));

      mapa.delete(claveB);
    }
  }

  const agrupadas = Array.from(mapa.values());

  if (ubicacionUsuario) {
    for (const p of agrupadas) {
      p.cines.sort((a, b) => {
        const coordA = COORDENADAS_CINE[a.cine.id];
        const coordB = COORDENADAS_CINE[b.cine.id];
        if (!coordA || !coordB) return 0;
        return (
          distanciaKm(ubicacionUsuario, coordA) -
          distanciaKm(ubicacionUsuario, coordB)
        );
      });
    }
  }

  return agrupadas.sort((a, b) => {
    const sesionesA = a.cines.reduce((acc, c) => acc + c.sesiones.length, 0);
    const sesionesB = b.cines.reduce((acc, c) => acc + c.sesiones.length, 0);
    return sesionesB - sesionesA;
  });
}

function filtrarPeliculas<
  T extends { pelicula: { titulo: string }; generos: Set<Genero> },
>(agrupadas: T[], busqueda: string, genero: Genero | null): T[] {
  const buscado = normalizarTitulo(busqueda);
  return agrupadas.filter(
    (p) =>
      (!busqueda || normalizarTitulo(p.pelicula.titulo).includes(buscado)) &&
      (!genero || p.generos.has(genero)),
  );
}

function VistaPorPelicula({
  carteles,
  busqueda,
  ubicacionUsuario,
  tema,
}: {
  carteles: CartelEnriquecido[];
  busqueda: string;
  ubicacionUsuario: Coords | null;
  tema: Tema;
}) {
  // Estado para controlar qué película se está viendo en detalle
  const [peliculaSeleccionada, setPeliculaSeleccionada] = useState<
    string | null
  >(null);

  // Resetear la selección si el usuario realiza una nueva búsqueda global
  useEffect(() => {
    setPeliculaSeleccionada(null);
  }, [busqueda]);

  const agrupadas = useMemo(
    () => agruparPeliculas(carteles, ubicacionUsuario),
    [carteles, ubicacionUsuario],
  );
  const peliculasAgrupadas = useMemo(
    () => filtrarPeliculas(agrupadas, busqueda, null),
    [agrupadas, busqueda],
  );

  // Si hay una película seleccionada, renderizamos su vista detallada
  const pDetalle = peliculasAgrupadas.find(
    (p) => p.pelicula.titulo === peliculaSeleccionada,
  );

  if (peliculaSeleccionada && pDetalle) {
    const { pelicula, cines } = pDetalle;
    return (
      <div className="space-y-4 animate-in fade-in duration-200">
        <button
          onClick={() => setPeliculaSeleccionada(null)}
          className={`inline-flex items-center gap-2 text-xs font-semibold transition-colors px-3 py-1.5 rounded-lg border ${
            tema === "oscuro"
              ? "text-amber-400 hover:text-amber-300 bg-zinc-900/60 border-zinc-800"
              : "text-amber-600 hover:text-amber-700 bg-zinc-100 border-zinc-200"
          }`}
        >
          <ArrowLeft size={14} /> Volver a la cartelera
        </button>

        <div
          className={`rounded-xl overflow-visible border ${
            tema === "oscuro"
              ? "bg-zinc-900 border-zinc-800"
              : "bg-white border-zinc-200"
          }`}
        >
          {/* Cabecera del detalle */}
          <div
            className={`p-4 sm:p-5 flex flex-col sm:flex-row gap-4 border-b ${
              tema === "oscuro"
                ? "border-zinc-800 bg-zinc-900/40"
                : "border-zinc-200 bg-zinc-50"
            }`}
          >
            <div
              className={`w-24 h-36 mx-auto sm:mx-0 flex-shrink-0 rounded-xl flex items-center justify-center border overflow-hidden shadow-md ${
                tema === "oscuro"
                  ? "bg-zinc-800 border-zinc-700"
                  : "bg-zinc-200 border-zinc-300"
              }`}
            >
              <Poster
                  src={pelicula.poster}
                  alt={pelicula.titulo}
                  className="w-full h-full object-cover"
                alternativa={
                  <Film
                    size={24}
                    className={
                      tema === "oscuro" ? "text-zinc-600" : "text-zinc-400"
                }
              />
                }
              />
            </div>
            <div className="flex-1 min-w-0 text-center sm:text-left flex flex-col justify-center">
              <h2
                className={`font-black text-xl leading-tight mb-2 ${
                  tema === "oscuro" ? "text-white" : "text-zinc-900"
                }`}
              >
                {pelicula.titulo}
              </h2>
              <div
                className={`flex flex-wrap items-center justify-center sm:justify-start gap-x-2 gap-y-1 text-xs ${
                  tema === "oscuro" ? "text-zinc-400" : "text-zinc-500"
                }`}
              >
                {pelicula.genero && (
                  <span
                    className={`px-2 py-0.5 rounded-full ${
                      tema === "oscuro" ? "bg-zinc-800" : "bg-zinc-200"
                    }`}
                  >
                    {pelicula.genero}
                  </span>
                )}
                {pelicula.duracion && (
                  <span
                    className={`flex items-center gap-1 px-2 py-0.5 rounded-full ${
                      tema === "oscuro" ? "bg-zinc-800" : "bg-zinc-200"
                    }`}
                  >
                    <Clock size={11} /> {pelicula.duracion} min
                  </span>
                )}
                {pelicula.clasificacion && (
                  <span
                    className={`border px-1.5 py-0.5 rounded ${
                      tema === "oscuro"
                        ? "bg-zinc-800 border-zinc-700 text-zinc-300"
                        : "bg-zinc-200 border-zinc-300 text-zinc-600"
                    }`}
                  >
                    {pelicula.clasificacion}
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Desglose por cines y horarios */}
          <div
            className={`divide-y ${
              tema === "oscuro" ? "divide-zinc-800/60" : "divide-zinc-200"
            }`}
          >
            {cines.map(({ cine, sesiones }) => {
              const coordCine = COORDENADAS_CINE[cine.id];
              const distancia =
                ubicacionUsuario && coordCine
                  ? distanciaKm(ubicacionUsuario, coordCine)
                  : null;
              return (
                <div
                  key={cine.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-start gap-3"
                >
                  <div className="flex-shrink-0 sm:w-40">
                    <p
                      className={`text-xs font-bold leading-tight ${
                        tema === "oscuro" ? "text-zinc-200" : "text-zinc-700"
                      }`}
                    >
                      {cine.nombre}
                    </p>
                    <p className="text-[10px] text-zinc-500 flex items-center gap-1 mt-0.5">
                      <MapPin size={9} />{" "}
                      <span className="truncate">{cine.ciudad}</span>
                    </p>
                    {esAntiguo(sesiones[0]?.actualizado_en) && (
                      <p
                        className={`text-[10px] mt-0.5 ${
                          tema === "oscuro" ? "text-amber-400" : "text-amber-700"
                        }`}
                      >
                        Actualizado {haceCuanto(sesiones[0].actualizado_en)}
                      </p>
                    )}
                    {distancia !== null && (
                      <p
                        className={`text-[10px] font-semibold flex items-center gap-1 mt-1 ${
                          tema === "oscuro" ? "text-blue-400" : "text-blue-600"
                        }`}
                      >
                        <Navigation size={8} />
                        {formatearDistancia(distancia)}
                      </p>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-2">
                    {sesiones.map((s) => (
                      <SesionBtn
                        key={s.id}
                        sesion={s}
                        tema={tema}
                        cineNombre={cine.nombre}
                        cine={cine}
                        pelicula={pelicula}
                      />
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    );
  }

  if (peliculasAgrupadas.length === 0) {
    return (
      <div className="text-center py-16 text-zinc-600">
        <Film size={32} className="mx-auto mb-3 opacity-30" />
        <p>
          No se encontraron películas{busqueda ? ` para "${busqueda}"` : ""}
        </p>
      </div>
    );
  }

  // Vista principal: Cuadrícula de pósters ordenados por mayor volumen de sesiones
  return (
    <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-6 animate-in fade-in duration-300">
      {peliculasAgrupadas.map(({ pelicula, cines }) => {
        const totalSesiones = cines.reduce(
          (acc, c) => acc + c.sesiones.length,
          0,
        );

        return (
          <button
            key={pelicula.titulo}
            onClick={() => setPeliculaSeleccionada(pelicula.titulo)}
            className="group text-left"
          >
            <div
              className={`h-full overflow-hidden rounded-2xl backdrop-blur-md border transition-all duration-200 hover:shadow-2xl hover:-translate-y-2 ${
                tema === "oscuro"
                  ? "bg-zinc-900/40 border-white/10 hover:bg-zinc-800/60 hover:border-amber-400/30 hover:shadow-black/50"
                  : "bg-white border-zinc-200 hover:bg-zinc-50 hover:border-amber-400/40 hover:shadow-zinc-300/50"
              }`}
            >
              {/* Poster */}
              <div className="relative aspect-[2/3] overflow-hidden">
                <Poster
                    src={pelicula.poster}
                    alt={pelicula.titulo}
                    loading="lazy"
                    decoding="async"
                    className="
                      h-full
                      w-full
                      object-cover
                      transition-all
                      duration-700
                      group-hover:scale-110
                    "
                  alternativa={
                    <div
                      className={`flex h-full items-center justify-center ${
                        tema === "oscuro" ? "bg-zinc-800" : "bg-zinc-200"
                      }`}
                    >
                      <Film
                        size={36}
                        className={
                          tema === "oscuro" ? "text-zinc-600" : "text-zinc-400"
                  }
                />
                  </div>
                  }
                />

                {/* Oscurecer parte inferior */}
                <div className="absolute inset-0 bg-gradient-to-t from-black via-transparent to-transparent" />

                {/* Sesiones */}
                <div
                  className="
                    absolute
                    bottom-3
                    right-3
                    rounded-full
                    bg-black/80
                    backdrop-blur
                    border
                    border-white/10
                    px-3
                    py-1
                    text-xs
                    font-bold
                    text-white
                  "
                >
                  {totalSesiones} sesiones
                </div>
              </div>

              {/* Información */}
              <div className="flex flex-col gap-2 p-4">
                <h3
                  className={`line-clamp-2 text-base font-black leading-tight transition-colors ${
                    tema === "oscuro"
                      ? "text-white group-hover:text-amber-300"
                      : "text-zinc-900 group-hover:text-amber-600"
                  }`}
                >
                  {pelicula.titulo}
                </h3>

                {/* Género en su propia línea para que respire */}
                <span
                  className={`truncate text-sm ${
                    tema === "oscuro" ? "text-zinc-400" : "text-zinc-500"
                  }`}
                >
                  {pelicula.genero ?? "Sin género"}
                </span>

                {/* Footer de la tarjeta: Duración y Cines alineados */}
                <div className="mt-1 flex items-center justify-between text-xs font-medium">
                  <div className="flex items-center gap-1.5 text-zinc-500">
                    {pelicula.duracion && (
                      <>
                        <Clock size={13} />
                        <span>{pelicula.duracion} min</span>
                      </>
                    )}
                  </div>

                  <span
                    className={`flex items-center gap-1 px-2 py-1 rounded-md ${
                      tema === "oscuro"
                        ? "text-amber-400/90 bg-amber-400/10"
                        : "text-amber-600 bg-amber-50"
                    }`}
                  >
                    <MapPin size={11} />
                    {cines.length} cine{cines.length !== 1 ? "s" : ""}
                  </span>
                </div>
              </div>
            </div>
          </button>
        );
      })}
    </div>
  );
}
// ─── Página principal ─────────────────────────────────────────────────────────

type Vista = "cine" | "pelicula" | "estrenos"; // estrenos: solo en la app

// Cartelera de hoy incluida en la página al compilar (null en la app)
interface DatosIniciales {
  fecha: string;
  cines: CartelEnriquecido[];
}

export default function Cartelera({
  datosIniciales,
}: {
  datosIniciales: DatosIniciales | null;
}) {
  // Hora actual, renovada cada minuto. Empieza en null para que la primera
  // pintada coincida con el HTML generado al compilar.
  const [ahora, setAhora] = useState<string | null>(null);
  useEffect(() => {
    const actualizar = () => setAhora(`${fechaISO()} ${horaActual()}`);
    actualizar();
    const intervalo = setInterval(actualizar, 60_000);
    return () => clearInterval(intervalo);
  }, []);

  // Los 7 días disponibles (hoy + 6 siguientes). Se recalculan al cambiar de
  // día: Android puede tener la app abierta en segundo plano desde ayer
  const hoy = ahora?.slice(0, 10) ?? null;
  const FECHAS_DISPONIBLES = useMemo(() => proximosDias(DIAS_CARTELERA), [hoy]);

  const [cartelesPorFecha, setCartelesPorFecha] = useState<
    Record<string, CartelEnriquecido[]>
  >(() =>
    datosIniciales ? { [datosIniciales.fecha]: datosIniciales.cines } : {},
  );
  const [fechaSeleccionada, setFechaSeleccionada] = useState<string>(
    FECHAS_DISPONIBLES[0],
  );
  const [fechasCargadas, setFechasCargadas] = useState<Set<string>>(
    () => new Set(datosIniciales ? [datosIniciales.fecha] : []),
  );
  const [scrapeando, setScrapeando] = useState(false);
  const [busqueda, setBusqueda] = useState("");
  // Por qué no se ha podido cargar cada día (si está vacío, todo va bien)
  const [errores, setErrores] = useState<Record<string, string>>({});
  const error = errores[fechaSeleccionada] ?? null;
  // Nada que enseñar todavía, ni descargado ni guardado
  const sinDatos = !cartelesPorFecha[fechaSeleccionada];
  const cargando = sinDatos && !error;

  // Los carteles que se muestran son los de la fecha seleccionada, sin las
  // sesiones que ya han empezado
  const carteles: CartelEnriquecido[] = useMemo(() => {
    const delDia = cartelesPorFecha[fechaSeleccionada];
    if (!delDia) return SIN_CARTELES;
    if (!ahora) return delDia;
    return delDia.map((cartel) => ({
      ...cartel,
      peliculas: cartel.peliculas
        .map((p) => ({
          ...p,
          sesiones: p.sesiones.filter(
            (s) => momentoSesion(s.fecha, s.hora) >= ahora,
          ),
        }))
        .filter((p) => p.sesiones.length > 0),
    }));
  }, [cartelesPorFecha, fechaSeleccionada, ahora]);

  // Vista por defecto al entrar es "pelicula" (la nueva cartelera visual)
  const [vista, setVista] = useState<Vista>("pelicula");
  const [cineSeleccionado, setCineSeleccionado] = useState(
    datosIniciales?.cines[0]?.cine.id ?? "",
  );

  // ─── Tema claro/oscuro ────────────────────────────────────────────────────
  const [tema, setTema] = useState<Tema>("oscuro");

  // App: el tema sigue siempre al del dispositivo (y cambia si se cambia).
  // Web: se respeta la preferencia guardada o, si no hay, la del sistema.
  useEffect(() => {
    const consulta = window.matchMedia?.("(prefers-color-scheme: light)");
    if (ES_APP) {
      if (!consulta) return;
      const aplicar = () => setTema(consulta.matches ? "claro" : "oscuro");
      aplicar();
      consulta.addEventListener?.("change", aplicar);
      return () => consulta.removeEventListener?.("change", aplicar);
    }
    const guardado = localStorage.getItem("cinevalencia-tema");
    if (guardado === "claro" || guardado === "oscuro") {
      setTema(guardado);
    } else if (consulta?.matches) {
      setTema("claro");
    }
  }, []);

  function alternarTema() {
    setTema((t) => {
      const nuevo = t === "oscuro" ? "claro" : "oscuro";
      localStorage.setItem("cinevalencia-tema", nuevo);
      return nuevo;
    });
  }

  const esOscuro = tema === "oscuro";

  // "Mi cine" (solo app): ficha de sesión, panel y formulario de entrada
  const [fichaAbierta, setFichaAbierta] = useState<FichaSesion | null>(null);
  const [panelMiCine, setPanelMiCine] = useState(false);
  const [formulario, setFormulario] = useState<Partial<EntradaCine> | null>(
    null,
  );

  const actualizacion = useActualizacionDisponible();

  const { deseos, favoritos: listaFavoritos } = useMiCine();
  useEffect(() => {
    if (ES_APP) sincronizarDeseos(deseos, URL_DATOS);
  }, [deseos]);
  const [avisoCerrado, setAvisoCerrado] = useState(false);

  const {
    coords: ubicacionUsuario,
    estado: estadoUbicacion,
    pedirUbicacion,
  } = useUbicacionUsuario();

  // Cuando obtenemos la ubicación por primera vez, seleccionamos automáticamente
  // el cine más cercano. Si el usuario elige otro cine después a mano, no lo pisamos.
  const autoSeleccionadoRef = useRef(false);
  useEffect(() => {
    if (ES_APP || !ubicacionUsuario || carteles.length === 0) return;
    if (autoSeleccionadoRef.current) return;

    let masCercano: string | null = null;
    let distanciaMin = Infinity;
    for (const cartel of carteles) {
      const coordCine = COORDENADAS_CINE[cartel.cine.id];
      if (!coordCine) continue;
      const d = distanciaKm(ubicacionUsuario, coordCine);
      if (d < distanciaMin) {
        distanciaMin = d;
        masCercano = cartel.cine.id;
      }
    }

    if (masCercano) {
      setCineSeleccionado(masCercano);
      autoSeleccionadoRef.current = true;
    }
  }, [ubicacionUsuario, carteles]);

  function mostrarDia(fecha: string, cines: CarteleraDia["cines"]) {
    // Los cines sin sesiones ese día no se listan; los que han fallado sí, para
    // poder decir que faltan sus horarios
    const conDatos = cines.filter((c) => c.peliculas.length > 0 || c.error);
    if (conDatos.length === 0) return;
    setCartelesPorFecha((prev) => ({ ...prev, [fecha]: conDatos }));
    // En la app, hasta que se elija uno, se abre el primero de la lista
    if (!ES_APP) setCineSeleccionado((actual) => actual || conDatos[0].cine.id);
  }

  /**
   * Carga un día: primero enseña lo que haya guardado en el dispositivo y
   * después lo actualiza desde internet.
   */
  async function cargarDatosFecha(fecha: string, forzar = false) {
    if (!forzar && fechasCargadas.has(fecha)) return;
    setErrores(({ [fecha]: _, ...resto }) => resto);

    let hayDatos = !!cartelesPorFecha[fecha];
    if (!hayDatos) {
      const guardada = await leerGuardada(URL_DATOS, fecha);
      if (guardada) {
        mostrarDia(fecha, guardada.cines);
        hayDatos = true;
      }
    }

    const fallo = (mensaje: string) =>
      setErrores((prev) => ({ ...prev, [fecha]: mensaje }));
    try {
      // Al forzar ("Actualizar") nos saltamos la caché del navegador
      const datos = await descargarDia(URL_DATOS, fecha, forzar);
      if (!datos?.cines.some((c) => c.peliculas.length > 0)) {
        if (!hayDatos) fallo("Todavía no hay cartelera para este día");
        return;
      }
      mostrarDia(fecha, datos.cines);
      setFechasCargadas((prev) => new Set([...prev, fecha]));
    } catch {
      fallo(
        hayDatos
          ? "Sin conexión: ves la última cartelera guardada y puede haber cambios"
          : "No se ha podido descargar la cartelera. Comprueba tu conexión",
      );
    }
  }

  /** Recarga forzada de la fecha actual */
  async function lanzarScraper() {
    setScrapeando(true);
    await cargarDatosFecha(fechaSeleccionada, true);
    setScrapeando(false);
  }

  /** Cuando el usuario cambia de fecha, cargamos si hace falta */
  function seleccionarFecha(fecha: string) {
    setFechaSeleccionada(fecha);
    if (!ES_APP) setBusqueda("");
    if (!fechasCargadas.has(fecha)) {
      cargarDatosFecha(fecha);
    }
  }

  // Carga inicial y al cambiar de día (con la app abierta desde ayer): si el
  // día elegido ya ha pasado, se vuelve a hoy
  useEffect(() => {
    if (!hoy) return;
    const fecha = fechaSeleccionada < hoy ? hoy : fechaSeleccionada;
    setFechaSeleccionada(fecha);
    cargarDatosFecha(fecha);
    const fechas = proximosDias(DIAS_CARTELERA);
    limpiarGuardadas(URL_DATOS, fechas);
    // App: se guardan también los demás días, para poder verlos sin conexión
    if (!ES_APP) return;
    const espera = setTimeout(async () => {
      try {
        for (const f of fechas) {
          if (f !== fecha) await descargarDia(URL_DATOS, f);
        }
      } catch {
        // Sin conexión: ya se intentará la próxima vez
      }
    }, 3000);
    return () => clearTimeout(espera);
  }, [hoy]);

  // Al volver a la app tras un rato, o al recuperar la conexión, se actualiza
  // el día que se está viendo
  const recargarRef = useRef(() => {});
  recargarRef.current = () => {
    setFechasCargadas(new Set());
    cargarDatosFecha(fechaSeleccionada, true);
  };
  useEffect(() => {
    let ocultaDesde = 0;
    const alCambiar = () => {
      if (document.hidden) {
        ocultaDesde = Date.now();
      } else if (ocultaDesde && Date.now() - ocultaDesde > 30 * 60_000) {
        recargarRef.current();
      }
    };
    const alConectar = () => recargarRef.current();
    document.addEventListener("visibilitychange", alCambiar);
    window.addEventListener("online", alConectar);
    return () => {
      document.removeEventListener("visibilitychange", alCambiar);
      window.removeEventListener("online", alConectar);
    };
  }, []);

  // Título de la fecha seleccionada (largo, para el encabezado de la web)
  const tituloFecha = useMemo(() => {
    const [anyo, mes, dia] = fechaSeleccionada.split("-").map(Number);
    const d = new Date(anyo, mes - 1, dia);
    return d.toLocaleDateString("es-ES", {
      weekday: "long",
      day: "numeric",
      month: "long",
    });
  }, [fechaSeleccionada]);

  const esHoySeleccionado = fechaSeleccionada === FECHAS_DISPONIBLES[0];

  const totalPeliculas = useMemo(
    () =>
      new Set(
        carteles.flatMap((c) => c.peliculas.map((p) => p.pelicula.titulo)),
      ).size,
    [carteles],
  );

  // Filtro por género (app): solo se ofrecen los que hay ese día
  const [generoFiltro, setGeneroFiltro] = useState<Genero | null>(null);
  const generosDelDia = useMemo(() => {
    const presentes = new Set<Genero>();
    for (const c of carteles) {
      for (const p of c.peliculas) generosDe(p.pelicula.genero).forEach((g) => presentes.add(g));
    }
    return GENEROS.filter((g) => presentes.has(g));
  }, [carteles]);

  // ─── Películas (app) ──────────────────────────────────────────────────────
  const deseadas = useMemo(() => new Set(deseos.map((d) => d.clave)), [deseos]);
  const favoritos = useMemo(() => new Set(listaFavoritos), [listaFavoritos]);
  const [filtros, setFiltros] = useState<Filtros>(SIN_FILTROS);
  const [panelFiltros, setPanelFiltros] = useState(false);
  useEffect(() => {
    if (favoritos.size === 0) setFiltros((f) => (f.misCines ? { ...f, misCines: false } : f));
  }, [favoritos]);

  // Cines con sus sesiones ya filtradas: favoritos primero y luego por cercanía
  const cartelesApp = useMemo(() => {
    if (!ES_APP) return SIN_CARTELES;
    const lejania = (id: string) =>
      ubicacionUsuario && COORDENADAS_CINE[id]
        ? distanciaKm(ubicacionUsuario, COORDENADAS_CINE[id])
        : 0;
    return carteles
      .map((cartel) => ({
        ...cartel,
        peliculas: cartel.peliculas
          .map((p) => ({
            ...p,
            sesiones: p.sesiones.filter((s) => pasaFiltros(s, filtros)),
          }))
          .filter((p) => p.sesiones.length > 0),
      }))
      .sort(
        (a, b) =>
          Number(favoritos.has(b.cine.id)) - Number(favoritos.has(a.cine.id)) ||
          lejania(a.cine.id) - lejania(b.cine.id),
      );
  }, [carteles, filtros, favoritos, ubicacionUsuario]);

  const puesto = (id: string) => cartelesApp.findIndex((c) => c.cine.id === id);
  const grupos: GrupoPelicula[] = useMemo(
    () =>
      ES_APP
        ? agruparPeliculas(
            filtros.misCines
              ? cartelesApp.filter((c) => favoritos.has(c.cine.id))
              : cartelesApp,
            null, // ya vienen en orden
          ).map((g) => ({
            ...g,
            pelicula: { ...g.pelicula, titulo: tituloLegible(g.pelicula.titulo) },
            // Un cine puede dar la misma película en dos entradas (normal y 3D)
            cines: [...g.cines]
              .sort((a, b) => puesto(a.cine.id) - puesto(b.cine.id))
              .map((c) => ({
              ...c,
              sesiones: [...c.sesiones].sort((a, b) =>
                momentoSesion(a.fecha, a.hora).localeCompare(
                  momentoSesion(b.fecha, b.hora),
                ),
              ),
            })),
          }))
        : [],
    [cartelesApp, filtros.misCines, favoritos],
  );
  // Al cambiar de día puede no haber nada del género elegido
  const generoActivo =
    generoFiltro && generosDelDia.includes(generoFiltro) ? generoFiltro : null;
  const gruposVisibles = useMemo(
    () => filtrarPeliculas(grupos, busqueda, generoActivo),
    [grupos, busqueda, generoActivo],
  );

  const [buscando, setBuscando] = useState(false);
  const cerrarBusqueda = () => {
    setBuscando(false);
    setBusqueda("");
  };
  useCerrarConAtras(buscando, cerrarBusqueda);

  // Película abierta. Se guarda entera para seguir enseñando su ficha al elegir
  // un día en el que no la ponen
  const [grupoAbierto, setGrupoAbierto] = useState<GrupoPelicula | null>(null);
  // Con fecha de estreno si aún no hay sesiones a la venta
  const [estrenoAbierto, setEstrenoAbierto] = useState<string | null>(null);
  const diaAntesRef = useRef("");
  const abrirPelicula = (grupo: GrupoPelicula | null) => {
    setEstrenoAbierto(null);
    setGrupoAbierto(grupo);
  };
  const alternarLista = ({ pelicula: { titulo, poster } }: GrupoPelicula) => {
    const clave = normalizarTitulo(titulo);
    if (!deseadas.has(clave)) pedirPermisoAvisos();
    alternarDeseo({ clave, titulo, poster });
  };
  const estrenos = useEstrenos(URL_DATOS, ES_APP);
  const buscarGrupo = (titulo: string, duracion?: number) => {
    const clave = normalizarTitulo(titulo);
    return (
      grupos.find((g) => normalizarTitulo(g.pelicula.titulo) === clave) ??
      grupos.find((g) => {
        const otra = normalizarTitulo(g.pelicula.titulo);
        const [corta, larga] =
          clave.length <= otra.length ? [clave, otra] : [otra, clave];
        return esMismaPelicula(corta, larga, duracion, g.pelicula.duracion);
      })
    );
  };
  // En cuanto aparecen sesiones, la ficha del estreno pasa a ser la normal
  const estrenoALaVenta =
    !!estrenoAbierto &&
    !!grupoAbierto &&
    (!!buscarGrupo(grupoAbierto.pelicula.titulo, grupoAbierto.pelicula.duracion) ||
      // Aunque los filtros puestos escondan todas sus sesiones
      carteles.some((c) =>
        c.peliculas.some(
          (p) =>
            normalizarTitulo(p.pelicula.titulo) ===
            normalizarTitulo(grupoAbierto.pelicula.titulo),
        ),
      ));
  useEffect(() => {
    if (estrenoALaVenta) setEstrenoAbierto(null);
  }, [estrenoALaVenta]);
  const distanciaA = (cineId: string) => {
    const coord = COORDENADAS_CINE[cineId];
    return ubicacionUsuario && coord
      ? formatearDistancia(distanciaKm(ubicacionUsuario, coord))
      : null;
  };

  // Todos los cines con cartelera cargada, para elegir en el formulario
  const cinesConocidos = useMemo(() => {
    const mapa = new Map<string, string>();
    for (const lista of Object.values(cartelesPorFecha)) {
      for (const c of lista) mapa.set(c.cine.id, c.cine.nombre);
    }
    return Array.from(mapa, ([id, nombre]) => ({ id, nombre }));
  }, [cartelesPorFecha]);

  // Texto del botón de ubicación (solo icono: va en la etiqueta accesible)
  const textoUbicacion =
    estadoUbicacion === "concedido"
      ? "Ordenado por cercanía"
      : estadoUbicacion === "cargando"
        ? "Localizando..."
        : estadoUbicacion === "denegado"
          ? "Permiso denegado"
          : "Cines cerca de ti";


  // ─── Diseño: la app Android es más compacta que la web ────────────────────
  // App: título y acciones, que se van al bajar; las fechas se quedan fijas.
  const claseIcono = `flex h-10 w-10 items-center justify-center rounded-xl transition-colors disabled:opacity-40 ${esOscuro ? "text-zinc-300 active:bg-white/10" : "text-zinc-700 active:bg-zinc-200"}`;
  const cabeceraApp = (
    <>
        <header>
          <div className="mx-auto max-w-7xl px-4 pb-1 pt-2">
            {buscando ? (
              <div className="flex h-11 items-center gap-1">
                <div className="relative flex-1">
                  <Search
                    size={18}
                    className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500"
                  />
                  <input
                    autoFocus
                    type="text"
                    enterKeyHint="search"
                    value={busqueda}
                    onChange={(e) => setBusqueda(e.target.value)}
                    onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()}
                    placeholder="Buscar película"
                    aria-label="Buscar película"
                    className={`h-11 w-full rounded-xl border pl-10 pr-3 text-base focus:outline-none ${
                      esOscuro
                        ? "border-white/10 bg-white/5 text-white placeholder-zinc-500 focus:border-amber-400/50"
                        : "border-zinc-300 bg-white text-zinc-900 placeholder-zinc-500 focus:border-amber-500"
                    }`}
                  />
                </div>
                <button onClick={cerrarBusqueda} aria-label="Cerrar búsqueda" className={claseIcono}>
                  <X size={21} />
                </button>
              </div>
            ) : (
              <div className="flex h-11 items-center justify-between">
                <h1
                  className={`text-[22px] font-black tracking-tight ${
                    esOscuro ? "text-white" : "text-zinc-900"
                  }`}
                >
                  Cine
                  <span className={esOscuro ? "text-amber-400" : "text-amber-600"}>
                    Valencia
                  </span>
                </h1>
                <div className="-mr-2 flex items-center">
                  <button
                    onClick={() => {
                      setVista("pelicula");
                      setBuscando(true);
                    }}
                    aria-label="Buscar película"
                    className={claseIcono}
                  >
                    <Search size={20} />
                  </button>
                  <button
                    onClick={pedirUbicacion}
                    disabled={estadoUbicacion === "cargando"}
                    aria-label={textoUbicacion}
                    className={claseIcono}
                  >
                    <LocateFixed
                      size={20}
                      className={
                        estadoUbicacion === "cargando"
                          ? "animate-pulse"
                          : estadoUbicacion === "concedido"
                            ? esOscuro
                              ? "text-blue-400"
                              : "text-blue-600"
                            : ""
                      }
                    />
                  </button>
                  <button
                    onClick={lanzarScraper}
                    disabled={scrapeando || cargando}
                    aria-label="Actualizar cartelera"
                    className={claseIcono}
                  >
                    <RefreshCw size={20} className={scrapeando ? "animate-spin" : ""} />
                  </button>
                  <button
                    onClick={() => setPanelMiCine(true)}
                    aria-label="Mi cine"
                    className={claseIcono}
                  >
                    <UserRound size={21} />
                  </button>
                </div>
              </div>
            )}

            {/* Aviso de versión nueva de la app */}
            {actualizacion && !avisoCerrado && (
              <div
                className={`mt-3 flex items-center gap-3 rounded-xl border px-3 py-2 text-sm ${
                  esOscuro
                    ? "bg-amber-500/15 border-amber-400/40 text-amber-200"
                    : "bg-amber-50 border-amber-300 text-amber-800"
                }`}
              >
                <Download size={16} className="flex-shrink-0" />
                <span className="flex-1">
                  Nueva versión {actualizacion.version} disponible
                </span>
                <a
                  href={actualizacion.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-bold underline underline-offset-2"
                >
                  Descargar
                </a>
                <button
                  onClick={() => setAvisoCerrado(true)}
                  aria-label="Cerrar aviso"
                  className="opacity-60 hover:opacity-100"
                >
                  <X size={14} />
                </button>
              </div>
            )}

          </div>
        </header>

        {/* Fechas: siempre a mano */}
        <div
          hidden={vista === "estrenos" && !buscando}
          className={`sticky top-0 z-50 border-b py-2.5 backdrop-blur-2xl ${
            esOscuro ? "border-white/5 bg-black/85" : "border-zinc-200 bg-zinc-50/90"
          }`}
        >
          <div className="mx-auto max-w-7xl">
            <BarraFechas
              fechas={FECHAS_DISPONIBLES}
              activa={fechaSeleccionada}
              onElegir={(fecha) => {
                seleccionarFecha(fecha);
                window.scrollTo(0, 0);
              }}
              tema={tema}
            />
          </div>
        </div>
    </>
  );
  const controlesApp = (
    <>
        {/* Películas / Por cine */}
        {!buscando && (
          <div
            className={`mb-4 flex gap-1 rounded-xl p-1 ${
              esOscuro ? "bg-white/5" : "bg-zinc-200/70"
            }`}
          >
            {(["pelicula", "cine", "estrenos"] as Vista[]).map((v) => (
              <button
                key={v}
                aria-pressed={vista === v}
                onClick={() => setVista(v)}
                className={`min-h-[38px] flex-1 rounded-lg text-sm font-semibold transition-colors ${
                  vista === v
                    ? esOscuro
                      ? "bg-zinc-800 text-amber-300"
                      : "bg-white text-amber-800 shadow-sm"
                    : esOscuro
                      ? "text-zinc-400"
                      : "text-zinc-600"
                }`}
              >
                {v === "cine" ? "Por cine" : v === "estrenos" ? "Estrenos" : "Películas"}
              </button>
            ))}
          </div>
        )}

        {/* Géneros disponibles ese día */}
        {vista !== "estrenos" && !buscando && !sinDatos && (
          <div className="-mx-4 mb-4 overflow-x-auto scrollbar-none">
            <div className="flex min-w-max gap-1.5 px-4">
              <ChipsFiltros
                filtros={filtros}
                onCambiar={setFiltros}
                onAbrir={() => setPanelFiltros(true)}
                tema={tema}
              />
              {vista === "pelicula" && [null, ...generosDelDia].map((g) => {
                const activo = generoActivo === g;
                return (
                  <button
                    key={g ?? "todos"}
                    onClick={() => setGeneroFiltro(g)}
                    aria-pressed={activo}
                    className={`min-h-[36px] rounded-full px-3 text-sm font-semibold transition-colors ${
                      activo
                        ? esOscuro
                          ? "bg-amber-500/20 text-amber-300"
                          : "bg-amber-100 text-amber-800"
                        : esOscuro
                          ? "text-zinc-400"
                          : "text-zinc-600"
                    }`}
                  >
                    {g ?? "Todos"}
                  </button>
                );
              })}
            </div>
          </div>
        )}
    </>
  );

  // Web: diseño original con logo, botón de tema y título de la fecha.
  const cabeceraWeb = (
    <>
        {/* Header */}
        <header className="sticky top-0 z-50">
          {/* Fondo desenfocado */}
          <div
            className={`absolute inset-0 backdrop-blur-2xl border-b ${
              esOscuro
                ? "bg-black/70 border-white/5"
                : "bg-white/70 border-zinc-200"
            }`}
          />

          {/* Brillo superior */}
          <div className="absolute inset-0 bg-gradient-to-r from-amber-500/5 via-transparent to-blue-500/5" />

          <div className="relative max-w-6xl mx-auto px-6 py-5">
            <div className="flex items-center justify-between">
              {/* Logo */}
              <div className="flex items-center gap-4">
                <div
                  className="
                  h-12
                  w-12
                  rounded-2xl
                  bg-gradient-to-br
                  from-amber-400
                  to-orange-500
                  flex
                  items-center
                  justify-center
                  shadow-xl
                  shadow-amber-500/30
                  "
                >
                  <Film size={22} className="text-black" />
                </div>

                <div>
                  <h1
                    className={`
                    text-2xl
                    font-black
                    tracking-tight
                    ${esOscuro ? "text-white" : "text-zinc-900"}
                    `}
                  >
                    Cine
                    <span
                      className={esOscuro ? "text-amber-400" : "text-amber-600"}
                    >
                      Valencia
                    </span>
                  </h1>

                  <p className="text-sm text-zinc-500">
                    Todos los cines en una sola aplicación
                  </p>
                </div>
              </div>

              {/* Botones: actualizar + tema */}
              <div className="flex items-center gap-3">
                <button
                  onClick={lanzarScraper}
                  disabled={scrapeando || cargando}
                  className={`
                  rounded-xl
                  border
                  backdrop-blur
                  px-4
                  py-3
                  flex
                  items-center
                  gap-2
                  transition-all
                  duration-300
                  disabled:opacity-40
                  ${
                    esOscuro
                      ? "border-white/10 bg-white/5 hover:border-amber-400/30 hover:bg-amber-500/10"
                      : "border-zinc-200 bg-zinc-100 hover:border-amber-400/40 hover:bg-amber-50"
                  }
                  `}
                >
                  <RefreshCw
                    size={16}
                    className={scrapeando ? "animate-spin" : ""}
                  />

                  <span className="font-medium text-sm">
                    {scrapeando ? "Actualizando..." : "Actualizar"}
                  </span>
                </button>

                <button
                  onClick={alternarTema}
                  aria-label={
                    esOscuro ? "Cambiar a modo claro" : "Cambiar a modo oscuro"
                  }
                  title={esOscuro ? "Modo claro" : "Modo oscuro"}
                  className={`
                  rounded-xl
                  border
                  backdrop-blur
                  p-3
                  flex
                  items-center
                  justify-center
                  transition-all
                  duration-300
                  ${
                    esOscuro
                      ? "border-white/10 bg-white/5 hover:border-amber-400/30 hover:bg-amber-500/10"
                      : "border-zinc-200 bg-zinc-100 hover:border-amber-400/40 hover:bg-amber-50"
                  }
                  `}
                >
                  {esOscuro ? (
                    <Sun size={16} className="text-amber-400" />
                  ) : (
                    <Moon size={16} className="text-amber-600" />
                  )}
                </button>
              </div>
            </div>
          </div>
        </header>
    </>
  );
  const controlesWeb = (
    <>
        {/* Título */}
        <div className="mb-5">
          <p className="text-zinc-500 text-xs uppercase tracking-widest mb-1 flex items-center gap-1.5">
            <Calendar size={11} />
            {esHoySeleccionado ? "Cartelera de hoy" : "Cartelera"}
          </p>
          <h1
            className={`text-2xl font-black capitalize ${
              esOscuro ? "text-white" : "text-zinc-900"
            }`}
          >
            {tituloFecha}
          </h1>
          <p className="text-zinc-600 text-xs mt-1">
            {sinDatos
              ? " "
              : `${carteles.length} cines · ${totalPeliculas} películas en cartelera`}
          </p>
        </div>

        {/* CONTROLES FLOTANTES (Sticky) */}
        <div
          className={`sticky top-[88px] z-40 backdrop-blur-xl py-4 -mx-4 px-4 mb-6 border-b shadow-2xl ${
            esOscuro
              ? "bg-black/90 border-white/5 shadow-black"
              : "bg-white/90 border-zinc-200 shadow-zinc-300/40"
          }`}
        >
          <div className="max-w-7xl mx-auto">
            {/* Toggle vista + botón de ubicación */}
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <div
                className={`flex gap-1 p-1 border rounded-xl w-fit ${
                  esOscuro
                    ? "bg-zinc-900 border-zinc-800"
                    : "bg-zinc-100 border-zinc-200"
                }`}
              >
                {(["pelicula", "cine"] as Vista[]).map((v) => (
                  <button
                    key={v}
                    onClick={() => setVista(v)}
                    className={`flex items-center gap-2 px-4 py-2 rounded-lg text-sm font-semibold transition-all
                      ${
                        vista === v
                          ? esOscuro
                            ? "bg-amber-500/20 text-amber-300 border border-amber-500/40"
                            : "bg-amber-100 text-amber-700 border border-amber-400"
                          : esOscuro
                            ? "text-zinc-500 hover:text-zinc-300"
                            : "text-zinc-500 hover:text-zinc-700"
                      }`}
                  >
                    {v === "cine" ? (
                      <>
                        <Ticket size={13} /> Por cine
                      </>
                    ) : (
                      <>
                        <Film size={13} /> Películas
                      </>
                    )}
                  </button>
                ))}
              </div>

              <button
                onClick={pedirUbicacion}
                disabled={estadoUbicacion === "cargando"}
                className={`flex items-center gap-1.5 text-xs font-semibold px-3 py-2 rounded-xl border transition-colors disabled:opacity-50
                  ${
                    estadoUbicacion === "concedido"
                      ? esOscuro
                        ? "bg-blue-500/15 text-blue-300 border-blue-500/30"
                        : "bg-blue-50 text-blue-700 border-blue-300"
                      : esOscuro
                        ? "bg-zinc-900 text-zinc-400 border-zinc-800 hover:text-blue-300 hover:border-blue-500/30"
                        : "bg-zinc-100 text-zinc-500 border-zinc-200 hover:text-blue-600 hover:border-blue-400/50"
                  }`}
              >
                <LocateFixed
                  size={13}
                  className={
                    estadoUbicacion === "cargando" ? "animate-pulse" : ""
                  }
                />
                {estadoUbicacion === "concedido"
                  ? "Ordenado por cercanía"
                  : estadoUbicacion === "cargando"
                    ? "Localizando..."
                    : estadoUbicacion === "denegado"
                      ? "Permiso denegado"
                      : "Cines cerca de ti"}
              </button>
            </div>

            {/* ─── Barra de fechas ──────────────────────────────────────────── */}
            <div className="mt-4 -mx-1 overflow-x-auto scrollbar-none">
              <div className="flex gap-2 px-1 pb-1 min-w-max">
                {FECHAS_DISPONIBLES.map((fecha) => {
                  const { diaSemana, dia, mes, esHoy } = parsearFechaISO(fecha);
                  const activa = fecha === fechaSeleccionada;
                  const cargada = fechasCargadas.has(fecha);

                  return (
                    <button
                      key={fecha}
                      onClick={() => seleccionarFecha(fecha)}
                      className={`relative flex flex-col items-center gap-0.5 px-3.5 py-2.5 rounded-xl border text-center transition-all duration-200 min-w-[56px]
                        ${
                          activa
                            ? esOscuro
                              ? "bg-amber-500/20 border-amber-400/50 text-amber-300 shadow-lg shadow-amber-500/10"
                              : "bg-amber-100 border-amber-400 text-amber-700 shadow-lg shadow-amber-200/60"
                            : esOscuro
                              ? "bg-zinc-900/60 border-zinc-800 text-zinc-400 hover:border-zinc-600 hover:text-zinc-200"
                              : "bg-zinc-100 border-zinc-200 text-zinc-500 hover:border-zinc-400 hover:text-zinc-700"
                        }`}
                    >
                      {/* Punto indicador de datos cargados */}
                      {cargada && !activa && (
                        <span
                          className={`absolute top-1.5 right-1.5 w-1.5 h-1.5 rounded-full ${
                            esOscuro ? "bg-amber-500/60" : "bg-amber-400"
                          }`}
                        />
                      )}

                      <span className="text-[10px] font-semibold uppercase tracking-wider opacity-70">
                        {esHoy ? "Hoy" : diaSemana}
                      </span>
                      <span
                        className={`text-lg font-black leading-none ${
                          activa
                            ? ""
                            : esOscuro
                              ? "text-zinc-200"
                              : "text-zinc-700"
                        }`}
                      >
                        {dia}
                      </span>
                      <span className="text-[10px] opacity-60">{mes}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Buscador */}
            {vista === "pelicula" && (
              <div className="relative mt-4">
                <Search
                  size={15}
                  className="absolute left-3 top-1/2 -translate-y-1/2 text-zinc-500"
                />
                <input
                  type="text"
                  value={busqueda}
                  onChange={(e) => setBusqueda(e.target.value)}
                  placeholder="Buscar película..."
                  className={`w-full border rounded-xl pl-9 pr-10 py-3 text-sm backdrop-blur-md transition-all focus:outline-none ${
                    esOscuro
                      ? "bg-white/5 border-white/10 text-white placeholder-zinc-500 focus:border-amber-400/50 focus:bg-white/10"
                      : "bg-zinc-100 border-zinc-200 text-zinc-900 placeholder-zinc-400 focus:border-amber-400/60 focus:bg-zinc-50"
                  }`}
                />
                {busqueda && (
                  <button
                    onClick={() => setBusqueda("")}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-zinc-500 hover:text-zinc-300"
                  >
                    <X size={14} />
                  </button>
                )}
              </div>
            )}
          </div>
        </div>
    </>
  );

  // App: el HTML va dentro del APK, compilado otro día y sin saber el tema del
  // móvil. Se espera a tenerlos (un instante) para no arrancar con la fecha y
  // los colores equivocados
  if (ES_APP && !ahora) return null;

  return (
    <AccionSesionContext.Provider value={ES_APP ? setFichaAbierta : null}>
    <div
      className={`min-h-screen selection:bg-amber-400 selection:text-black ${
        esOscuro ? "bg-black text-white" : "bg-zinc-50 text-zinc-900"
      }`}
    >
      {ES_APP ? cabeceraApp : cabeceraWeb}

      <div
        className={`fixed inset-0 -z-50 overflow-hidden ${
          esOscuro ? "bg-black" : "bg-zinc-50"
        }`}
      >
        {/* Gradientes desenfocados para dar profundidad */}
        <div
          className={`absolute top-[-10%] left-[-10%] w-[50%] h-[50%] blur-[120px] rounded-full ${
            esOscuro ? "bg-amber-900/20" : "bg-amber-200/40"
          }`}
        />
        <div
          className={`absolute bottom-[-10%] right-[-10%] w-[50%] h-[50%] blur-[120px] rounded-full ${
            esOscuro ? "bg-blue-900/20" : "bg-blue-200/40"
          }`}
        />
      </div>

      <main className={`max-w-7xl mx-auto px-4 ${ES_APP ? "pt-3" : "pt-6"} pb-16`}>
        {ES_APP ? controlesApp : controlesWeb}


        {/* Alertas de Ubicación */}
        {estadoUbicacion === "denegado" && (
          <div
            className={`mb-4 p-3 border rounded-lg text-xs ${
              esOscuro
                ? "bg-blue-500/10 border-blue-500/30 text-blue-300"
                : "bg-blue-50 border-blue-200 text-blue-700"
            }`}
          >
            No hemos podido acceder a tu ubicación. Actívala en los permisos del
            navegador para ver los cines más cercanos.
          </div>
        )}
        {estadoUbicacion === "no_soportado" && (
          <div
            className={`mb-4 p-3 border rounded-lg text-xs ${
              esOscuro
                ? "bg-blue-500/10 border-blue-500/30 text-blue-300"
                : "bg-blue-50 border-blue-200 text-blue-700"
            }`}
          >
            Tu navegador no soporta geolocalización.
          </div>
        )}
        {error && (
          <div
            className={`mb-4 p-3 border rounded-lg text-xs ${
              esOscuro
                ? "bg-red-500/10 border-red-500/30 text-red-400"
                : "bg-red-50 border-red-200 text-red-700"
            }`}
          >
            {error}
          </div>
        )}

        {/* Renderizado de Vistas */}
        <div
          className={`transition-all duration-500 ${scrapeando ? "opacity-40 blur-[2px] pointer-events-none" : "opacity-100 blur-0"}`}
        >
          {vista === "estrenos" ? (
            <Estrenos
              estrenos={estrenos}
              hoy={FECHAS_DISPONIBLES[0]}
              deseadas={deseadas}
              onAlternarLista={alternarLista}
              onAbrir={(e) => {
                // Si es esta semana puede haber ya sesiones: se carga ese día
                diaAntesRef.current = fechaSeleccionada;
                if (FECHAS_DISPONIBLES.includes(e.fecha)) seleccionarFecha(e.fecha);
                setEstrenoAbierto(fechaEstreno(e.fecha));
                setGrupoAbierto(grupoDeEstreno(e));
              }}
              tema={tema}
            />
          ) : cargando && ES_APP ? (
            <SiluetasPeliculas tema={tema} />
          ) : cargando ? (
            <div className="flex items-center justify-center py-12 gap-2 text-zinc-500 text-sm">
              <RefreshCw size={16} className="animate-spin text-amber-400" />
              Cargando cartelera...
            </div>
          ) : sinDatos ? (
            <div className="text-center py-16 text-zinc-500 text-sm">
              <Film size={32} className="mx-auto mb-3 opacity-30" />
              <button
                onClick={lanzarScraper}
                disabled={scrapeando}
                className={`rounded-xl border px-4 py-2.5 font-semibold disabled:opacity-40 ${
                  esOscuro
                    ? "border-amber-500/40 text-amber-300"
                    : "border-amber-400 text-amber-700"
                }`}
              >
                Reintentar
              </button>
            </div>
          ) : vista === "cine" ? (
            <VistaPorCine
              carteles={ES_APP ? cartelesApp : carteles}
              cineSeleccionado={
                cineSeleccionado || (ES_APP ? cartelesApp : carteles)[0]?.cine.id || ""
              }
              onCambiarCine={setCineSeleccionado}
              favoritos={favoritos}
              filtrado={hayFiltros(filtros)}
              onAbrirPelicula={(p) =>
                abrirPelicula(buscarGrupo(p.titulo, p.duracion) ?? null)
              }
              tituloDe={(p) =>
                buscarGrupo(p.titulo, p.duracion)?.pelicula.titulo ??
                tituloLegible(p.titulo)
              }
              ubicacionUsuario={ubicacionUsuario}
              tema={tema}
            />
          ) : ES_APP ? (
            gruposVisibles.length > 0 ? (
              <RejillaPeliculas
                grupos={gruposVisibles}
                deseadas={deseadas}
                esHoy={esHoySeleccionado}
                tema={tema}
                onAbrir={abrirPelicula}
              />
            ) : (
              <p className="py-16 text-center text-sm text-zinc-500">
                {busqueda
                  ? `Nada con «${busqueda}» este día`
                  : hayFiltros(filtros) || generoActivo
                    ? "Nada con estos filtros este día"
                    : "No quedan sesiones este día"}
              </p>
            )
          ) : (
            <VistaPorPelicula
              carteles={carteles}
              busqueda={busqueda}
              ubicacionUsuario={ubicacionUsuario}
              tema={tema}
            />
          )}
        </div>
      </main>

      <footer
        className={`border-t py-6 text-center text-xs ${
          esOscuro
            ? `border-zinc-800/50 ${ES_APP ? "text-zinc-500" : "text-zinc-700"}`
            : `border-zinc-200 ${ES_APP ? "text-zinc-500" : "text-zinc-400"}`
        }`}
      >
        cinevalencia · datos de{" "}
        <a
          href="https://reservaentradas.com"
          className={`transition-colors ${esOscuro ? "hover:text-zinc-500" : "hover:text-zinc-600"}`}
        >
          reservaentradas.com
        </a>{" "}
        y{" "}
        <a
          href="https://yelmocines.es"
          className={`transition-colors ${esOscuro ? "hover:text-zinc-500" : "hover:text-zinc-600"}`}
        >
          yelmocines.es
        </a>
      </footer>

      {ES_APP && grupoAbierto && (
        <FichaPelicula
          grupo={grupoAbierto}
          cines={
            buscarGrupo(grupoAbierto.pelicula.titulo, grupoAbierto.pelicula.duracion)
              ?.cines ?? []
          }
          cargando={cargando}
          fechas={
            <BarraFechas
              fechas={FECHAS_DISPONIBLES}
              activa={fechaSeleccionada}
              onElegir={seleccionarFecha}
              tema={tema}
            />
          }
          filtros={
            hayFiltros(filtros) ? (
              <ChipsFiltros filtros={filtros} onCambiar={setFiltros} tema={tema} />
            ) : undefined
          }
          estreno={estrenoAbierto}
          favoritos={favoritos}
          onAlternarFavorito={alternarFavorito}
          distancia={distanciaA}
          enLista={deseadas.has(normalizarTitulo(grupoAbierto.pelicula.titulo))}
          onAlternarLista={() => alternarLista(grupoAbierto)}
          tema={tema}
          onCerrar={() => {
            setGrupoAbierto(null);
            // Volver al día que se estaba viendo antes de abrir un estreno
            if (vista === "estrenos") seleccionarFecha(diaAntesRef.current);
          }}
        />
      )}
      {ES_APP && panelFiltros && (
        <PanelFiltros
          filtros={filtros}
          hayFavoritos={favoritos.size > 0}
          resultado={
            vista === "cine"
              ? "Ver sesiones"
              : gruposVisibles.length === 0
                ? "Sin resultados este día"
                : `Ver ${gruposVisibles.length} ${gruposVisibles.length === 1 ? "película" : "películas"}`
          }
          onCambiar={setFiltros}
          onCerrar={() => setPanelFiltros(false)}
          tema={tema}
        />
      )}
      {ES_APP && fichaAbierta && (
        <HojaSesion
          ficha={fichaAbierta}
          tema={tema}
          onCerrar={() => setFichaAbierta(null)}
          onGuardar={({ sesion, cine, pelicula }) => {
            setFichaAbierta(null);
            setFormulario({
              pelicula: pelicula.titulo,
              poster: pelicula.poster,
              cineId: cine.id,
              cineNombre: cine.nombre,
              fecha: sesion.fecha,
              hora: sesion.hora,
              sala: sesion.sala,
              formato: sesion.formato,
              duracion: pelicula.duracion,
              genero: pelicula.genero,
            });
          }}
        />
      )}
      {ES_APP && panelMiCine && (
        <MiCine
          tema={tema}
          urlDatos={URL_DATOS}
          onCerrar={() => setPanelMiCine(false)}
          onEditar={setFormulario}
        />
      )}
      {ES_APP && formulario && (
        <FormEntrada
          inicial={formulario}
          cines={cinesConocidos}
          tema={tema}
          onCerrar={() => setFormulario(null)}
        />
      )}
    </div>
    </AccionSesionContext.Provider>
  );
}
