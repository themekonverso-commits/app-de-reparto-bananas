import { beforeEach, describe, expect, it } from "vitest";
import { createRoute, deleteRoute, duplicateRoute, openRoute, startRouteSync } from "./routeActions";
import { useRoutes } from "./routes";
import { useRoute } from "./store";

const feria = { label: "Calle Feria 45, Sevilla", location: { lat: 37.3977, lng: -5.9916 } };
const sierpes = { label: "Calle Sierpes 10, Sevilla", location: { lat: 37.3921, lng: -5.9948 } };

describe("menú de rutas", () => {
  let stop: () => void;
  beforeEach(() => {
    stop?.();
    useRoutes.setState({ routes: [], currentId: null });
    useRoute.setState({ start: null, stops: [], matrix: null, optimized: false });
    useRoute.getState().addStop(feria);
    stop = startRouteSync();
  });

  it("la ruta que ya había se guarda como la de hoy y sigue guardándose", () => {
    const [today] = useRoutes.getState().routes;
    expect(today.data.stops.map((s) => s.label)).toEqual([feria.label]);
    useRoute.getState().addStop(sierpes);
    expect(useRoutes.getState().routes[0].data.stops).toHaveLength(2);
  });

  it("crear una ruta la deja abierta y vacía; volver a la anterior recupera sus paradas", () => {
    const first = useRoutes.getState().currentId!;
    const second = createRoute({ name: "Tarde", date: "2026-12-05" });
    expect(useRoute.getState().stops).toEqual([]);
    expect(useRoutes.getState().currentId).toBe(second.id);
    useRoute.getState().addStop(sierpes);
    openRoute(first);
    expect(useRoute.getState().stops.map((s) => s.label)).toEqual([feria.label]);
    openRoute(second.id);
    expect(useRoute.getState().stops.map((s) => s.label)).toEqual([sierpes.label]);
  });

  it("copiar paradas a una ruta nueva y duplicar", () => {
    const first = useRoutes.getState().currentId!;
    useRoute.getState().updateStop(useRoute.getState().stops[0].id, { done: true, outcome: "failed" });
    createRoute({ date: "2026-12-06", stops: useRoute.getState().stops });
    expect(useRoute.getState().stops[0]).toMatchObject({ label: feria.label, done: false });
    duplicateRoute(first);
    expect(useRoutes.getState().routes).toHaveLength(3);
    expect(useRoute.getState().stops).toHaveLength(1);
  });

  it("borrar la ruta abierta abre otra; borrar la última crea una nueva vacía", () => {
    const first = useRoutes.getState().currentId!;
    const second = createRoute({ date: "2026-12-06" });
    deleteRoute(second.id);
    expect(useRoutes.getState().currentId).toBe(first);
    expect(useRoute.getState().stops).toHaveLength(1);
    deleteRoute(first);
    expect(useRoutes.getState().routes).toHaveLength(1);
    expect(useRoute.getState().stops).toEqual([]);
  });
});
