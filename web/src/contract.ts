/** Tipos y límites que comparten los datos, el mapa y la interfaz. El formato binario está descrito en pipeline/exportar.py. */

export type Lang = 'es' | 'en';
export type SourceId = 'modelo' | 'satelite';
/** 0 anticiclónico, 1 ciclónico */
export type Kind = 0 | 1;
export type KindFilter = 'all' | Kind;
/** Lo que se dibuja. out: los que salen mar afuera · far: de esos, los que llegan a FAR_KM o más de donde se formaron */
export type Route = 'out' | 'far';

export const LIVES = [28, 70, 180] as const;
export type MinLife = (typeof LIVES)[number];
export const LIFE: MinLife = 28;
export const FAR_KM = 500;
/** Tope de anillos; al abrir son tres. Cuántos se leen de verdad depende de la pantalla y de cuántos remolinos haya: ver readable(). */
export const MAX_YEARS = 5;
export const NEVER = 65535;

export const COLORS: Record<Kind, string> = { 0: '#ff7a3d', 1: '#39b6ff' };
export const LETTER: Record<Kind, 'A' | 'C'> = { 0: 'A', 1: 'C' };

export interface Header {
  v: number;
  id: SourceId;
  desde: string;
  hasta: string;
  remolinos: number;
  puntos: number;
  minimo: number;
  zona: [number, number][];
}

export interface Tracks {
  head: Header;
  count: number;
  /** primer y último día de la serie, y primer y último año completo que se puede elegir */
  first: number;
  last: number;
  y0: number;
  y1: number;
  /** por remolino */
  day0: Int32Array;
  n: Uint16Array;
  out: Uint16Array;
  kind: Uint8Array;
  marks: Uint8Array;
  start: Int32Array;
  id: string[];
  /** km de donde se formó al punto más lejano, y al final */
  far: Float32Array;
  net: Float32Array;
  path: Float32Array;
  /** por día: grados, cm, km y m/s, y la posición como vector unitario para proyectar sin trigonometría */
  lon: Float32Array;
  lat: Float32Array;
  amp: Float32Array;
  rad: Float32Array;
  vel: Float32Array;
  xyz: Float32Array;
}

export interface Filter {
  kind: KindFilter;
  life: MinLife;
  route: Route;
}

export interface View {
  lon: number;
  lat: number;
  /** radio del círculo en km */
  km: number;
}
