'use strict';
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../config/database');
require('dotenv').config();

const USE_MOCK = process.env.USE_MOCK_API !== 'false';

// ─── Gerador de temperatura realista ────────────────────────────────────────
function simulateReading(equipment) {
  const midTemp = (equipment.min_temp + equipment.max_temp) / 2;
  const spread  = (equipment.max_temp - equipment.min_temp) / 2;

  // 85% normal, 10% warning, 5% critical
  const roll = Math.random();
  let temp;
  let status = 'normal';

  if (roll < 0.85) {
    // dentro do range esperado com variação pequena
    temp = midTemp + (Math.random() - 0.5) * spread * 0.8;
  } else if (roll < 0.95) {
    // leve desvio (warning)
    const deviation = spread * (0.15 + Math.random() * 0.25);
    temp = Math.random() > 0.5 ? equipment.max_temp + deviation : equipment.min_temp - deviation;
    status = 'warning';
  } else {
    // desvio grave (critical)
    const deviation = spread * (0.4 + Math.random() * 0.4);
    temp = Math.random() > 0.5 ? equipment.max_temp + deviation : equipment.min_temp - deviation;
    status = 'critical';
  }

  // 2% chance de offline
  if (Math.random() < 0.02) { temp = null; status = 'offline'; }

  return {
    temperature: temp !== null ? parseFloat(temp.toFixed(1)) : null,
    humidity: parseFloat((50 + (Math.random() - 0.5) * 30).toFixed(1)),
    status,
    raw_data: JSON.stringify({
      sensor_id: equipment.id,
      timestamp: new Date().toISOString(),
      unit: 'C',
      signal_strength: Math.floor(70 + Math.random() * 30),
    })
  };
}

// ─── Buscar dados da API real (quando USE_MOCK = false) ──────────────────────
async function fetchFromExternalAPI(equipment) {
  const axios = require('axios');
  const url   = `${process.env.EXTERNAL_API_URL}/equipment/${equipment.id}/readings`;
  const resp  = await axios.get(url, {
    headers: { 'Authorization': `Bearer ${process.env.EXTERNAL_API_KEY}` },
    timeout: 10000
  });
  // ⚠️ Adapte o mapeamento abaixo conforme seu JSON (veja API_INTEGRATION.txt)
  const data = resp.data;
  return {
    temperature: data.temperature ?? data.temp ?? data.temperatura ?? null,
    humidity:    data.humidity ?? data.umidade ?? null,
    status:      data.status ?? 'normal',
    raw_data:    JSON.stringify(data)
  };
}

// ─── Coleta leitura de um equipamento ───────────────────────────────────────
async function collectReading(equipment) {
  try {
    const reading = USE_MOCK
      ? simulateReading(equipment)
      : await fetchFromExternalAPI(equipment);

    // Persistir no banco
    const db = getDb();
    db.prepare(`
      INSERT INTO equipment_readings (id, equipment_id, temperature, humidity, status, raw_data)
      VALUES (?, ?, ?, ?, ?, ?)
    `).run(uuidv4(), equipment.id, reading.temperature, reading.humidity, reading.status, reading.raw_data);

    return reading;
  } catch (err) {
    console.error(`[Monitor] Erro ao coletar leitura de ${equipment.name}:`, err.message);
    return { temperature: null, humidity: null, status: 'offline', raw_data: null };
  }
}

// ─── Coletar todos os equipamentos ativos ───────────────────────────────────
async function collectAllReadings() {
  const db = getDb();
  const equipments = db.prepare('SELECT * FROM equipment WHERE active = 1').all();
  const results = [];
  for (const eq of equipments) {
    const reading = await collectReading(eq);
    results.push({ equipment: eq, reading });
  }
  return results;
}

// ─── Retornar última leitura de um equipamento ───────────────────────────────
function getLatestReading(equipmentId) {
  const db = getDb();
  return db.prepare(
    'SELECT * FROM equipment_readings WHERE equipment_id = ? ORDER BY created_at DESC LIMIT 1'
  ).get(equipmentId);
}

// ─── Histórico de leituras ───────────────────────────────────────────────────
function getReadingHistory(equipmentId, hours = 24) {
  const db = getDb();
  return db.prepare(`
    SELECT * FROM equipment_readings
    WHERE equipment_id = ? AND created_at >= datetime('now', '-${hours} hours')
    ORDER BY created_at ASC
  `).all(equipmentId);
}

module.exports = { collectAllReadings, collectReading, getLatestReading, getReadingHistory };
