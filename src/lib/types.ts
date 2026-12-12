export type LatLng = { lat: number; lng: number };

/** Dónde debe ir la parada al optimizar: el orden libre, o forzada al principio o al final. */
export type StopPosition = "auto" | "first" | "last";

export type TimeWindow = { start: string; end: string }; // "HH:MM" en hora local

/** Color para reconocer el paquete (la caja, la bolsa, la etiqueta…). */
export type StopColor = "red" | "orange" | "yellow" | "green" | "blue" | "purple" | "pink" | "brown";

/** Entregar un paquete o recogerlo. */
export type StopKind = "delivery" | "pickup";

export type Stop = {
  id: string;
  /** Texto de la dirección tal como se muestra. */
  label: string;
  /** Identificador del resultado del buscador de direcciones, para no repetir paradas. */
  placeId?: string;
  location: LatLng;
  notes?: string;
  color?: StopColor;
  /** Empresa del paquete (Seur, MRW, Amazon…). */
  company?: string;
  /** Sin valor = entrega. */
  kind?: StopKind;
  position: StopPosition;
  /** Minutos que se pasan en la parada (entregar, aparcar...). */
  serviceMinutes: number;
  timeWindow?: TimeWindow;
  /** Paquetes para esta dirección (al añadir la misma dirección otra vez, se suma uno). */
  packages?: number;
  done: boolean;
  /** Cómo acabó: entregada o no (ausente, rechazada…). */
  outcome?: "delivered" | "failed";
  /** Por qué no se entregó (ausente, dirección incorrecta…), apuntado al marcarla. */
  failReason?: string;
};

export type StartPoint = { label: string; location: LatLng };

/** Cómo se va durante la navegación: en coche o moto, en bici o patín, o a pie. */
export type TravelMode = "car" | "bike" | "foot";
export const TRAVEL_MODES: { id: TravelMode; label: string; spoken: string }[] = [
  { id: "car", label: "Coche o moto", spoken: "en coche" },
  { id: "bike", label: "Bici o patín", spoken: "en bici" },
  { id: "foot", label: "A pie", spoken: "a pie" },
];

/** Qué pasa al acabar: terminar en la última parada o volver al punto de salida. */
export type EndMode = "open" | "return";

/** Matriz de segundos de conducción: matrix[i][j] = tiempo de i a j. */
export type Matrix = number[][];

/** Valor usado cuando no hay ruta por carretera entre dos puntos. */
export const UNREACHABLE_SECONDS = 1e9;

/** Máximo de paradas por ruta (la matriz de 51×51 puntos se calcula en ~0,3 s en el móvil). */
export const MAX_STOPS = 50;
