import { defineConfig, loadEnv, type Connect } from 'vite'
import react from '@vitejs/plugin-react'
import { handleRegistrationRequest } from './server/registerHandler'
import voice from './api/voice'
import abstracts from './api/abstracts'

function attachConferenceApis({ middlewares, config }: { middlewares: Connect.Server, config: { mode: string } }) {
  const env = loadEnv(config.mode, process.cwd(), ['DATABASE_URL', 'ISPAE_ORIGIN', 'OPENAI_API_KEY'])
  if (env.DATABASE_URL) process.env.DATABASE_URL = env.DATABASE_URL
  process.env.ISPAE_ORIGIN = env.ISPAE_ORIGIN || 'http://localhost:4187'
  if (env.OPENAI_API_KEY) process.env.OPENAI_API_KEY = env.OPENAI_API_KEY
  middlewares.use('/api/voice', voice)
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
