/** Utilidades de archivos para el NAVEGADOR: achica fotos del celular y las sube directo a Storage. */
import { createClient } from "@/lib/supabase/client";

export const MAX_BYTES = 5 * 1024 * 1024;

export async function achicarImagen(archivo: File, maxLado: number): Promise<Blob> {
  const bmp = await createImageBitmap(archivo, { imageOrientation: "from-image" });
  const escala = Math.min(1, maxLado / Math.max(bmp.width, bmp.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bmp.width * escala);
  canvas.height = Math.round(bmp.height * escala);
  canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
  bmp.close();
  const blob = await new Promise<Blob | null>((ok) => canvas.toBlob(ok, "image/jpeg", 0.85));
  if (!blob) throw new Error("No se pudo procesar la imagen.");
  return blob;
}

/** Sube a `<uid>/<prefijo>-<uuid>.<ext>`. Devuelve la ruta. Lanza un Error con mensaje para mostrar. */
export async function subirArchivo(opts: { bucket: string; prefijo: string; archivo: File; maxLado: number; permitirPdf?: boolean }): Promise<string> {
  const supabase = createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) throw new Error("Tu sesión venció. Ingresá de nuevo.");
  let cuerpo: Blob = opts.archivo;
  let ext = "jpg";
  let tipo = "image/jpeg";
  if (opts.archivo.type === "application/pdf") {
    if (!opts.permitirPdf) throw new Error("Subí una foto (JPG, PNG o WebP).");
    ext = "pdf"; tipo = "application/pdf";
  } else if (/^image\//.test(opts.archivo.type)) {
    try { cuerpo = await achicarImagen(opts.archivo, opts.maxLado); }
    catch { throw new Error("No pudimos leer esa imagen. Probá con otra foto."); }
  } else {
    throw new Error("Formato no permitido. Subí una foto (JPG, PNG o WebP).");
  }
  if (cuerpo.size > MAX_BYTES) throw new Error("El archivo pesa más de 5 MB. Probá con uno más liviano.");
  const ruta = `${user.id}/${opts.prefijo}-${crypto.randomUUID()}.${ext}`;
  const { error } = await supabase.storage.from(opts.bucket).upload(ruta, cuerpo, { contentType: tipo, upsert: false });
  if (error) { console.error("[subida]", error.message); throw new Error("No pudimos subir el archivo. Probá de nuevo."); }
  return ruta;
}
