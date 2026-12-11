import { beforeEach, describe, expect, it } from "vitest";
import { START_ID } from "./route";
import { useRoute } from "./store";

const plazaNueva = { label: "Plaza Nueva", location: { lat: 37.389, lng: -5.9956 } };
const matrix = { ids: [START_ID], seconds: [[0]], source: "local" as const };

describe("la matriz de tiempos guardada", () => {
  beforeEach(() => {
    useRoute.setState({ start: plazaNueva, stops: [], matrix, optimized: true });
  });

  it("se descarta si la salida cambia de sitio", () => {
    useRoute.getState().setStart({ label: "Dos Hermanas", location: { lat: 37.283, lng: -5.92 } });
    expect(useRoute.getState().matrix).toBeNull();
  });

  it("se conserva si la salida solo cambia de nombre", () => {
    useRoute.getState().setStart({ ...plazaNueva, label: "Casa" });
    expect(useRoute.getState().matrix).toBe(matrix);
  });

  it("se descarta si una parada cambia de sitio, no si cambia otra cosa", () => {
    useRoute.getState().addStop({ label: "Feria 45", location: { lat: 37.3977, lng: -5.9916 } });
    const id = useRoute.getState().stops[0].id;
    useRoute.setState({ matrix });
    useRoute.getState().updateStop(id, { serviceMinutes: 5 });
    expect(useRoute.getState().matrix).toBe(matrix);
    useRoute.getState().updateStop(id, { location: { lat: 37.39, lng: -5.99 } });
    expect(useRoute.getState().matrix).toBeNull();
  });
});

describe("la misma dirección dos veces", () => {
  beforeEach(() => {
    useRoute.setState({ start: plazaNueva, stops: [], matrix: null, optimized: false });
  });

  it("suma un paquete a la parada en vez de repetirla", () => {
    const feria = { label: "Calle Feria 45, Sevilla", location: { lat: 37.3977, lng: -5.9916 }, placeId: "cat:12:45" };
    expect(useRoute.getState().addStop(feria)).toMatchObject({ ok: true });
    expect(useRoute.getState().addStop(feria)).toMatchObject({ ok: true, merged: 2 });
    expect(useRoute.getState().addStop({ ...feria, placeId: undefined })).toMatchObject({ ok: true, merged: 3 });
    const stops = useRoute.getState().stops;
    expect(stops).toHaveLength(1);
    expect(stops[0].packages).toBe(3);
  });

  it("una entrega ya hecha no se reutiliza", () => {
    const feria = { label: "Calle Feria 45, Sevilla", location: { lat: 37.3977, lng: -5.9916 } };
    useRoute.getState().addStop(feria);
    useRoute.getState().updateStop(useRoute.getState().stops[0].id, { done: true });
    expect(useRoute.getState().addStop(feria)).toMatchObject({ ok: true });
    expect(useRoute.getState().stops).toHaveLength(2);
  });
});
