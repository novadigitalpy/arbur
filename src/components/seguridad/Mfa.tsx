"use client";

import { useActionState, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { Aviso, Boton } from "@/components/ui/campos";
import { recuperarMfa, type EstadoSeg } from "@/app/seguridad-acciones";
import { codigoTotpSchema } from "@/lib/validacion/admin";

const campo = "block h-14 w-full rounded-xl border border-slate-300 bg-white px-4 text-center text-2xl tracking-[0.4em] outline-none focus:border-marca focus:ring-2 focus:ring-marca/20";

/** Registrar la app autenticadora: QR + código de 6 números para confirmar. */
export function ActivarMfa({ destino }: { destino: string }) {
  const router = useRouter();
  const [paso, setPaso] = useState<{ factorId: string; qr: string; secreto: string } | null>(null);
  const [codigo, setCodigo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);

  async function empezar() {
    setError(null); setCargando(true);
    const supabase = createClient();
    // Si quedó un intento sin confirmar, se descarta (los factores sin verificar no sirven para nada).
    const { data: lista } = await supabase.auth.mfa.listFactors();
    for (const f of lista?.all ?? []) if (f.status === "unverified") await supabase.auth.mfa.unenroll({ factorId: f.id });
    const { data, error: e } = await supabase.auth.mfa.enroll({ factorType: "totp", friendlyName: `Arburt ${new Date().getTime()}` });
    setCargando(false);
    if (e || !data) { console.error("[mfa] enroll:", e?.message); setError("No pudimos generar el código QR. Probá de nuevo."); return; }
    setPaso({ factorId: data.id, qr: data.totp.qr_code, secreto: data.totp.secret });
  }
  async function confirmar() {
    const ok = codigoTotpSchema.safeParse(codigo);
    if (!ok.success || !paso) { setError(ok.success ? "Falta generar el código QR." : ok.error.issues[0]!.message); return; }
    setError(null); setCargando(true);
    const supabase = createClient();
    const { error: e } = await supabase.auth.mfa.challengeAndVerify({ factorId: paso.factorId, code: ok.data });
    setCargando(false);
    if (e) { console.error("[mfa] verify:", e.message); setError(e.status === 429 ? "Hiciste demasiados intentos. Esperá unos minutos y probá de nuevo." : "Ese código no coincide. Revisá la hora de tu celular y probá con el código actual."); setCodigo(""); return; }
    router.push(destino); router.refresh();
  }

  if (!paso) {
    return (
      <div className="space-y-3">
        {error ? <Aviso tipo="error">{error}</Aviso> : null}
        <ol className="list-decimal space-y-1 pl-5 text-sm text-slate-700">
          <li>Instalá una app autenticadora (Google Authenticator, Microsoft Authenticator o Authy).</li>
          <li>Tocá el botón y escaneá el código QR.</li>
          <li>Escribí el código de 6 números que muestra la app.</li>
        </ol>
        <Boton type="button" onClick={empezar} disabled={cargando} data-testid="mfa-empezar">{cargando ? "Generando…" : "Activar la verificación"}</Boton>
      </div>
    );
  }
  return (
    <form onSubmit={(ev) => { ev.preventDefault(); confirmar(); }} className="space-y-4" noValidate>
      {error ? <Aviso tipo="error">{error}</Aviso> : null}
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={paso.qr} alt="Código QR para tu app autenticadora" className="mx-auto h-48 w-48 rounded-xl border border-slate-200 bg-white p-2" data-testid="mfa-qr" />
      <p className="text-center text-xs text-slate-500">¿No podés escanear? Escribí esta clave en la app: <b data-testid="mfa-secreto" className="break-all text-slate-800">{paso.secreto}</b></p>
      <label htmlFor="codigo" className="block text-sm font-medium text-slate-700">Código de 6 números</label>
      <input id="codigo" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={codigo} onChange={(ev) => setCodigo(ev.target.value.replace(/\D/g, ""))} className={campo} data-testid="mfa-codigo" />
      <Boton type="submit" disabled={cargando} data-testid="mfa-confirmar">{cargando ? "Verificando…" : "Confirmar y activar"}</Boton>
    </form>
  );
}

/** Entrar con el código de la app (cuando ya está activada y la sesión todavía no pasó el segundo paso). */
export function VerificarMfa({ factorId, destino }: { factorId: string; destino: string }) {
  const router = useRouter();
  const [codigo, setCodigo] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);
  async function enviar() {
    const ok = codigoTotpSchema.safeParse(codigo);
    if (!ok.success) { setError(ok.error.issues[0]!.message); return; }
    setError(null); setCargando(true);
    const { error: e } = await createClient().auth.mfa.challengeAndVerify({ factorId, code: ok.data });
    setCargando(false);
    if (e) { console.error("[mfa] verificar:", e.message); setError(e.status === 429 ? "Hiciste demasiados intentos. Esperá unos minutos y probá de nuevo." : "Ese código no coincide. Probá con el código actual de tu app."); setCodigo(""); return; }
    router.push(destino); router.refresh();
  }
  return (
    <form onSubmit={(ev) => { ev.preventDefault(); enviar(); }} className="space-y-4" noValidate>
      {error ? <Aviso tipo="error">{error}</Aviso> : null}
      <label htmlFor="codigo" className="block text-sm font-medium text-slate-700">Código de tu app autenticadora</label>
      <input id="codigo" inputMode="numeric" autoComplete="one-time-code" maxLength={6} value={codigo} onChange={(ev) => setCodigo(ev.target.value.replace(/\D/g, ""))} className={campo} data-testid="mfa-codigo" />
      <Boton type="submit" disabled={cargando} data-testid="mfa-entrar">{cargando ? "Verificando…" : "Entrar"}</Boton>
    </form>
  );
}

/** Perdí el celular: contraseña + código de respaldo. */
export function RecuperarMfa() {
  const [e, accion, pend] = useActionState<EstadoSeg, FormData>(recuperarMfa, undefined);
  const [codigo, setCodigo] = useState("");
  return (
    <form action={accion} className="space-y-3" noValidate>
      {e?.error ? <Aviso tipo="error">{e.error}</Aviso> : null}
      <label htmlFor="codigo-respaldo" className="block text-sm font-medium text-slate-700">Código de respaldo (12 caracteres)</label>
      <input id="codigo-respaldo" name="codigo" value={codigo} onChange={(ev) => setCodigo(ev.target.value)} placeholder="1a2b-3c4d-5e6f" autoComplete="off" data-testid="mfa-respaldo"
        className="block h-12 w-full rounded-xl border border-slate-300 px-4 text-base outline-none focus:border-marca focus:ring-2 focus:ring-marca/20" />
      {e?.campos?.codigo ? <p className="text-sm text-red-600">{e.campos.codigo[0]}</p> : null}
      <Boton type="submit" variante="secundario" disabled={pend} data-testid="mfa-usar-respaldo">{pend ? "Verificando…" : "Usar código de respaldo"}</Boton>
    </form>
  );
}
