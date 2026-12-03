// Misma prueba para k6 (https://k6.io): k6 run -e BASE=https://staging.ejemplo.com scripts/carga/k6.js
// Objetivo acordado: 100 usuarios simultáneos, p95 < 800 ms, 0 errores 5xx. Solo páginas públicas de lectura.
import http from "k6/http";
import { check, sleep } from "k6";

export const options = {
  stages: [{ duration: "30s", target: 100 }, { duration: "2m", target: 100 }, { duration: "20s", target: 0 }],
  thresholds: { http_req_duration: ["p(95)<800"], http_req_failed: ["rate<0.001"] },
};
const BASE = __ENV.BASE || "http://localhost:3100";
const RUTAS = ["/", "/servicios", "/como-funciona", "/api/salud"];

export default function escenario() {
  const r = http.get(BASE + RUTAS[Math.floor(Math.random() * RUTAS.length)]);
  check(r, { "sin 5xx": (x) => x.status < 500 });
  sleep(0.2 + Math.random() * 0.4);
}
