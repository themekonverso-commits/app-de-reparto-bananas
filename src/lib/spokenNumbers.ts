/**
 * Números dichos en voz alta → cifras: "Feria cuarenta y cinco" → "Feria 45",
 * "caja número ocho" → "caja número 8", "mil doscientos" → "1200".
 *
 * El dictado del navegador a veces escribe los números en letra. Para direcciones y notas
 * se quieren en cifras. No se tocan "un"/"una" sueltos (son artículos: "una caja azul")
 * ni el pueblo "Dos Hermanas".
 */

const strip = (w: string) =>
  w
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase();

/** Valor y "nivel" de cada palabra: 1 unidades, 2 de 10 a 29, 3 decenas, 4 centenas. */
const WORDS: Record<string, [value: number, level: number]> = {};
const add = (level: number, list: [string, number][]) => list.forEach(([w, v]) => (WORDS[w] = [v, level]));
add(1, [
  ["cero", 0],
  ["uno", 1],
  ["un", 1],
  ["una", 1],
  ["dos", 2],
  ["tres", 3],
  ["cuatro", 4],
  ["cinco", 5],
  ["seis", 6],
  ["siete", 7],
  ["ocho", 8],
  ["nueve", 9],
]);
add(2, [
  ["diez", 10],
  ["once", 11],
  ["doce", 12],
  ["trece", 13],
  ["catorce", 14],
  ["quince", 15],
  ["dieciseis", 16],
  ["diecisiete", 17],
  ["dieciocho", 18],
  ["diecinueve", 19],
  ["veinte", 20],
  ["veintiuno", 21],
  ["veintiun", 21],
  ["veintiuna", 21],
  ["veintidos", 22],
  ["veintitres", 23],
  ["veinticuatro", 24],
  ["veinticinco", 25],
  ["veintiseis", 26],
  ["veintisiete", 27],
  ["veintiocho", 28],
  ["veintinueve", 29],
]);
add(3, [
  ["treinta", 30],
  ["cuarenta", 40],
  ["cincuenta", 50],
  ["sesenta", 60],
  ["setenta", 70],
  ["ochenta", 80],
  ["noventa", 90],
]);
add(4, [
  ["cien", 100],
  ["ciento", 100],
  ["doscientos", 200],
  ["doscientas", 200],
  ["trescientos", 300],
  ["trescientas", 300],
  ["cuatrocientos", 400],
  ["cuatrocientas", 400],
  ["quinientos", 500],
  ["quinientas", 500],
  ["seiscientos", 600],
  ["seiscientas", 600],
  ["setecientos", 700],
  ["setecientas", 700],
  ["ochocientos", 800],
  ["ochocientas", 800],
  ["novecientos", 900],
  ["novecientas", 900],
]);

/** Una palabra de número suelta, sin compuestos: "cinco" → 5, "veintiocho" → 28. */
export function numberWord(word: string): number | null {
  return WORDS[strip(word)]?.[0] ?? null;
}

/** Lee un número que empieza en tokens[i]. Devuelve su valor y cuántas palabras ocupa. */
function readNumber(tokens: string[], i: number): { value: number; length: number } | null {
  let total = 0; // miles ya cerrados
  let current = 0;
  let level = 99; // nivel de la última pieza: cada pieza debe ser de nivel menor
  let j = i;
  let used = 0;
  let pendingY = false;
  while (j < tokens.length) {
    const w = strip(tokens[j]);
    if (w === "y" && level === 3 && !pendingY) {
      pendingY = true;
      j++;
      continue;
    }
    if (w === "mil" && total === 0 && (used === 0 || current > 0)) {
      total = (current || 1) * 1000;
      current = 0;
      level = 99;
      used = j + 1 - i;
      j++;
      continue;
    }
    const hit = WORDS[w];
    // tras "treinta y" solo vale una unidad; tras una decena sin "y", o tras 10-29, nada más
    if (!hit || hit[1] >= level || level === 2 || (pendingY && hit[1] !== 1) || (level === 3 && !pendingY)) break;
    current += hit[0];
    level = hit[1];
    pendingY = false;
    used = j + 1 - i;
    j++;
  }
  if (used === 0) return null;
  return { value: total + current, length: used };
}

export function spokenNumbersToDigits(text: string): string {
  // Se conservan los espacios y signos tal cual; solo se sustituyen las palabras.
  const parts = text.split(/(\s+)/);
  const words: { text: string; at: number }[] = [];
  parts.forEach((p, at) => {
    if (p && !/^\s+$/.test(p)) words.push({ text: p, at });
  });
  const tokens = words.map((w) => w.text.replace(/[.,;:!?]+$/, ""));
  const out = [...parts];
  let k = 0;
  while (k < tokens.length) {
    const w = strip(tokens[k]);
    const next = strip(tokens[k + 1] ?? "");
    const found = readNumber(tokens, k);
    const articleOnly = found && found.length === 1 && (w === "un" || w === "una");
    const town = w === "dos" && next === "hermanas";
    if (!found || articleOnly || town) {
      k++;
      continue;
    }
    const first = words[k].at;
    const last = words[k + found.length - 1];
    const trailing = last.text.slice(tokens[k + found.length - 1].length); // coma o punto final
    out[first] = `${found.value}${trailing}`;
    for (let x = first + 1; x <= last.at; x++) out[x] = "";
    k += found.length;
  }
  return out.join("").replace(/\s{2,}/g, " ").trim();
}
