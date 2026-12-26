import type { Metadata } from 'next';
import './globals.css';

// true al compilar la app Android
const ES_APP = process.env.NEXT_PUBLIC_APP === "1";

export const metadata: Metadata = {
  title: 'CineValencia — Cartelera de cines en Valencia',
  description: 'Todos los cines de Valencia en un solo lugar. Consulta horarios y reserva entradas.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="es" className={ES_APP ? "app" : undefined}>
      <body>{children}</body>
    </html>
  );
}
