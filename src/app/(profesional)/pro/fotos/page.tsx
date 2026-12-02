import Image from "next/image";
import { cargarPaginaPro } from "@/lib/pro/pagina";
import { urlArchivoPublico } from "@/lib/sitio";
import { Encabezado, Tarjeta } from "@/components/ui/Encabezado";
import { PasosPro } from "@/components/pro/PasosPro";
import { SubirImagen } from "@/components/pro/SubirImagen";
import { BotonAccion } from "@/components/pro/FormulariosPro";
import { registrarFotoTrabajo } from "../acciones";

export const metadata = { title: "Fotos de tus trabajos · Arburt" };

export default async function FotosPro() {
  const { supabase, ctx, resumen } = await cargarPaginaPro("/pro/fotos");
  const { data: fotos } = await supabase.from("fotos_trabajos").select("id, path").eq("profesional_id", ctx.userId).order("creado_en", { ascending: false });
  return (
    <>
      <Encabezado nombre={ctx.nombre} etiqueta="Profesional" />
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        <PasosPro resumen={resumen} actual="fotos" />
        <Tarjeta titulo="Mostrá tu trabajo">
          <p className="mb-3 text-sm text-slate-600">Los clientes confían más en perfiles con fotos reales de trabajos terminados. Podés subir hasta 24.</p>
          <SubirImagen bucket="trabajos" prefijo="trabajo" etiqueta="Agregar foto" ayuda="JPG, PNG o WebP. Se achican solas para que carguen rápido." maxLado={1600} registrar={registrarFotoTrabajo} />
          {fotos?.length ? (
            <ul className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3">
              {fotos.map((f) => {
                const u = urlArchivoPublico("trabajos", f.path);
                return u ? (
                  <li key={f.id} className="space-y-1">
                    <Image src={u} alt="Foto de un trabajo tuyo" width={300} height={225} className="aspect-[4/3] w-full rounded-xl object-cover" />
                    <BotonAccion id={f.id} accion="borrarFoto" texto="Borrar" peligro />
                  </li>
                ) : null;
              })}
            </ul>
          ) : null}
        </Tarjeta>
      </main>
    </>
  );
}
