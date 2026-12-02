import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { exigirSesion } from "@/lib/permisos";
import { cargarHilo } from "@/lib/chat-pagina";
import { uuid } from "@/lib/validacion/comunes";
import { Encabezado } from "@/components/ui/Encabezado";
import { Chat } from "@/components/chat/Chat";

export const metadata = { title: "Chat · Arburt" };

export default async function ChatCliente({ params }: { params: Promise<{ id: string; proId: string }> }) {
  const { id, proId } = await params;
  if (!uuid.safeParse(id).success || !uuid.safeParse(proId).success) notFound();
  const supabase = await createClient();
  const ctx = await exigirSesion(supabase, `/cliente/pedidos/${id}/chat/${proId}`);
  const hilo = await cargarHilo(supabase, id, proId);
  if (hilo.pedido.cliente_id !== ctx.userId) notFound();
  const { data: pro } = await supabase.from("profesionales").select("nombre_publico").eq("perfil_id", proId).maybeSingle();
  return (
    <>
      <Encabezado nombre={ctx.nombre} etiqueta="Cliente" />
      <main className="mx-auto max-w-2xl space-y-3 px-4 py-6">
        <Link href={`/cliente/pedidos/${id}`} className="text-sm font-semibold text-marca hover:underline">← Volver al pedido</Link>
        <h1 className="text-xl font-semibold text-slate-900">{hilo.pedido.servicios?.nombre}</h1>
        <Chat pedidoId={id} proId={proId} yoId={ctx.userId} nombreOtro={pro?.nombre_publico ?? "Profesional"} inicial={hilo.mensajes} urlsIniciales={hilo.urls} cerrado={hilo.cerrado} contactoLiberado={hilo.contactoLiberado} />
      </main>
    </>
  );
}
