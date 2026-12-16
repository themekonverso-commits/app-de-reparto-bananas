import { describe, expect, it } from "vitest";
import { ErrorReparto } from "./cliente";
import { almacenMemoria, crearCola, esperaReintento, esTransitorio, type AccionCola } from "./cola";

const sinRed = () => new ErrorReparto(0, "sin_conexion", "Sin conexión.");

function montar(inicial: AccionCola[] = []) {
  const almacen = almacenMemoria(inicial);
  const estado = { red: true, rechazo: null as ErrorReparto | null, unaVez: false };
  const enviadas: string[] = [];
  const confirmadas: string[] = [];
  const rechazadas: string[] = [];
  const temporizadores: { fn: () => void; ms: number }[] = [];
  const cola = crearCola<{ ok: true }>({
    almacen,
    async enviar(a) {
      if (!estado.red) throw sinRed();
      const no = estado.rechazo;
      if (no) {
        if (estado.unaVez) estado.rechazo = null;
        throw no;
      }
      enviadas.push(`${a.entregaId}:${a.accion}:${a.clave}`);
      return { ok: true };
    },
    alConfirmar: (a) => confirmadas.push(a.clave),
    alRechazar: (a, e) => rechazadas.push(`${a.clave}:${e.codigo}`),
    programar: (fn, ms) => temporizadores.push({ fn, ms }),
    cancelar: () => undefined,
  });
  return { cola, almacen, estado, enviadas, confirmadas, rechazadas, temporizadores };
}

describe("cola de acciones", () => {
  it("con señal, la acción sale al momento y no queda nada guardado", async () => {
    const m = montar();
    expect(await m.cola.encolar({ clave: "k1", entregaId: "A", accion: "aceptar" })).toBe("enviada");
    expect(m.enviadas).toEqual(["A:aceptar:k1"]);
    expect(await m.almacen.todas()).toEqual([]);
  });

  it("sin señal se queda en cola, guardada en el teléfono, y sale al volver con la misma clave", async () => {
    const m = montar();
    m.estado.red = false;
    expect(await m.cola.encolar({ clave: "k1", entregaId: "A", accion: "aceptar" })).toBe("en_cola");
    expect(await m.cola.encolar({ clave: "k2", entregaId: "B", accion: "entregar" })).toBe("en_cola");
    expect((await m.almacen.todas()).map((a) => a.clave).sort()).toEqual(["k1", "k2"]);
    expect(m.enviadas).toEqual([]);

    m.estado.red = true;
    await m.cola.despertar();
    expect(m.enviadas).toEqual(["A:aceptar:k1", "B:entregar:k2"]);
    expect(m.confirmadas).toEqual(["k1", "k2"]);
    expect(await m.almacen.todas()).toEqual([]);
    // Despertar otra vez no repite nada.
    await m.cola.despertar();
    expect(m.enviadas).toHaveLength(2);
  });

  it("no deja encolar un paso de un pedido que tiene otro sin confirmar", async () => {
    const m = montar();
    m.estado.red = false;
    await m.cola.encolar({ clave: "k1", entregaId: "A", accion: "llegar" });
    await expect(m.cola.encolar({ clave: "k2", entregaId: "A", accion: "cobrar", cuerpo: { metodo: "efectivo" } })).rejects.toMatchObject({ codigo: "pendiente_de_enviar" });
    expect(m.cola.pendientes()).toHaveLength(1);
  });

  it("reintenta con espera creciente y vuelve a empezar tras un envío bueno", async () => {
    const m = montar();
    m.estado.red = false;
    await m.cola.encolar({ clave: "k1", entregaId: "A", accion: "aceptar" });
    expect(m.temporizadores.at(-1)?.ms).toBe(2000);
    m.temporizadores.at(-1)!.fn();
    await new Promise((r) => setTimeout(r, 0));
    expect(m.temporizadores.at(-1)?.ms).toBe(4000);
    m.temporizadores.at(-1)!.fn();
    await new Promise((r) => setTimeout(r, 0));
    expect(m.temporizadores.at(-1)?.ms).toBe(8000);
    expect(esperaReintento(20)).toBe(60_000);
  });

  it("recupera lo guardado al abrir la app y lo envía en el orden en que se hizo", async () => {
    const m = montar([
      { clave: "k2", entregaId: "B", accion: "entregar", orden: 2 },
      { clave: "k1", entregaId: "A", accion: "aceptar", orden: 1 },
    ]);
    await m.cola.vaciar();
    expect(m.enviadas).toEqual(["A:aceptar:k1", "B:entregar:k2"]);
  });

  it("si Konpify dice que no al momento, el error llega a quien pulsó y no se queda en cola", async () => {
    const m = montar();
    m.estado.rechazo = new ErrorReparto(403, "no_es_tu_entrega", "Este pedido ya no es tuyo.");
    await expect(m.cola.encolar({ clave: "k1", entregaId: "A", accion: "entregar" })).rejects.toMatchObject({ codigo: "no_es_tu_entrega" });
    expect(m.cola.pendientes()).toEqual([]);
    expect(m.rechazadas).toEqual([]);
  });

  it("si lo rechaza al salir de la cola, se avisa aparte y sigue con las demás", async () => {
    const m = montar();
    m.estado.red = false;
    await m.cola.encolar({ clave: "k1", entregaId: "A", accion: "entregar" });
    await m.cola.encolar({ clave: "k2", entregaId: "B", accion: "aceptar" });
    m.estado.red = true;
    m.estado.rechazo = new ErrorReparto(409, "transicion_no_valida", "No toca.");
    m.estado.unaVez = true;
    await m.cola.despertar();
    expect(m.rechazadas).toEqual(["k1:transicion_no_valida"]);
    expect(m.enviadas).toEqual(["B:aceptar:k2"]);
    expect(m.cola.pendientes()).toEqual([]);
  });

  it("distingue lo que se reintenta de lo que no", () => {
    expect(esTransitorio(sinRed())).toBe(true);
    expect(esTransitorio(new ErrorReparto(502, "konpify_no_responde", ""))).toBe(true);
    expect(esTransitorio(new ErrorReparto(401, "sesion_no_valida", ""))).toBe(true);
    expect(esTransitorio(new ErrorReparto(403, "no_es_tu_entrega", ""))).toBe(false);
    expect(esTransitorio(new ErrorReparto(422, "cobro_pendiente", ""))).toBe(false);
  });
});
