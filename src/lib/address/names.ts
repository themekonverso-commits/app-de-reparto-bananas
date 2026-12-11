/** Nombres del Catastro ("CL ABAD GORDILLO") en formato legible ("Calle Abad Gordillo"). */

/** Tipos de vía del Catastro. Los códigos dudosos se omiten y la calle se muestra solo con su nombre. */
const STREET_TYPES: Record<string, string> = {
  AL: "Alameda",
  AV: "Avenida",
  BO: "Barrio",
  CJ: "Callejón",
  CL: "Calle",
  CM: "Camino",
  CR: "Carretera",
  CS: "Caserío",
  CT: "Cuesta",
  DS: "Diseminado",
  ED: "Edificio",
  EX: "Explanada",
  FN: "Finca",
  GL: "Glorieta",
  GR: "Grupo",
  HT: "Huerta",
  JR: "Jardines",
  LG: "Lugar",
  MC: "Mercado",
  PB: "Poblado",
  PJ: "Pasaje",
  PL: "Polígono",
  PQ: "Parque",
  PR: "Prolongación",
  PS: "Paseo",
  PZ: "Plaza",
  RD: "Ronda",
  SC: "Sector",
  TR: "Travesía",
  UR: "Urbanización",
  VR: "Vereda",
};
const LOWERCASE_WORDS = new Set(["de", "del", "la", "las", "los", "el", "y", "e", "en", "a", "al", "con", "por", "o", "u"]);
const ROMAN = /^(?=[MDCLXVI]+$)M{0,3}(CM|CD|D?C{0,3})(XC|XL|L?X{0,3})(IX|IV|V?I{0,3})$/;

/** "ABAD GORDILLO" → "Abad Gordillo"; "VIRGEN DE LUJAN" → "Virgen de Lujan"; "PIO XII" → "Pio XII". */
export function titleCase(text: string, afterPrefix = false): string {
  return moveArticles(text)
    .trim()
    .split(/\s+/)
    .map((word, i) => {
      if (ROMAN.test(word) && word.length <= 5 && word !== "MIL" && word !== "DI") return word;
      const lower = word.toLowerCase();
      if ((i > 0 || afterPrefix) && LOWERCASE_WORDS.has(lower)) return lower;
      return lower.replace(/(^|[-(/'".])(\p{L})/gu, (_, sep: string, ch: string) => sep + ch.toUpperCase());
    })
    .join(" ");
}

/** "CONSTITUCION (DE LA)" → "DE LA CONSTITUCION": el Catastro pone los artículos al final entre paréntesis. */
export function moveArticles(text: string): string {
  const m = /^(.*?)\s*\(((?:DE|DEL|LA|LAS|LOS|EL|Y|A|AL)(?:\s+(?:DE|DEL|LA|LAS|LOS|EL))*)\)\s*$/i.exec(text.trim());
  return m ? `${m[2]} ${m[1]}` : text;
}

export function streetDisplayName(raw: string): string {
  const text = raw.trim();
  const m = /^([A-Z]{2})\s+(.+)$/.exec(text);
  if (!m) return titleCase(text);
  const type = STREET_TYPES[m[1]];
  return type ? `${type} ${titleCase(m[2], true)}` : titleCase(m[2]);
}
