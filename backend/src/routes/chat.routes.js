'use strict';
const express  = require('express');
const { authenticate, scopeToClient } = require('../middleware/auth');
const { chatLimiter } = require('../middleware/rateLimit');
const { chat }   = require('../services/aiService');

const router = express.Router();

// POST /api/chat
router.post('/', authenticate, scopeToClient, chatLimiter, async (req, res) => {
  const { message } = req.body;
  if (!message || typeof message !== 'string' || message.trim().length === 0) {
    return res.status(400).json({ error: 'Mensagem não pode ser vazia' });
  }
  if (message.length > 1000) {
    return res.status(400).json({ error: 'Mensagem muito longa (máx. 1000 caracteres)' });
  }
  try {
    const result = await chat(req.user, message.trim());
    res.json(result);
  } catch (err) {
    console.error('[Chat Route] Erro:', err.message);
    res.status(500).json({ error: 'Erro ao processar mensagem. Tente novamente.' });
  }
});

// GET /api/chat/history — histórico da sessão atual
router.get('/history', authenticate, (req, res) => {
  const { getDb } = require('../config/database');
  const db = getDb();
  const session = db.prepare('SELECT * FROM chat_sessions WHERE user_id = ? ORDER BY updated_at DESC LIMIT 1').get(req.user.id);
  if (!session) return res.json({ messages: [] });
  const messages = JSON.parse(session.messages).map(m => ({
    role: m.role === 'model' ? 'assistant' : 'user',
    content: m.parts[0].text,
    timestamp: m.timestamp
  }));
  res.json({ messages, sessionId: session.id });
});

// DELETE /api/chat/history — limpar histórico
router.delete('/history', authenticate, (req, res) => {
  const { getDb } = require('../config/database');
  const db = getDb();
  db.prepare("DELETE FROM chat_sessions WHERE user_id = ?").run(req.user.id);
  res.json({ cleared: true });
});

module.exports = router;
