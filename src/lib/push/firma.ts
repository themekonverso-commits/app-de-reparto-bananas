import { createHmac, timingSafeEqual } from "node:crypto";

/**
 * Firma de los webhooks de Konpify: cabecera `X-Konpify-Signature: t=<marca>,v1=<hex>`, donde
 * v1 = HMAC-SHA256(secreto, "<marca>.<cuerpo>"). Se rechaza si la marca tiene más de 5 minutos.
 */
export function firmaKonpifyValida(secreto: string, cabecera: string | null, cuerpo: string, ahoraSeg = Math.floor(Date.now() / 1000), toleranciaSeg = 300): boolean {
  if (!secreto || !cabecera) return false;
  const partes = Object.fromEntries(cabecera.split(",").map((p) => p.trim().split("=") as [string, string]));
  const marca = Number(partes.t);
  const firma = partes.v1 ?? "";
  if (!Number.isFinite(marca) || Math.abs(ahoraSeg - marca) > toleranciaSeg || !/^[0-9a-f]{64}$/.test(firma)) return false;
  const esperada = createHmac("sha256", secreto).update(`${marca}.${cuerpo}`).digest();
  return timingSafeEqual(esperada, Buffer.from(firma, "hex"));
}
