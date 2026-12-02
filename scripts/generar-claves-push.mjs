// Genera las claves para los avisos push y el despachador. Ejecutalo UNA vez, en tu computadora, y guardá el resultado
// en un lugar seguro (nunca en el repositorio ni en el chat). Uso: node scripts/generar-claves-push.mjs
import { createHash, randomBytes } from "node:crypto";
import { generateVAPIDKeys } from "web-push";

const vapid = generateVAPIDKeys();
const secreto = randomBytes(32).toString("hex");
const hash = createHash("sha256").update(secreto).digest("hex");
console.log(`
Variables de entorno para el hosting (Vercel → Settings → Environment Variables):
  NEXT_PUBLIC_VAPID_PUBLIC_KEY=${vapid.publicKey}
  VAPID_PRIVATE_KEY=${vapid.privateKey}
  VAPID_SUBJECT=mailto:contacto@TU-DOMINIO
  DESPACHADOR_SECRETO=${secreto}

Y en la base de datos (SQL editor de Supabase del entorno que corresponda) guardá SOLO el hash del secreto:
  insert into private.despachador (id, secreto_hash) values (true, '${hash}')
    on conflict (id) do update set secreto_hash = excluded.secreto_hash;

(También podés generar el secreto desde Admin → Avisos → "Generar clave nueva del despachador".)
`);
