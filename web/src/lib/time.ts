/** Días enteros desde 1950-01-01, en UTC. */
import type { Lang } from '../contract';

const MS = 86400000;
const EPOCH = Date.UTC(1950, 0, 1);

export const dayOf = (iso: string): number => Math.round((Date.parse(`${iso}T00:00:00Z`) - EPOCH) / MS);
export const yearStart = (y: number): number => Math.round((Date.UTC(y, 0, 1) - EPOCH) / MS);
export const yearOf = (day: number): number => new Date(EPOCH + Math.floor(day) * MS).getUTCFullYear();
export const yearDays = (y: number): number => yearStart(y + 1) - yearStart(y);
export const iso = (day: number): string => new Date(EPOCH + Math.floor(day) * MS).toISOString().slice(0, 10);

/** Fracción del año transcurrida: 0 el 1 de enero, 1 al terminar el 31 de diciembre. */
export function yearFraction(day: number): number {
  const y = yearOf(day);
  return (day - yearStart(y)) / yearDays(y);
}

const formats = new Map<string, Intl.DateTimeFormat>();
export function dateLabel(day: number, lang: Lang, withYear = true): string {
  const key = `${lang}${withYear}`;
  let f = formats.get(key);
  if (!f) formats.set(key, (f = new Intl.DateTimeFormat(lang === 'es' ? 'es-AR' : 'en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC', ...(withYear ? { year: 'numeric' } : {}) })));
  return f.format(EPOCH + Math.floor(day) * MS).replace(/\./g, '').replace(/ de /g, ' ');
}

export const months = (lang: Lang): string[] =>
  Array.from({ length: 12 }, (_, m) => new Intl.DateTimeFormat(lang === 'es' ? 'es-AR' : 'en-GB', { month: 'short', timeZone: 'UTC' }).format(Date.UTC(2001, m, 15)).replace('.', '').slice(0, 3));

const numbers = new Map<string, Intl.NumberFormat>();
export function num(x: number, lang: Lang, digits = 0): string {
  const key = `${lang}${digits}`;
  let f = numbers.get(key);
  if (!f) numbers.set(key, (f = new Intl.NumberFormat(lang === 'es' ? 'es-AR' : 'en-US', { maximumFractionDigits: digits, minimumFractionDigits: digits })));
  return f.format(x).replace('-', '−');
}

export function position(lon: number, lat: number, lang: Lang): string {
  const w = lang === 'es' ? 'O' : 'W';
  return `${num(Math.abs(lat), lang, 1)}°${lat < 0 ? 'S' : 'N'} ${num(Math.abs(lon), lang, 1)}°${lon < 0 ? w : 'E'}`;
}
