'use strict';
const express = require('express');
const { authenticate, authorize, scopeToClient } = require('../middleware/auth');
const { getDb } = require('../config/database');
const { getLatestReading, getReadingHistory } = require('../services/monitoringService');
const { v4: uuidv4 } = require('uuid');
const { z } = require('zod');

const router = express.Router();

const equipSchema = z.object({
  name:     z.string().min(2),
  type:     z.enum(['refrigerator','cold_chamber','display','internal_machine','external_machine','other']),
  location: z.string().min(2),
  min_temp: z.number(),
  max_temp: z.number(),
  client_id: z.string().uuid().optional()
});

// GET /api/equipment — listar equipamentos
router.get('/', authenticate, scopeToClient, (req, res) => {
  const db = getDb();
  const clientId = req.clientScope || req.query.client_id || null;
  let query = `
    SELECT e.*, c.name as client_name,
           r.temperature as current_temp, r.status as current_status, r.created_at as last_reading_at
    FROM equipment e
    JOIN clients c ON e.client_id = c.id
    LEFT JOIN equipment_readings r ON r.id = (
      SELECT id FROM equipment_readings WHERE equipment_id = e.id ORDER BY created_at DESC LIMIT 1
    )
    WHERE e.active = 1
  `;
  const params = [];
  if (clientId) { query += ' AND e.client_id = ?'; params.push(clientId); }
  query += ' ORDER BY c.name, e.name';
  res.json(db.prepare(query).all(...params));
});

// GET /api/equipment/:id — detalhe + histórico
router.get('/:id', authenticate, scopeToClient, (req, res) => {
  const db = getDb();
  const eq = db.prepare('SELECT e.*, c.name as client_name FROM equipment e JOIN clients c ON e.client_id = c.id WHERE e.id = ? AND e.active = 1').get(req.params.id);
  if (!eq) return res.status(404).json({ error: 'Equipamento não encontrado' });
  if (req.clientScope && eq.client_id !== req.clientScope) return res.status(403).json({ error: 'Acesso negado' });

  const hours = parseInt(req.query.hours) || 24;
  const history = getReadingHistory(eq.id, hours);
  res.json({ ...eq, history });
});

// POST /api/equipment — criar (admin/operator)
router.post('/', authenticate, authorize('admin', 'operator'), (req, res) => {
  try {
    const data = equipSchema.parse(req.body);
    const db   = getDb();
    const id   = uuidv4();
    db.prepare('INSERT INTO equipment (id,client_id,name,type,location,min_temp,max_temp) VALUES (?,?,?,?,?,?,?)')
      .run(id, data.client_id || req.user.client_id, data.name, data.type, data.location, data.min_temp, data.max_temp);
    res.status(201).json({ id, ...data });
  } catch (err) {
    if (err.issues) return res.status(400).json({ error: err.issues[0].message });
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/equipment/:id — atualizar (admin/operator)
router.put('/:id', authenticate, authorize('admin', 'operator'), (req, res) => {
  try {
    const data = equipSchema.partial().parse(req.body);
    const db   = getDb();
    const sets = Object.keys(data).map(k => `${k} = ?`).join(', ');
    db.prepare(`UPDATE equipment SET ${sets} WHERE id = ?`).run(...Object.values(data), req.params.id);
    res.json({ updated: true });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// DELETE /api/equipment/:id — desativar (admin)
router.delete('/:id', authenticate, authorize('admin'), (req, res) => {
  getDb().prepare('UPDATE equipment SET active = 0 WHERE id = ?').run(req.params.id);
  res.json({ deleted: true });
});

module.exports = router;
