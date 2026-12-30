import { defineConfig, type Plugin } from 'vite';

const POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data: blob:",
  "font-src 'self'",
  "connect-src 'self'",
  "object-src 'none'",
  "base-uri 'self'",
  "form-action 'none'",
].join('; ');

/** La web solo conversa consigo misma: no hay servicios externos. */
const csp: Plugin = { name: 'csp', transformIndexHtml: { order: 'pre', handler: (html) => html.replace('%CSP%', POLICY) } };

// Rutas relativas: vive en una subcarpeta y también abre en un servidor local.
export default defineConfig({ base: './', plugins: [csp], build: { target: 'es2020', assetsInlineLimit: 2048 } });
