import { describe, expect, it } from "vitest";
import { clasificarErrorIntercambio, clasificarErrorProveedor, redactar } from "./auth-callback";

const q = (s: string) => new URLSearchParams(s);

describe("clasificarErrorProveedor", () => {
  it("sin error en la URL devuelve null (retorno normal con code)", () => {
    expect(clasificarErrorProveedor(q("code=abc&next=%2Fcuenta"))).toBeNull();
    expect(clasificarErrorProveedor(q(""))).toBeNull();
  });

  it("CASO REAL: Supabase no pudo canjear el código con Google (client secret inválido) -> google_fallo", () => {
    const r = clasificarErrorProveedor(
      q("error=server_error&error_code=unexpected_failure&error_description=Unable+to+exchange+external+code%3A+4%2F0AbCdEf123")
    );
    expect(r?.clave).toBe("google_fallo");
    expect(r?.detalle).toMatch(/Unable to exchange external code/);
  });

  it("cancelar en Google o falta de permiso -> google_cancelado", () => {
    expect(clasificarErrorProveedor(q("error=access_denied&error_description=Access+denied"))?.clave).toBe("google_cancelado");
  });

  it("enlace de correo vencido (confirmación/recuperación) conserva el mensaje 'venció o ya se usó'", () => {
    expect(clasificarErrorProveedor(q("error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired"))?.clave).toBe("callback");
  });

  it("cualquier otro error del proveedor -> google_fallo", () => {
    expect(clasificarErrorProveedor(q("error=invalid_request&error_code=bad_oauth_state"))?.clave).toBe("google_fallo");
  });

  it("el detalle para el log NUNCA incluye el código de autorización de Google", () => {
    const r = clasificarErrorProveedor(q("error=server_error&error_description=Unable+to+exchange+external+code%3A+4%2F0AX4XfWhSECRETO"));
    expect(r?.detalle).not.toMatch(/SECRETO|4\/0AX4/);
    expect(r?.detalle).toContain("<codigo>");
  });
});

describe("clasificarErrorIntercambio", () => {
  it("falta la cookie del verificador PKCE -> navegador", () => {
    expect(clasificarErrorIntercambio({ message: "PKCE code verifier not found in storage." })).toBe("navegador");
  });
  it("código inválido, vencido o ya usado -> callback", () => {
    expect(clasificarErrorIntercambio({ message: "invalid flow state, no valid flow state found" })).toBe("callback");
    expect(clasificarErrorIntercambio(null)).toBe("callback");
  });
});

describe("redactar", () => {
  it("oculta códigos de Google, JWT, claves de Supabase y secretos de Google", () => {
    const t = "code 4/0AbCdEf_123 jwt eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxIn0.firma key sb_secret_abc123 sec GOCSPX-abc_DEF";
    const r = redactar(t, 500);
    for (const malo of ["AbCdEf", "eyJhbGci", "sb_secret_abc123", "GOCSPX-abc"]) expect(r).not.toContain(malo);
  });
  it("trunca los textos largos", () => expect(redactar("x".repeat(1000)).length).toBe(220));
});
