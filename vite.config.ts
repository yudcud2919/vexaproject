import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { azotaAuthPlugin } from './server/viteAuthPlugin.mjs';

export default defineConfig({
  plugins: [react(), azotaAuthPlugin()],
  server: {
    headers: {
      'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
    },
  },
});
