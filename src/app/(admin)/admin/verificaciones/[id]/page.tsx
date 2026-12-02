import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { exigirAdmin } from "@/lib/permisos";
import { uuid } from "@/lib/validacion/comunes";
import { Dato, Encabezado, Tarjeta } from "@/components/ui/Encabezado";
import { FormularioResolver, FormularioSuspender } from "@/components/admin/FormulariosAdmin";

export const metadata = { title: "Revisar profesional · Admin · Arburt" };
const ETIQUETAS: Record<string, string> = { cedula_frente: "Cédula: frente", cedula_dorso: "Cédula: dorso", selfie: "Selfie con cédula", antecedentes: "Antecedentes", certificado: "Certificado" };

export default async function Revisar({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!uuid.safeParse(id).success) notFound();
  const supabase = await createClient();
  const ctx = await exigirAdmin(supabase, `/admin/verificaciones/${id}`);
  const { data: pro } = await supabase.from("profesionales").select("perfil_id, nombre_publico, descripcion, anios_experiencia, estado_verificacion, slug, fundador").eq("perfil_id", id).maybeSingle();
  if (!pro) notFound();
  const [{ data: perfil }, { data: docs }, { count: servicios }, { count: zonas }] = await Promise.all([
    supabase.from("perfiles").select("nombre, apellido, telefono").eq("id", id).maybeSingle(),
    supabase.from("verificaciones").select("id, tipo, path, estado, motivo_rechazo, purgado_en, creado_en").eq("profesional_id", id).order("creado_en", { ascending: false }),
    supabase.from("profesional_servicios").select("id", { count: "exact", head: true }).eq("profesional_id", id),
    supabase.from("profesional_cobertura").select("id", { count: "exact", head: true }).eq("profesional_id", id),
  ]);
  // Solo se firman los documentos que siguen en Storage, por 60 segundos, y se deja constancia en la auditoría.
  const visibles = (docs ?? []).filter((d) => !d.purgado_en && d.estado !== "rechazado");
  let urls = new Map<string, string>();
  if (visibles.length) {
    await supabase.rpc("fn_registrar_vista_documentos", { p_profesional_id: id });
    const { data: firmadas } = await supabase.storage.from("verificaciones").createSignedUrls(visibles.map((d) => d.path), 60);
    urls = new Map((firmadas ?? []).flatMap((f) => (f.path && f.signedUrl ? [[f.path, f.signedUrl] as const] : [])));
  }
  return (
    <>
      <Encabezado nombre={ctx.nombre} etiqueta="Admin" />
      <main className="mx-auto max-w-3xl space-y-4 px-4 py-6">
        <Link href="/admin/verificaciones" className="text-sm font-semibold text-marca hover:underline">← Volver</Link>
        <h1 className="text-2xl font-semibold text-slate-900">{pro.nombre_publico}</h1>
        <Tarjeta titulo="Datos">
          <div className="grid grid-cols-2 gap-3">
            <Dato etiqueta="Estado" valor={pro.estado_verificacion.replace("_", " ")} />
            <Dato etiqueta="Persona" valor={`${perfil?.nombre ?? ""} ${perfil?.apellido ?? ""}`} />
            <Dato etiqueta="Teléfono" valor={perfil?.telefono ?? "—"} />
            <Dato etiqueta="Servicios / zonas" valor={`${servicios ?? 0} / ${zonas ?? 0}`} />
          </div>
          {pro.descripcion ? <p className="mt-3 whitespace-pre-line text-sm text-slate-700">{pro.descripcion}</p> : null}
        </Tarjeta>
        <Tarjeta titulo="Documentos">
          <ul className="space-y-4">
            {(docs ?? []).map((d) => {
              const url = urls.get(d.path);
              return (
                <li key={d.id} className="rounded-xl border border-slate-200 p-3">
                  <p className="text-sm font-semibold text-slate-900">{ETIQUETAS[d.tipo] ?? d.tipo} · <span className="uppercase text-slate-500">{d.estado}</span></p>
                  {d.motivo_rechazo ? <p className="text-xs text-red-700">Motivo: {d.motivo_rechazo}</p> : null}
                  {d.purgado_en ? <p className="mt-1 text-xs text-slate-500">Imagen borrada por política de retención.</p>
                    : url ? (d.path.endsWith(".pdf")
                      ? <a href={url} target="_blank" rel="noreferrer" className="mt-2 inline-block font-semibold text-marca underline">Abrir PDF (vence en 1 minuto)</a>
                      // eslint-disable-next-line @next/next/no-img-element
                      : <img src={url} alt={ETIQUETAS[d.tipo] ?? d.tipo} className="mt-2 max-h-96 w-full rounded-lg object-contain bg-slate-100" />)
                    : d.estado === "rechazado" ? null : <p className="mt-1 text-xs text-slate-500">No disponible.</p>}
                </li>
              );
            })}
          </ul>
        </Tarjeta>
        {pro.estado_verificacion === "en_revision" ? <Tarjeta titulo="Decisión"><FormularioResolver id={id} /></Tarjeta> : null}
        {pro.estado_verificacion === "aprobado" || pro.estado_verificacion === "suspendido" ? (
          <Tarjeta titulo={pro.estado_verificacion === "aprobado" ? "Suspender" : "Reactivar"}><FormularioSuspender id={id} suspendido={pro.estado_verificacion === "suspendido"} /></Tarjeta>
        ) : null}
      </main>
    </>
  );
}
