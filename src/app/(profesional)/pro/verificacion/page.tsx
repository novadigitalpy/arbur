import { cargarPaginaPro } from "@/lib/pro/pagina";
import { Encabezado, Tarjeta } from "@/components/ui/Encabezado";
import { PasosPro } from "@/components/pro/PasosPro";
import { SubirImagen } from "@/components/pro/SubirImagen";
import { BotonAccion, BotonEnviarVerificacion } from "@/components/pro/FormulariosPro";
import { registrarDocumento } from "../acciones";
import type { TipoDoc } from "@/lib/validacion/perfiles";

export const metadata = { title: "Verificación · Arburt" };

const DOCS: { tipo: TipoDoc; titulo: string; ayuda: string; obligatorio: boolean; pdf?: boolean; capturar?: "user" | "environment" }[] = [
  { tipo: "cedula_frente", titulo: "Cédula: frente", ayuda: "Foto nítida, sin reflejos, con los 4 bordes visibles.", obligatorio: true, capturar: "environment" },
  { tipo: "cedula_dorso", titulo: "Cédula: dorso", ayuda: "Foto nítida del dorso.", obligatorio: true, capturar: "environment" },
  { tipo: "selfie", titulo: "Selfie con tu cédula", ayuda: "Tu cara y tu cédula en la misma foto, con buena luz.", obligatorio: true, capturar: "user" },
  { tipo: "antecedentes", titulo: "Certificado de antecedentes", ayuda: "Opcional: te da la insignia “Antecedentes verificados”. Foto o PDF.", obligatorio: false, pdf: true },
];

export default async function VerificacionPro() {
  const { supabase, ctx, resumen } = await cargarPaginaPro("/pro/verificacion");
  const { data: docs } = await supabase.from("verificaciones").select("id, tipo, estado, motivo_rechazo").eq("profesional_id", ctx.userId).order("creado_en", { ascending: false });
  const editable = resumen.estado === "pendiente" || resumen.estado === "rechazado";
  return (
    <>
      <Encabezado nombre={ctx.nombre} etiqueta="Profesional" />
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        <PasosPro resumen={resumen} actual="verificacion" />
        {resumen.estado === "rechazado" && resumen.motivoRechazo ? <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"><b>Motivo del rechazo:</b> {resumen.motivoRechazo}. Subí de nuevo los documentos y volvé a enviar.</p> : null}
        {resumen.estado === "en_revision" ? <p role="status" className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">Estamos revisando tu verificación. Te avisamos apenas terminemos.</p> : null}
        {resumen.estado === "aprobado" ? <p role="status" className="rounded-xl border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-900">¡Tu identidad está verificada!</p> : null}
        <Tarjeta titulo="Documentos">
          <p className="mb-4 text-sm text-slate-600">Los usamos solo para confirmar que sos vos. Nadie más los ve y los borramos pasado un tiempo de tu aprobación.</p>
          <ul className="space-y-4">
            {DOCS.map((d) => {
              const vigente = docs?.find((x) => x.tipo === d.tipo && x.estado !== "rechazado");
              return (
                <li key={d.tipo} className="rounded-xl border border-slate-200 p-3">
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-semibold text-slate-900">{d.titulo}{d.obligatorio ? "" : " (opcional)"}</p>
                    <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ${vigente ? "bg-emerald-100 text-emerald-800" : "bg-slate-100 text-slate-600"}`}>{vigente ? (vigente.estado === "aprobado" ? "Aprobado" : "Subido") : "Falta"}</span>
                  </div>
                  {editable ? (
                    <div className="mt-2 flex flex-wrap items-start gap-2">
                      {vigente ? <BotonAccion id={vigente.id} accion="borrarDoc" texto="Reemplazar (borrar)" peligro /> : (
                        <SubirImagen bucket="verificaciones" prefijo={d.tipo} etiqueta="Subir" ayuda={d.ayuda} maxLado={2000} permitirPdf={d.pdf} capturar={d.capturar} registrar={registrarDocumento.bind(null, d.tipo)} />
                      )}
                    </div>
                  ) : null}
                </li>
              );
            })}
          </ul>
        </Tarjeta>
        {editable ? (
          <Tarjeta titulo="Enviar a revisión">
            <p className="mb-3 text-sm text-slate-600">Antes de enviar, completá los pasos anteriores. Si falta algo, te avisamos qué.</p>
            <BotonEnviarVerificacion />
          </Tarjeta>
        ) : null}
      </main>
    </>
  );
}
