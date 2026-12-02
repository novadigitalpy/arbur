import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { exigirSesion } from "@/lib/permisos";
import { cargarHilo } from "@/lib/chat-pagina";
import { uuid } from "@/lib/validacion/comunes";
import { Encabezado } from "@/components/ui/Encabezado";
import { Chat } from "@/components/chat/Chat";

export const metadata = { title: "Chat · Arburt" };

export default async function ChatPro({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!uuid.safeParse(id).success) notFound();
  const supabase = await createClient();
  const ctx = await exigirSesion(supabase, `/pro/pedidos/${id}/chat`);
  const hilo = await cargarHilo(supabase, id, ctx.userId);
  // El nombre del cliente se muestra solo cuando el pedido ya fue aceptado y el contacto está liberado.
  const { data: cli } = hilo.contactoLiberado ? await supabase.from("perfiles").select("nombre").eq("id", hilo.pedido.cliente_id).maybeSingle() : { data: null };
  return (
    <>
      <Encabezado nombre={ctx.nombre} etiqueta="Profesional" />
      <main className="mx-auto max-w-2xl space-y-3 px-4 py-6">
        <Link href={`/pro/pedidos/${id}`} className="text-sm font-semibold text-marca hover:underline">← Volver al pedido</Link>
        <h1 className="text-xl font-semibold text-slate-900">{hilo.pedido.servicios?.nombre}</h1>
        <Chat pedidoId={id} proId={ctx.userId} yoId={ctx.userId} nombreOtro={cli?.nombre ?? "Cliente"} inicial={hilo.mensajes} urlsIniciales={hilo.urls} cerrado={hilo.cerrado} contactoLiberado={hilo.contactoLiberado} />
      </main>
    </>
  );
}
