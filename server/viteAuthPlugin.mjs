import { loadEnv } from 'vite';
import { handleApiRequest } from './apiHandler.mjs';

export function azotaAuthPlugin() {
  let googleClientId = '';

  return {
    name: 'azota-auth-api',
    configResolved(config) {
      const env = loadEnv(config.mode, config.root, '');
      googleClientId = env.VITE_GOOGLE_CLIENT_ID || env.GOOGLE_CLIENT_ID || '';
    },
    configureServer(server) {
      server.middlewares.use(async (req, res, next) => {
        if (!req.url?.startsWith('/api/')) {
          return next();
        }
        const handled = await handleApiRequest(req, res, { googleClientId });
        if (!handled) {
          next();
        }
      });
    },
  };
}
