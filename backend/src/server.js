'use strict';
require('dotenv').config();

const express    = require('express');
const http       = require('http');
const { Server } = require('socket.io');
const helmet     = require('helmet');
const cors       = require('cors');
const morgan     = require('morgan');
const path       = require('path');
const cron       = require('node-cron');
const cookieParser = require('cookie-parser');

const { getDb }             = require('./config/database');
const { generalLimiter }    = require('./middleware/rateLimit');
const { collectAllReadings }= require('./services/monitoringService');
const { processReadings }   = require('./services/alertService');
const { initWhatsApp, sendAlertToClient } = require('./services/whatsappService');

// Rotas
const authRoutes      = require('./routes/auth.routes');
const dashboardRoutes = require('./routes/dashboard.routes');
const equipmentRoutes = require('./routes/equipment.routes');
const alertsRoutes    = require('./routes/alerts.routes');
const chatRoutes      = require('./routes/chat.routes');
const usersRoutes     = require('./routes/users.routes');

const app    = express();
const server = http.createServer(app);
const io     = new Server(server, {
  cors: { origin: process.env.CORS_ORIGIN || 'http://localhost:3000', credentials: true }
});

const PORT = parseInt(process.env.PORT) || 3000;

// ─── Middlewares globais ──────────────────────────────────────────────────────
app.use(helmet({ contentSecurityPolicy: false })); // CSP desligada para servir o frontend localmente
app.use(cors({ origin: process.env.CORS_ORIGIN || true, credentials: true }));
app.use(morgan('dev'));
app.use(express.json({ limit: '10kb' }));
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());
app.use(generalLimiter);

// ─── Servir Frontend Estático ─────────────────────────────────────────────────
const frontendPath = path.join(__dirname, '../../frontend');
app.use(express.static(frontendPath));

// ─── Rotas API ────────────────────────────────────────────────────────────────
app.use('/api/auth',      authRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/equipment', equipmentRoutes);
app.use('/api/alerts',    alertsRoutes);
app.use('/api/chat',      chatRoutes);
app.use('/api/users',     usersRoutes);

// ─── Health check ─────────────────────────────────────────────────────────────
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString(), uptime: process.uptime() });
});

// ─── SPA fallback ─────────────────────────────────────────────────────────────
app.get('*', (req, res) => {
  if (req.path.startsWith('/api/')) return res.status(404).json({ error: 'Rota não encontrada' });
  res.sendFile(path.join(frontendPath, 'index.html'));
});

// ─── WebSocket ────────────────────────────────────────────────────────────────
io.on('connection', (socket) => {
  console.log(`[WS] Cliente conectado: ${socket.id}`);
  socket.on('disconnect', () => console.log(`[WS] Cliente desconectado: ${socket.id}`));
});

// ─── Monitoramento periódico ──────────────────────────────────────────────────
const INTERVAL = parseInt(process.env.MONITORING_INTERVAL_SECONDS) || 60;

async function runMonitoringCycle() {
  try {
    const readings = await collectAllReadings();
    const newAlerts = processReadings(readings);

    // Emitir atualizações em tempo real via WebSocket
    io.emit('readings:update', { readings: readings.map(r => ({
      equipment_id:   r.equipment.id,
      equipment_name: r.equipment.name,
      client_id:      r.equipment.client_id,
      temperature:    r.reading.temperature,
      status:         r.reading.status,
      timestamp:      new Date().toISOString(),
    }))});

    // Enviar alertas críticos pelo WhatsApp
    for (const alert of newAlerts) {
      if (alert.severity === 'critical' || alert.severity === 'warning') {
        io.emit('alert:new', alert);
        await sendAlertToClient(alert);
      }
    }

    if (newAlerts.length > 0) {
      console.log(`[Monitor] ${newAlerts.length} novo(s) alerta(s) gerado(s)`);
    }
  } catch (err) {
    console.error('[Monitor] Erro no ciclo de monitoramento:', err.message);
  }
}

// Iniciar monitoramento
cron.schedule(`*/${INTERVAL} * * * * *`, runMonitoringCycle);

// ─── Iniciar servidor ─────────────────────────────────────────────────────────
async function start() {
  // Inicializar banco (cria schema e seed se necessário)
  getDb();

  // Iniciar WhatsApp bot
  initWhatsApp(io);

  // Primeira coleta imediata
  setTimeout(runMonitoringCycle, 3000);

  server.listen(PORT, () => {
    console.log('');
    console.log('╔══════════════════════════════════════════════╗');
    console.log('║           VIGI-IA — Sistema Iniciado         ║');
    console.log('╠══════════════════════════════════════════════╣');
    console.log(`║  🌐 Web:      http://localhost:${PORT}           ║`);
    console.log(`║  🔌 API:      http://localhost:${PORT}/api       ║`);
    console.log(`║  📡 Monitor:  a cada ${String(INTERVAL).padEnd(3)}s                 ║`);
    console.log('╚══════════════════════════════════════════════╝');
    console.log('');
  });
}

start().catch(err => {
  console.error('Falha ao iniciar servidor:', err);
  process.exit(1);
});
