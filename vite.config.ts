import { defineConfig, loadEnv, type Connect } from 'vite'
import react from '@vitejs/plugin-react'
import { handleRegistrationRequest } from './server/registerHandler'
import abstracts from './api/abstracts'

function attachConferenceApis({ middlewares, config }: { middlewares: Connect.Server, config: { mode: string } }) {
  const env = loadEnv(config.mode, process.cwd(), ['DATABASE_URL', 'ISPAE_ORIGIN'])
  if (env.DATABASE_URL) process.env.DATABASE_URL = env.DATABASE_URL
  process.env.ISPAE_ORIGIN = env.ISPAE_ORIGIN || 'http://localhost:4187'
  middlewares.use('/api/abstracts', abstracts)
  middlewares.use((req, res, next) => { void handleRegistrationRequest(req, res, next) })
}

export default defineConfig({
  preview: { port: 4187 },
  plugins: [
    react(),
    {
      name: 'conference-apis',
      configureServer: attachConferenceApis,
      configurePreviewServer: attachConferenceApis,
    },
  ],
})
