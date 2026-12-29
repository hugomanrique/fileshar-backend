import 'dotenv/config'
import express, { Express, Request, Response } from 'express'
import cors from 'cors'
import connectDB from './config/database'
import { seedAuthDefaults } from './config/seedAuth'
import { UPLOAD_DIRS, ensureUploadDirectories } from './config/uploads'
import authRoutes from './routes/authRoutes'
import userRoutes from './routes/userRoutes'
import clientRoutes from './routes/clientRoutes'
import uploadRoutes from './routes/uploadRoutes'
import dashboardRoutes from './routes/dashboardRoutes'
import orderRoutes from './routes/orderRoutes'
import loyaltyPlanRoutes from './routes/loyaltyPlanRoutes'
import http from 'http'
import { initSocket } from './socket/socket'

const app: Express = express()
const PORT: number | string = process.env.PORT || 3000

// Validate upload directories exist and have required permissions before starting
try {
  ensureUploadDirectories()
} catch (error) {
  console.error(
    'Error al validar las carpetas de carga:',
    error instanceof Error ? error.message : error,
  )
  process.exit(1)
}

// Connect to Database and seed initial roles/admin
connectDB().then(() => {
  seedAuthDefaults()
})

// Middleware
app.use(cors())
app.use(express.json({ limit: '5gb' }))
app.use(express.urlencoded({ extended: true, limit: '5gb' }))

// Routes
app.use('/', authRoutes)
app.use('/', userRoutes)
app.use('/', clientRoutes)
app.use('/', uploadRoutes)
app.use('/', dashboardRoutes)
app.use('/', orderRoutes)
app.use('/', loyaltyPlanRoutes)
app.use('/uploads', express.static(UPLOAD_DIRS.root))

// Basic health check
app.get('/', (_req: Request, res: Response) => {
  res.send('API is running')
})

const server = http.createServer(app)
initSocket(server)

server.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`)
})
