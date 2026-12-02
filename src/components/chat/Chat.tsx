"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { enviarMensaje, marcarLeidos, obtenerMensajes, type MensajeChat } from "@/app/chat-acciones";
import { subirArchivo } from "@/lib/archivos";
import { createClient } from "@/lib/supabase/client";

type Props = {
  pedidoId: string; proId: string; yoId: string; nombreOtro: string;
  inicial: MensajeChat[]; urlsIniciales: Record<string, string>;
  cerrado: boolean; contactoLiberado: boolean;
};

const hora = (iso: string) => new Intl.DateTimeFormat("es-PY", { hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
const dia = (iso: string) => new Intl.DateTimeFormat("es-PY", { day: "numeric", month: "short" }).format(new Date(iso));

/** Chat en tiempo real (Supabase Realtime) con respaldo por consulta cada 6 s. Todo el texto se muestra como texto plano. */
export function Chat({ pedidoId, proId, yoId, nombreOtro, inicial, urlsIniciales, cerrado, contactoLiberado }: Props) {
  const [mensajes, setMensajes] = useState<MensajeChat[]>(inicial);
  const [urls, setUrls] = useState<Record<string, string>>(urlsIniciales);
  const [texto, setTexto] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [enviando, setEnviando] = useState(false);
  const [vivo, setVivo] = useState(false);
  const fin = useRef<HTMLDivElement>(null);
  const archivo = useRef<HTMLInputElement>(null);

  const combinar = useCallback((nuevos: MensajeChat[]) => {
    setMensajes((actual) => {
      const mapa = new Map(actual.map((m) => [m.id, m]));
      for (const m of nuevos) mapa.set(m.id, { ...mapa.get(m.id), ...m });
      return [...mapa.values()].sort((a, b) => a.creado_en.localeCompare(b.creado_en));
    });
  }, []);

  // Fotos que llegan por tiempo real: se firman en el momento (el bucket es privado).
  useEffect(() => {
    const faltan = mensajes.filter((m) => m.adjunto_path && !urls[m.adjunto_path]);
    if (!faltan.length) return;
    const supabase = createClient();
    (async () => {
      const { data } = await supabase.storage.from("pedidos-adjuntos").createSignedUrls(faltan.map((m) => m.adjunto_path!), 300);
      if (data) setUrls((u) => ({ ...u, ...Object.fromEntries(data.flatMap((d) => (d.path && d.signedUrl ? [[d.path, d.signedUrl]] : []))) }));
    })();
  }, [mensajes, urls]);

  // Tiempo real + respaldo. Se fija el token de la sesión ANTES de suscribir: sin él Realtime entra como anónimo y RLS no deja pasar nada.
  useEffect(() => {
    const supabase = createClient();
    let canal: ReturnType<typeof supabase.channel> | null = null;
    let activo = true;
    (async () => {
      const { data } = await supabase.auth.getSession();
      if (!activo) return;
      if (data.session) supabase.realtime.setAuth(data.session.access_token);
      canal = supabase.channel(`hilo-${pedidoId}-${proId}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "mensajes", filter: `pedido_id=eq.${pedidoId}` }, (p) => {
          const m = p.new as MensajeChat & { profesional_id?: string };
          if (m && m.profesional_id === proId) combinar([m]);
        })
        .subscribe((estado) => setVivo(estado === "SUBSCRIBED"));
    })();
    const t = setInterval(async () => combinar(await obtenerMensajes(pedidoId, proId)), 6000);
    return () => { activo = false; clearInterval(t); if (canal) void supabase.removeChannel(canal); };
  }, [pedidoId, proId, combinar]);

  // Marcar como leído lo recibido y bajar al último mensaje.
  const sinLeer = mensajes.some((m) => m.emisor_id !== yoId && !m.leido_en);
  useEffect(() => { if (sinLeer && document.visibilityState === "visible") void marcarLeidos(pedidoId, proId); }, [sinLeer, pedidoId, proId]);
  useEffect(() => { fin.current?.scrollIntoView({ block: "end" }); }, [mensajes.length]);

  async function enviar(adjuntoPath?: string) {
    setError(null); setEnviando(true);
    const r = await enviarMensaje(pedidoId, proId, texto, adjuntoPath);
    setEnviando(false);
    if (r.error) { setError(r.error); return; }
    if (r.mensaje) combinar([r.mensaje]);
    setTexto("");
  }
  async function alElegirFoto(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0]; e.target.value = "";
    if (!f) return;
    setError(null); setEnviando(true);
    try {
      const ruta = await subirArchivo({ bucket: "pedidos-adjuntos", prefijo: "chat", archivo: f, maxLado: 1600 });
      const r = await enviarMensaje(pedidoId, proId, texto, ruta);
      if (r.error) { await createClient().storage.from("pedidos-adjuntos").remove([ruta]); setError(r.error); }
      else { if (r.mensaje) combinar([r.mensaje]); setTexto(""); }
    } catch (err) { setError(err instanceof Error ? err.message : "No pudimos enviar la foto."); }
    setEnviando(false);
  }

  return (
    <section aria-label={`Chat con ${nombreOtro}`} className="flex flex-col rounded-2xl border border-slate-200 bg-white">
      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3">
        <h2 className="font-semibold text-slate-900">{nombreOtro}</h2>
        <span className={`text-xs ${vivo ? "text-emerald-700" : "text-slate-400"}`} data-testid="estado-vivo">{vivo ? "● En vivo" : "○ Conectando…"}</span>
      </div>
      {!contactoLiberado && !cerrado ? (
        <p className="border-b border-amber-100 bg-amber-50 px-4 py-2 text-xs text-amber-900">Por seguridad, hasta aceptar la cotización no se pueden compartir teléfonos, correos ni enlaces. Tampoco los pongas en las fotos.</p>
      ) : null}
      <ul className="flex h-[55vh] min-h-64 flex-col gap-2 overflow-y-auto px-3 py-3" data-testid="mensajes">
        {mensajes.length === 0 ? <li className="m-auto text-sm text-slate-500">Todavía no hay mensajes. ¡Escribí el primero!</li> : null}
        {mensajes.map((m, i) => {
          const mio = m.emisor_id === yoId;
          const d = dia(m.creado_en);
          const cab = i === 0 || dia(mensajes[i - 1]!.creado_en) !== d ? d : null;
          return (
            <li key={m.id} className="contents">
              {cab ? <p className="self-center py-1 text-xs text-slate-400">{cab}</p> : null}
              <div className={`max-w-[85%] rounded-2xl px-3 py-2 text-[15px] ${mio ? "self-end bg-marca text-white" : "self-start bg-slate-100 text-slate-900"}`}>
                {m.oculto ? <p className="italic opacity-80">Mensaje oculto por el equipo de Arburt.</p> : (
                  <>
                    {m.adjunto_path && urls[m.adjunto_path] ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={urls[m.adjunto_path]} alt="Foto enviada" className="mb-1 max-h-60 rounded-lg object-cover" />
                    ) : null}
                    {m.cuerpo !== "📷 Foto" || !m.adjunto_path ? <p className="whitespace-pre-wrap break-words">{m.cuerpo}</p> : null}
                  </>
                )}
                <p className={`mt-0.5 text-right text-[11px] ${mio ? "text-white/80" : "text-slate-500"}`}>{hora(m.creado_en)}{mio ? (m.leido_en ? " · ✓✓ Leído" : " · ✓") : ""}</p>
              </div>
            </li>
          );
        })}
        <div ref={fin} />
      </ul>
      {cerrado ? (
        <p role="status" className="border-t border-slate-100 px-4 py-3 text-sm text-slate-600">Este chat está cerrado porque el pedido ya terminó.</p>
      ) : (
        <form className="border-t border-slate-100 p-3" onSubmit={(e) => { e.preventDefault(); void enviar(); }}>
          {error ? <p role="alert" className="mb-2 text-sm text-red-600">{error}</p> : null}
          <div className="flex items-end gap-2">
            <input ref={archivo} type="file" accept="image/jpeg,image/png,image/webp" className="sr-only" tabIndex={-1} aria-label="Enviar foto" data-testid="chat-foto" onChange={alElegirFoto} />
            <button type="button" onClick={() => archivo.current?.click()} disabled={enviando} aria-label="Adjuntar foto" className="grid h-12 w-12 shrink-0 place-items-center rounded-xl border border-slate-300 text-xl hover:bg-slate-50 disabled:opacity-60">📷</button>
            <textarea value={texto} onChange={(e) => setTexto(e.target.value)} rows={1} maxLength={2000} placeholder="Escribí un mensaje…" aria-label="Mensaje" data-testid="chat-texto"
              onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey) { e.preventDefault(); void enviar(); } }}
              className="max-h-32 min-h-12 flex-1 resize-none rounded-xl border border-slate-300 px-3 py-3 text-base outline-none focus:border-marca focus:ring-2 focus:ring-marca/20" />
            <button type="submit" disabled={enviando || !texto.trim()} data-testid="chat-enviar" className="h-12 shrink-0 rounded-xl bg-marca px-4 font-semibold text-white hover:bg-marca-oscuro disabled:opacity-60">Enviar</button>
          </div>
        </form>
      )}
    </section>
  );
}
