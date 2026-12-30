import type { Lang } from '../contract';
import { en } from './en';
import { es, type Dict } from './es';
const dicts: Record<Lang, Dict> = { es, en };
export const dict = (lang: Lang): Dict => dicts[lang];
export const browserLang = (): Lang => (navigator.language?.toLowerCase().startsWith('es') ? 'es' : 'en');
