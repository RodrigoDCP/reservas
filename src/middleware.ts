import { defineMiddleware } from "astro:middleware";

export const onRequest = defineMiddleware(async (context, next) => {
  const response = await next();

  // SUAVIZAMOS LAS CABECERAS PARA DESARROLLO Y DISEÑO
  const securityHeaders: Record<string, string> = {
    // Relajamos un poco el CSP para asegurar que las fuentes y estilos externos no se bloqueen
    "Content-Security-Policy": 
      "default-src * 'self' 'unsafe-inline' 'unsafe-eval' data: blob:; " +
      "script-src * 'self' 'unsafe-inline' 'unsafe-eval'; " +
      "style-src * 'self' 'unsafe-inline'; " +
      "img-src * 'self' data: blob:; " +
      "font-src * 'self' data:; " +
      "frame-ancestors 'none';",

    "X-Frame-Options": "SAMEORIGIN",
    "X-Content-Type-Options": "nosniff",
    "Referrer-Policy": "strict-origin-when-cross-origin",
    "Permissions-Policy": "camera=(), microphone=(), geolocation=()"
  };

  Object.entries(securityHeaders).forEach(([key, value]) => {
    response.headers.set(key, value);
  });

  return response;
});
