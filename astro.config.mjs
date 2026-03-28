// @ts-check
import { defineConfig } from 'astro/config';

import vercel from '@astrojs/vercel';

// https://astro.build/config
export default defineConfig({
  // Habilitamos SSR para que el endpoint de la API pueda procesar el POST.
  output: 'server',

  adapter: vercel()
});