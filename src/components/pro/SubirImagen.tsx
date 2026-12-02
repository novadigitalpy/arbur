"use client";

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { subirArchivo } from "@/lib/archivos";
import { createClient } from "@/lib/supabase/client";

type Props = {
  bucket: "avatares" | "trabajos" | "verificaciones";
  prefijo: string;
  etiqueta: string;
  ayuda?: string;
  maxLado: number;
  permitirPdf?: boolean;
  /** Server action que registra la ruta ya subida. */
  registrar: (ruta: string) => Promise<{ error?: string } | undefined>;
  capturar?: "user" | "environment";
};

/** Elegir/sacar una foto → se achica en el celular → se sube directo a Storage → se registra. */
export function SubirImagen({ bucket, prefijo, etiqueta, ayuda, maxLado, permitirPdf, registrar, capturar }: Props) {
  const ref = useRef<HTMLInputElement>(null);
  const router = useRouter();
  const [estado, setEstado] = useState<"quieto" | "subiendo">("quieto");
  const [error, setError] = useState<string | null>(null);

  async function alElegir(e: React.ChangeEvent<HTMLInputElement>) {
    const archivo = e.target.files?.[0];
    e.target.value = "";
    if (!archivo) return;
    setError(null);
    setEstado("subiendo");
    let ruta: string | null = null;
    try {
      ruta = await subirArchivo({ bucket, prefijo, archivo, maxLado, permitirPdf });
      const r = await registrar(ruta);
      if (r?.error) {
        await createClient().storage.from(bucket).remove([ruta]);
        throw new Error(r.error);
      }
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "No pudimos subir el archivo.");
    } finally {
      setEstado("quieto");
    }
  }

  return (
    <div>
      <input ref={ref} type="file" className="sr-only" aria-label={etiqueta} tabIndex={-1} data-testid={`subir-${prefijo}`}
        accept={permitirPdf ? "image/jpeg,image/png,image/webp,application/pdf" : "image/jpeg,image/png,image/webp"} capture={capturar} onChange={alElegir} />
      <button type="button" disabled={estado === "subiendo"} onClick={() => ref.current?.click()}
        className="inline-flex h-12 w-full items-center justify-center rounded-xl border-2 border-dashed border-marca/50 bg-marca-tinte px-4 text-base font-semibold text-marca-oscuro hover:bg-violet-100 disabled:opacity-60 sm:w-auto">
        {estado === "subiendo" ? "Subiendo…" : `📷 ${etiqueta}`}
      </button>
      {ayuda ? <p className="mt-1 text-xs text-slate-500">{ayuda}</p> : null}
      {error ? <p role="alert" className="mt-2 text-sm text-red-600">{error}</p> : null}
    </div>
  );
}
