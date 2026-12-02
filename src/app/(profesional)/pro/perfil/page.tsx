import Image from "next/image";
import { cargarPaginaPro } from "@/lib/pro/pagina";
import { urlArchivoPublico } from "@/lib/sitio";
import { Encabezado, Tarjeta } from "@/components/ui/Encabezado";
import { PasosPro } from "@/components/pro/PasosPro";
import { SubirImagen } from "@/components/pro/SubirImagen";
import { FormularioDatos } from "@/components/pro/FormulariosPro";
import { registrarAvatar } from "../acciones";

export const metadata = { title: "Tus datos · Arburt" };

export default async function PerfilPro() {
  const { ctx, resumen } = await cargarPaginaPro("/pro/perfil");
  const foto = urlArchivoPublico("avatares", resumen.fotoPath);
  return (
    <>
      <Encabezado nombre={ctx.nombre} etiqueta="Profesional" />
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        <PasosPro resumen={resumen} actual="datos" />
        <Tarjeta titulo="Tu foto">
          <div className="flex items-center gap-4">
            {foto ? <Image src={foto} alt="Tu foto de perfil" width={80} height={80} className="h-20 w-20 rounded-2xl object-cover" /> : <div aria-hidden className="grid h-20 w-20 place-items-center rounded-2xl bg-slate-100 text-3xl">👤</div>}
            <SubirImagen bucket="avatares" prefijo="avatar" etiqueta={foto ? "Cambiar foto" : "Subir foto"} ayuda="Una foto tuya, de frente y con buena luz." maxLado={800} registrar={registrarAvatar} capturar="user" />
          </div>
        </Tarjeta>
        <Tarjeta titulo="Tus datos">
          <FormularioDatos inicial={{ nombre_publico: resumen.nombrePublico, descripcion: resumen.descripcion ?? "", anios: resumen.anios?.toString() ?? "", telefono: resumen.telefono ?? "" }} />
        </Tarjeta>
      </main>
    </>
  );
}
