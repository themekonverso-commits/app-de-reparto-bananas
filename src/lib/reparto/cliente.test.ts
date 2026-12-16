import { afterEach, describe, expect, it, vi } from "vitest";
import { ErrorReparto, mensajeDe, reparto } from "./cliente";

const responder = (estado: number, cuerpo: unknown) => vi.fn(async () => new Response(JSON.stringify(cuerpo), { status: estado, headers: { "Content-Type": "application/json" } }));

afterEach(() => vi.unstubAllGlobals());

describe("cliente de la API de reparto", () => {
  it("las escrituras llevan la clave de idempotencia que se le pasa; las lecturas, ninguna", async () => {
    const f = responder(200, { delivery: { id: "A" } });
    vi.stubGlobal("fetch", f);
    await reparto("POST", "entregas/A/entregar", { idem: "clave-1" });
    await reparto("GET", "entregas?estado=hoy");
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/reparto/entregas/A/entregar");
    expect((init.headers as Record<string, string>)["Idempotency-Key"]).toBe("clave-1");
    expect(((f.mock.calls[1] as unknown as [string, RequestInit])[1].headers as Record<string, string>)["Idempotency-Key"]).toBeUndefined();
  });

  it("sin red da un error de estado 0 con mensaje en español", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))));
    const e = (await reparto("GET", "yo").catch((x: unknown) => x)) as ErrorReparto;
    expect(e).toBeInstanceOf(ErrorReparto);
    expect(e).toMatchObject({ estado: 0, codigo: "sin_conexion" });
    expect(e.message).toMatch(/^Sin conexión/);
  });

  it("traduce los códigos de Konpify a frases claras", async () => {
    vi.stubGlobal("fetch", responder(403, { error: { codigo: "no_es_tu_entrega", mensaje: "forbidden" } }));
    await expect(reparto("POST", "entregas/A/entregar")).rejects.toMatchObject({ estado: 403, message: "Este pedido ya no es tuyo." });
  });

  it("nunca enseña un error en blanco ni en inglés por defecto", () => {
    expect(mensajeDe(500, "error_interno")).toMatch(/no responde/);
    expect(mensajeDe(429, "x")).toMatch(/Demasiados/);
    expect(mensajeDe(400, "raro")).toBe("Algo ha fallado. Inténtalo de nuevo.");
    expect(mensajeDe(422, "cobro_pendiente", "x")).toBe("Cobra el pedido antes de entregarlo.");
  });
});
