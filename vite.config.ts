import { defineConfig, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import { handleRegistrationRequest } from './server/registerHandler';

function neonRegistrationApiPlugin(): Plugin {
  return {
    name: 'neon-registration-api',
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        void handleRegistrationRequest(req, res, next);
      });
    },
    configurePreviewServer(server) {
      server.middlewares.use((req, res, next) => {
        void handleRegistrationRequest(req, res, next);
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), neonRegistrationApiPlugin()],
});
