/**
 * Conversión entre UTM (ETRS89 / GRS80, hemisferio norte) y latitud/longitud.
 * Series de Krüger hasta n³: error por debajo del milímetro en la península.
 * El Catastro usa EPSG:25829 (huso 29) y EPSG:25830 (huso 30).
 */

const a = 6378137;
const f = 1 / 298.257222101; // GRS80
const k0 = 0.9996;
const E0 = 500000;
const n = f / (2 - f);
const A = (a / (1 + n)) * (1 + n ** 2 / 4 + n ** 4 / 64);
const alpha = [n / 2 - (2 * n ** 2) / 3 + (5 * n ** 3) / 16, (13 * n ** 2) / 48 - (3 * n ** 3) / 5, (61 * n ** 3) / 240];
const beta = [n / 2 - (2 * n ** 2) / 3 + (37 * n ** 3) / 96, n ** 2 / 48 + n ** 3 / 15, (17 * n ** 3) / 480];
const delta = [2 * n - (2 * n ** 2) / 3 - 2 * n ** 3, (7 * n ** 2) / 3 - (8 * n ** 3) / 5, (56 * n ** 3) / 15];
const DEG = Math.PI / 180;

const centralMeridian = (zone: number) => (zone * 6 - 183) * DEG;

export function utmToLatLng(zone: number, easting: number, northing: number): { lat: number; lng: number } {
  const xi = northing / (k0 * A);
  const eta = (easting - E0) / (k0 * A);
  let xiP = xi;
  let etaP = eta;
  for (let j = 1; j <= 3; j++) {
    xiP -= beta[j - 1] * Math.sin(2 * j * xi) * Math.cosh(2 * j * eta);
    etaP -= beta[j - 1] * Math.cos(2 * j * xi) * Math.sinh(2 * j * eta);
  }
  const chi = Math.asin(Math.sin(xiP) / Math.cosh(etaP));
  let phi = chi;
  for (let j = 1; j <= 3; j++) phi += delta[j - 1] * Math.sin(2 * j * chi);
  const lambda = centralMeridian(zone) + Math.atan2(Math.sinh(etaP), Math.cos(xiP));
  return { lat: phi / DEG, lng: lambda / DEG };
}

export function latLngToUtm(zone: number, lat: number, lng: number): { easting: number; northing: number } {
  const phi = lat * DEG;
  const dl = lng * DEG - centralMeridian(zone);
  const c = (2 * Math.sqrt(n)) / (1 + n);
  const t = Math.sinh(Math.atanh(Math.sin(phi)) - c * Math.atanh(c * Math.sin(phi)));
  const xiP = Math.atan2(t, Math.cos(dl));
  const etaP = Math.atanh(Math.sin(dl) / Math.sqrt(1 + t * t));
  let e = etaP;
  let nn = xiP;
  for (let j = 1; j <= 3; j++) {
    e += alpha[j - 1] * Math.cos(2 * j * xiP) * Math.sinh(2 * j * etaP);
    nn += alpha[j - 1] * Math.sin(2 * j * xiP) * Math.cosh(2 * j * etaP);
  }
  return { easting: E0 + k0 * A * e, northing: k0 * A * nn };
}
