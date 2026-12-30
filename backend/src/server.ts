import 'dotenv/config' // must stay first: services read process.env when imported
import express from 'express'
import cors from 'cors'
import helmet from 'helmet'
import morgan from 'morgan'
import f1Routes from './routes/f1'
import authRoutes from './routes/auth'
import chatRoutes from './routes/chat'

const app = express()
const PORT = process.env.PORT || 8001

app.use(helmet())
app.use(cors({ origin: process.env.FRONTEND_URL || 'http://localhost:3001', credentials: true }))
app.use(morgan('dev'))
app.use(express.json())

app.get('/health', (_req, res) => {
  res.json({ status: 'healthy', service: 'F1 Dashboard Backend', timestamp: new Date().toISOString() })
})
app.use('/api/f1', f1Routes)
app.use('/api/auth', authRoutes)
app.use('/api/chat', chatRoutes)

app.use('*', (req, res) => {
  res.status(404).json({ success: false, error: 'Route not found', path: req.originalUrl })
})
app.use((err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error(err)
  res.status(err.status || 500).json({ success: false, error: err.status === 400 ? 'Malformed request body' : 'Internal server error' })
})

app.listen(PORT, () => console.log(`F1 Dashboard backend on http://localhost:${PORT}`))
