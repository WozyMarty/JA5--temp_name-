'use strict';
const axios = require('axios');
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../config/database');
const { getLatestReading } = require('./monitoringService');
require('dotenv').config();

// URL da nossa nova IA em Python
const PYTHON_AI_URL = process.env.PYTHON_AI_URL || 'http://127.0.0.1:5000/api/chat';

// ─── Buscar ou criar sessão de chat ──────────────────────────────────────────
function getOrCreateSession(userId) {
  const db = getDb();
  let session = db.prepare('SELECT * FROM chat_sessions WHERE user_id = ? ORDER BY updated_at DESC LIMIT 1').get(userId);
  if (!session) {
    const id = uuidv4();
    db.prepare('INSERT INTO chat_sessions (id, user_id, messages) VALUES (?, ?, ?)').run(id, userId, '[]');
    session = db.prepare('SELECT * FROM chat_sessions WHERE id = ?').get(id);
  }
  return session;
}

function saveMessage(sessionId, role, content) {
  const db = getDb();
  const session = db.prepare('SELECT messages FROM chat_sessions WHERE id = ?').get(sessionId);
  const messages = JSON.parse(session.messages);
  messages.push({ role, parts: [{ text: content }], timestamp: new Date().toISOString() });
  // Manter últimas 40 mensagens (20 turnos)
  const trimmed = messages.slice(-40);
  db.prepare("UPDATE chat_sessions SET messages = ?, updated_at = datetime('now') WHERE id = ?")
    .run(JSON.stringify(trimmed), sessionId);
  return trimmed;
}

// ─── Enviar mensagem para a IA (Python via HTTP) ──────────────────────────────
async function chat(user, userMessage) {
  const db = getDb();
  const session = getOrCreateSession(user.id);

  // Salvar mensagem do usuário
  saveMessage(session.id, 'user', userMessage);

  // 1. Preparar o contexto (dados de equipamentos e alertas)
  let equipments;
  if (user.role === 'client' && user.client_id) {
    equipments = db.prepare('SELECT * FROM equipment WHERE client_id = ? AND active = 1').all(user.client_id);
  } else {
    equipments = db.prepare('SELECT * FROM equipment WHERE active = 1').all();
  }

  // Enriquecer equipamentos com a leitura atual
  const enrichedEquipments = equipments.map(eq => {
    const r = getLatestReading(eq.id);
    return {
      name: eq.name,
      current_temp: r?.temperature ?? null,
      current_status: r?.status || 'unknown'
    };
  });

  // Filtrar alertas que não foram resolvidos
  let alertsQuery = 'SELECT * FROM alerts WHERE resolved = 0';
  let alertsParams = [];
  if (user.role === 'client' && user.client_id) {
    alertsQuery += ' AND client_id = ?';
    alertsParams.push(user.client_id);
  }
  const alerts = db.prepare(alertsQuery).all(...alertsParams);
  
  // Enriquecer alertas com o nome do equipamento para a IA Python
  const enrichedAlerts = alerts.map(a => {
      const eq = db.prepare('SELECT name FROM equipment WHERE id = ?').get(a.equipment_id);
      return { ...a, equipment_name: eq?.name || 'Equipamento' };
  });

  // 2. Chamar o serviço Python via HTTP POST
  try {
    const payload = {
      message: userMessage,
      user: { name: user.name, role: user.role, client_id: user.client_id },
      equipment: enrichedEquipments,
      alerts: enrichedAlerts
    };

    const response = await axios.post(PYTHON_AI_URL, payload, { timeout: 15000 });
    const aiResponse = response.data.response;

    // Salvar resposta da IA
    saveMessage(session.id, 'model', aiResponse);

    return { response: aiResponse, sessionId: session.id };
  } catch (err) {
    console.error('[AI] Erro ao conectar com IA Python:', err.message);
    const fallback = "⚠️ Desculpe, estou com problemas para me conectar ao meu servidor de processamento (Motor Python VIGI). Verifique se ele está rodando na porta 5000.";
    
    saveMessage(session.id, 'model', fallback);
    return { response: fallback, sessionId: session.id, fallback: true };
  }
}

// ─── Chat Rápido para o Bot do WhatsApp ──────────────────────────────────────
async function quickChat(user, message) {
  const result = await chat(user, message);
  return result.response;
}

module.exports = { chat, quickChat, getOrCreateSession };
