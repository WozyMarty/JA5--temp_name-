'use strict';
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../config/database');

// Mensagens de alerta por severidade e tipo de equipamento
const TYPE_LABELS = {
  refrigerator: 'Refrigerador',
  cold_chamber: 'Câmara Fria',
  display: 'Expositor',
  internal_machine: 'Máquina Interna',
  external_machine: 'Máquina Externa',
  other: 'Equipamento'
};

function buildAlertMessage(equipment, reading) {
  const label = TYPE_LABELS[equipment.type] || 'Equipamento';
  const temp  = reading.temperature !== null ? `${reading.temperature}°C` : 'sem leitura';

  if (reading.status === 'offline') {
    return {
      severity: 'critical',
      message: `🔴 *OFFLINE* — ${label} "${equipment.name}" (${equipment.location}) está offline. Verifique a conexão do sensor.`
    };
  }
  if (reading.status === 'critical') {
    const dir = reading.temperature > equipment.max_temp ? 'ALTA' : 'BAIXA';
    return {
      severity: 'critical',
      message: `🚨 *CRÍTICO* — ${label} "${equipment.name}" (${equipment.location})\nTemperatura ${dir}: ${temp} | Faixa: ${equipment.min_temp}°C a ${equipment.max_temp}°C\n⚠️ Ação imediata necessária!`
    };
  }
  if (reading.status === 'warning') {
    return {
      severity: 'warning',
      message: `⚠️ *ATENÇÃO* — ${label} "${equipment.name}" (${equipment.location})\nTemperatura: ${temp} | Faixa normal: ${equipment.min_temp}°C a ${equipment.max_temp}°C`
    };
  }
  return null;
}

// Verificar leituras e gerar alertas
function processReadings(readingsData) {
  const db = getDb();
  const newAlerts = [];

  for (const { equipment, reading } of readingsData) {
    if (reading.status === 'normal') continue;

    // Evitar alertas duplicados em curto período (últimos 30 min)
    const recentAlert = db.prepare(`
      SELECT id FROM alerts
      WHERE equipment_id = ? AND severity = ? AND resolved = 0
        AND created_at >= datetime('now', '-30 minutes')
      LIMIT 1
    `).get(equipment.id, reading.status === 'offline' ? 'critical' : reading.status);

    if (recentAlert) continue;

    const alertInfo = buildAlertMessage(equipment, reading);
    if (!alertInfo) continue;

    const alertId = uuidv4();
    db.prepare(`
      INSERT INTO alerts (id, equipment_id, client_id, severity, message)
      VALUES (?, ?, ?, ?, ?)
    `).run(alertId, equipment.id, equipment.client_id, alertInfo.severity, alertInfo.message);

    newAlerts.push({
      id: alertId,
      equipment,
      reading,
      ...alertInfo
    });
  }

  return newAlerts;
}

// Listar alertas (filtrado por cliente se necessário)
function getAlerts({ clientId, resolved = false, limit = 50 } = {}) {
  const db = getDb();
  let query = `
    SELECT a.*, e.name as equipment_name, e.type as equipment_type, e.location,
           c.name as client_name
    FROM alerts a
    JOIN equipment e ON a.equipment_id = e.id
    JOIN clients c ON a.client_id = c.id
    WHERE a.resolved = ?
  `;
  const params = [resolved ? 1 : 0];

  if (clientId) { query += ' AND a.client_id = ?'; params.push(clientId); }
  query += ' ORDER BY a.created_at DESC LIMIT ?';
  params.push(limit);

  return db.prepare(query).all(...params);
}

// Resolver alerta
function resolveAlert(alertId, userId) {
  const db = getDb();
  return db.prepare(`
    UPDATE alerts SET resolved = 1, resolved_at = datetime('now') WHERE id = ?
  `).run(alertId);
}

// Marcar alerta como enviado pelo WhatsApp
function markAlertSentWhatsapp(alertId) {
  const db = getDb();
  db.prepare('UPDATE alerts SET sent_whatsapp = 1 WHERE id = ?').run(alertId);
}

// Resumo de alertas ativos por cliente
function getAlertSummary(clientId) {
  const db = getDb();
  const baseQuery = clientId
    ? 'SELECT severity, COUNT(*) as count FROM alerts WHERE resolved = 0 AND client_id = ? GROUP BY severity'
    : 'SELECT severity, COUNT(*) as count FROM alerts WHERE resolved = 0 GROUP BY severity';
  const rows = clientId ? db.prepare(baseQuery).all(clientId) : db.prepare(baseQuery).all();
  return rows.reduce((acc, r) => ({ ...acc, [r.severity]: r.count }), { info: 0, warning: 0, critical: 0 });
}

module.exports = { processReadings, getAlerts, resolveAlert, markAlertSentWhatsapp, getAlertSummary };
