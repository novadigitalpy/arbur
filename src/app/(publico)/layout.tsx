import { EncabezadoPublico } from "@/components/publico/EncabezadoPublico";
import { PiePublico } from "@/components/publico/PiePublico";

export default function LayoutPublico({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col bg-papel text-tinta">
      <a href="#contenido" className="sr-only focus:not-sr-only focus:absolute focus:left-2 focus:top-2 focus:z-50 focus:rounded-lg focus:bg-white focus:px-4 focus:py-2">Saltar al contenido</a>
      <EncabezadoPublico />
      <main id="contenido" className="flex-1">{children}</main>
      <PiePublico />
    </div>
  );
}
