import { defineConfig, loadEnv, type Connect } from 'vite'
import react from '@vitejs/plugin-react'
import { handleRegistrationRequest } from './server/registerHandler'
import voice from './api/voice'
import abstracts from './api/abstracts'
import delegates from './api/delegates'

function attachConferenceApis({ middlewares, config }: { middlewares: Connect.Server, config: { mode: string } }) {
  const serverKeys = ['PAYMENT_MODE', 'PAYMENT_TEST_PREVIEW', 'PAYMENT_ORDERS_PAUSED', 'PAYMENT_ADMIN_TOKEN', 'RAZORPAY_KEY_ID', 'RAZORPAY_KEY_SECRET', 'RAZORPAY_WEBHOOK_SECRET']
  const env = loadEnv(config.mode, process.cwd(), ['DATABASE_URL', 'ISPAE_ORIGIN', 'OPENAI_API_KEY', ...serverKeys])
  if (env.PAYMENT_MODE === 'live') throw new Error('Use the built Node server for live payments. Vite is for testing only.')
  for (const key of serverKeys) {
    if (env[key]) process.env[key] = env[key]
  }
  if (env.DATABASE_URL) process.env.DATABASE_URL = env.DATABASE_URL
  process.env.ISPAE_ORIGIN = env.ISPAE_ORIGIN || 'http://localhost:4187'
  if (env.OPENAI_API_KEY) process.env.OPENAI_API_KEY = env.OPENAI_API_KEY
  middlewares.use('/api/voice', voice)
  middlewares.use('/api/abstracts', abstracts)
  middlewares.use('/api/delegates', delegates)
  middlewares.use((req, res, next) => { void handleRegistrationRequest(req, res, next) })
}

export default defineConfig(({ isSsrBuild }) => ({
  build: { copyPublicDir: !isSsrBuild },
  preview: { port: 4187 },
  plugins: [
    react(),
    {
      name: 'conference-apis',
      configureServer: attachConferenceApis,
      configurePreviewServer: attachConferenceApis,
    },
  ],
}))
