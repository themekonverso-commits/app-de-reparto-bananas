import type { Entrega } from "./tipos";

/** 1250 → «12,50 €». */
export function euros(cents: number, moneda = "EUR"): string {
  return new Intl.NumberFormat("es-ES", { style: "currency", currency: moneda }).format(cents / 100);
}

/** Hora del pedido en la zona de la tienda: «21:05». */
export function hora(iso: string | null | undefined, zona = "Europe/Madrid"): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return new Intl.DateTimeFormat("es-ES", { hour: "2-digit", minute: "2-digit", timeZone: zona }).format(d);
}

/** Zonas de Sevilla por código postal, para leer la tarjeta de un vistazo. Aproximadas: el código postal manda. */
const ZONAS: Record<string, string> = {
  "41001": "Centro", "41002": "Centro · Alameda", "41003": "Centro · Feria", "41004": "Centro · Santa Cruz",
  "41005": "Nervión", "41006": "Cerro · Amate", "41007": "San Pablo · Santa Clara", "41008": "Macarena",
  "41009": "Macarena", "41010": "Triana", "41011": "Los Remedios", "41012": "Heliópolis · Bami",
  "41013": "El Porvenir · Tiro de Línea", "41014": "Bellavista", "41015": "Pino Montano", "41016": "Torreblanca",
  "41017": "Alcosa", "41018": "Nervión · San Bernardo", "41019": "Sevilla Este", "41020": "Sevilla Este",
  "41092": "La Cartuja", "41900": "Camas", "41920": "San Juan de Aznalfarache", "41940": "Tomares",
  "41950": "Castilleja de la Cuesta", "41089": "Montequinto",
};

/** «Triana · 41010», o el código postal y la ciudad si no se conoce la zona. */
export function zona(area: Entrega["area"]): string {
  const cp = (area.zip ?? "").trim();
  const nombre = ZONAS[cp];
  if (nombre) return `${nombre} · ${cp}`;
  return [cp, area.city].filter(Boolean).join(" · ") || "Zona sin indicar";
}

/**
 * Teléfono limpio y con prefijo, solo cifras: «612 34 56 78» → «34612345678». Los números españoles de
 * 9 cifras reciben el 34; los que ya traen prefijo (+57…, 0034…) se respetan. Devuelve null si no vale.
 */
export function telefono(crudo: string | null | undefined): string | null {
  if (!crudo) return null;
  const conMas = crudo.trim().startsWith("+");
  let n = crudo.replace(/\D/g, "");
  if (n.startsWith("00")) n = n.slice(2);
  else if (!conMas && n.length === 9 && /^[6789]/.test(n)) n = `34${n}`;
  return n.length >= 9 && n.length <= 15 ? n : null;
}

export const enlaceLlamar = (n: string) => `tel:+${n}`;
export const TEXTO_WHATSAPP = "Hola, soy el repartidor de banana's, voy con tu pedido";
export const enlaceWhatsApp = (n: string) => `https://wa.me/${n}?text=${encodeURIComponent(TEXTO_WHATSAPP)}`;

/** Lo que hay que cobrar en la puerta, o null si ya está pagado. */
export function cobro(e: Pick<Entrega, "payment" | "currency">): string | null {
  if (e.payment.paid || e.payment.to_collect_cents <= 0) return null;
  return `Cobrar ${euros(e.payment.to_collect_cents, e.currency)}${e.payment.method === "cash_on_delivery" ? " en efectivo" : ""}`;
}

/**
 * Cuántos vasos lleva. Con el detalle a la vista se cuentan las líneas que son un vaso o una ensalada;
 * sin él (antes de aceptar) solo se sabe el número de artículos.
 */
export function resumenArticulos(e: Pick<Entrega, "items_count" | "line_items">): string {
  const vasos = (e.line_items ?? []).filter((l) => /vaso|ensalada|bowl/i.test(l.title)).reduce((s, l) => s + l.quantity, 0);
  if (vasos > 0) return vasos === 1 ? "1 vaso" : `${vasos} vasos`;
  return e.items_count === 1 ? "1 artículo" : `${e.items_count} artículos`;
}

/** Dirección en dos líneas: calle y número; piso, puerta y código postal. */
export function direccion(a: Entrega["address"]): { calle: string; resto: string } {
  if (!a) return { calle: "", resto: "" };
  return { calle: a.address1 ?? "", resto: [a.address2, [a.zip, a.city].filter(Boolean).join(" ")].filter(Boolean).join(" · ") };
}

/** Los atributos del pedido (nombre en el vaso, etc.) como pares legibles; ignora los de pago, que van aparte. */
export function atributos(crudo: unknown): { clave: string; valor: string }[] {
  const pares: [string, unknown][] = Array.isArray(crudo)
    ? crudo.flatMap((a) => (a && typeof a === "object" ? [[String((a as { key?: unknown; name?: unknown }).key ?? (a as { name?: unknown }).name ?? ""), (a as { value?: unknown }).value] as [string, unknown]] : []))
    : crudo && typeof crudo === "object"
      ? Object.entries(crudo as Record<string, unknown>)
      : [];
  return pares
    .filter(([k, v]) => k && v != null && String(v).trim() !== "" && !/^(paga_con|cambio)$/.test(k))
    .map(([k, v]) => ({ clave: k.replace(/^nombre_bowl_(\d+)$/, "Nombre en el vaso $1").replace(/_/g, " "), valor: String(v) }));
}
