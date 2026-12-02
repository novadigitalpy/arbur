import { ESTADOS_RECLAMO, MOTIVOS_RECLAMO, RESULTADOS_RECLAMO } from "@/lib/validacion/resenas";
import { fechaHora } from "@/lib/pedidos";
import { Tarjeta } from "@/components/ui/Encabezado";

export type DatosReclamo = {
  id: string; estado: keyof typeof ESTADOS_RECLAMO; motivo: string; descripcion: string | null; creadoEn: string; creadoPorRol: string;
  resultado: string | null; resolucion: string | null; resueltoEn: string | null; fotos: string[];
  mensajes: { id: string; rol: string; cuerpo: string; creadoEn: string; fotos: string[] }[];
};

const ROL: Record<string, string> = { cliente: "Cliente", profesional: "Profesional", admin: "Equipo de Arburt" };

function Fotos({ rutas, firmadas }: { rutas: string[]; firmadas: Record<string, string> }) {
  const lista = rutas.filter((r) => firmadas[r]);
  if (!lista.length) return null;
  return (
    <ul className="mt-2 grid grid-cols-3 gap-2">
      {lista.map((r) => (
        <li key={r}>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={firmadas[r]} alt="Foto del reclamo" className="aspect-square w-full rounded-lg object-cover" />
        </li>
      ))}
    </ul>
  );
}

/** Línea de tiempo de un reclamo, común a cliente, profesional y administración. Las fotos llegan ya firmadas (bucket privado). */
export function DetalleReclamo({ r, firmadas }: { r: DatosReclamo; firmadas: Record<string, string> }) {
  const est = ESTADOS_RECLAMO[r.estado];
  return (
    <Tarjeta titulo="Reclamo">
      <div className="flex flex-wrap items-center gap-2">
        <span className={`rounded-full px-3 py-1 text-xs font-semibold ${est.clase}`} data-testid="estado-reclamo">{est.texto}</span>
        <span className="text-sm text-slate-600">{MOTIVOS_RECLAMO[r.motivo as keyof typeof MOTIVOS_RECLAMO] ?? r.motivo}</span>
      </div>
      <ol className="mt-4 space-y-3">
        <li className="rounded-xl bg-slate-50 p-3">
          <p className="text-xs font-semibold text-slate-500">{ROL[r.creadoPorRol] ?? "Participante"} · {fechaHora(r.creadoEn)}</p>
          <p className="mt-1 whitespace-pre-line text-slate-800">{r.descripcion}</p>
          <Fotos rutas={r.fotos} firmadas={firmadas} />
        </li>
        {r.mensajes.map((m) => (
          <li key={m.id} className={`rounded-xl p-3 ${m.rol === "admin" ? "bg-violet-50" : "bg-slate-50"}`} data-testid="mensaje-de-reclamo">
            <p className="text-xs font-semibold text-slate-500">{ROL[m.rol] ?? m.rol} · {fechaHora(m.creadoEn)}</p>
            <p className="mt-1 whitespace-pre-line text-slate-800">{m.cuerpo}</p>
            <Fotos rutas={m.fotos} firmadas={firmadas} />
          </li>
        ))}
      </ol>
      {r.resolucion ? (
        <div className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3" data-testid="resolucion-reclamo">
          <p className="text-xs font-semibold text-emerald-800">Resolución · {r.resueltoEn ? fechaHora(r.resueltoEn) : ""}</p>
          <p className="mt-1 text-sm text-emerald-900">{RESULTADOS_RECLAMO[r.resultado as keyof typeof RESULTADOS_RECLAMO] ?? ""}</p>
          <p className="mt-1 whitespace-pre-line text-emerald-900">{r.resolucion}</p>
        </div>
      ) : null}
    </Tarjeta>
  );
}
