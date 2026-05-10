'use strict';
const express = require('express');
const { authenticate, scopeToClient } = require('../middleware/auth');
const { getDb } = require('../config/database');
const { getLatestReading } = require('../services/monitoringService');
const { getAlertSummary } = require('../services/alertService');
const { getStatus: getWhatsappStatus } = require('../services/whatsappService');

const router = express.Router();

// GET /api/dashboard — resumo executivo
router.get('/', authenticate, scopeToClient, (req, res) => {
  const db       = getDb();
  const clientId = req.clientScope || null;

  // Equipamentos
  const equipQuery = clientId
    ? 'SELECT * FROM equipment WHERE client_id = ? AND active = 1'
    : 'SELECT * FROM equipment WHERE active = 1';
  const equipments = clientId ? db.prepare(equipQuery).all(clientId) : db.prepare(equipQuery).all();

  // Enriquecer com última leitura
  const enriched = equipments.map(eq => {
    const r = getLatestReading(eq.id);
    return {
      ...eq,
      current_temp:    r?.temperature ?? null,
      current_humidity: r?.humidity ?? null,
      current_status:  r?.status ?? 'unknown',
      last_reading_at: r?.created_at ?? null,
    };
  });

  // Status counts
  const statusCounts = enriched.reduce((acc, e) => {
    const s = e.current_status || 'unknown';
    acc[s] = (acc[s] || 0) + 1;
    return acc;
  }, {});

  // Alertas
  const alerts = getAlertSummary(clientId);

  // Clientes (admin/operator)
  let clients = [];
  if (!clientId) {
    clients = db.prepare('SELECT id, name, cnpj FROM clients WHERE active = 1').all();
  }

  res.json({
    equipment: { total: enriched.length, items: enriched, status_counts: statusCounts },
    alerts,
    clients,
    whatsapp: getWhatsappStatus(),
    generated_at: new Date().toISOString(),
  });
});

// GET /api/dashboard/clients — lista de clientes (admin/operator)
router.get('/clients', authenticate, (req, res) => {
  if (!['admin','operator'].includes(req.user.role)) {
    return res.status(403).json({ error: 'Acesso negado' });
  }
  const db = getDb();
  const clients = db.prepare(`
    SELECT c.*, COUNT(e.id) as equipment_count
    FROM clients c LEFT JOIN equipment e ON c.id = e.client_id AND e.active = 1
    WHERE c.active = 1 GROUP BY c.id
  `).all();
  res.json(clients);
});

module.exports = router;
