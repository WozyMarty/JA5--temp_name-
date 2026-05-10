'use strict';
const express = require('express');
const { authenticate, scopeToClient, authorize } = require('../middleware/auth');
const { getAlerts, resolveAlert } = require('../services/alertService');

const router = express.Router();

// GET /api/alerts
router.get('/', authenticate, scopeToClient, (req, res) => {
  const clientId  = req.clientScope || req.query.client_id || null;
  const resolved  = req.query.resolved === 'true';
  const limit     = Math.min(parseInt(req.query.limit) || 50, 200);
  res.json(getAlerts({ clientId, resolved, limit }));
});

// PATCH /api/alerts/:id/resolve
router.patch('/:id/resolve', authenticate, authorize('admin', 'operator'), (req, res) => {
  const result = resolveAlert(req.params.id, req.user.id);
  if (result.changes === 0) return res.status(404).json({ error: 'Alerta não encontrado' });
  res.json({ resolved: true });
});

module.exports = router;
