'use strict';
const express  = require('express');
const bcrypt   = require('bcryptjs');
const { v4: uuidv4 } = require('uuid');
const { authenticate, authorize } = require('../middleware/auth');
const { getDb } = require('../config/database');
const { z } = require('zod');

const router = express.Router();

const userSchema = z.object({
  name:      z.string().min(2, "O nome deve ter pelo menos 2 caracteres"),
  email:     z.string().email("Formato de e-mail inválido"),
  password:  z.string()
              .min(8, "A senha deve ter no mínimo 8 caracteres")
              .regex(/[A-Z]/, "A senha deve conter pelo menos uma letra maiúscula")
              .regex(/[0-9]/, "A senha deve conter pelo menos um número")
              .optional(),
  role:      z.enum(['admin','operator','client']).optional(),
  phone:     z.string().optional().nullable(),
  client_id: z.string().uuid("ID de cliente inválido").optional().nullable(),
  active:    z.boolean().optional()
});

// GET /api/users (admin only)
router.get('/', authenticate, authorize('admin'), (req, res) => {
  const db = getDb();
  const users = db.prepare(`
    SELECT u.id, u.name, u.email, u.role, u.phone, u.client_id, u.active, u.last_login, u.created_at,
           c.name as client_name
    FROM users u LEFT JOIN clients c ON u.client_id = c.id
    ORDER BY u.role, u.name
  `).all();
  res.json(users);
});

// POST /api/users (admin only)
router.post('/', authenticate, authorize('admin'), async (req, res) => {
  try {
    const data = userSchema.parse(req.body);
    if (!data.password) return res.status(400).json({ error: 'Senha obrigatória na criação' });
    const db   = getDb();
    const id   = uuidv4();
    const hash = await bcrypt.hash(data.password, 12);
    db.prepare('INSERT INTO users (id,name,email,password_hash,role,phone,client_id) VALUES (?,?,?,?,?,?,?)')
      .run(id, data.name, data.email, hash, data.role || 'operator', data.phone || null, data.client_id || null);
    res.status(201).json({ id, name: data.name, email: data.email, role: data.role });
  } catch (err) {
    if (err.issues) return res.status(400).json({ error: err.issues[0].message });
    if (err.message?.includes('UNIQUE')) return res.status(409).json({ error: 'E-mail já cadastrado' });
    res.status(500).json({ error: err.message });
  }
});

// PUT /api/users/:id (admin only)
router.put('/:id', authenticate, authorize('admin'), async (req, res) => {
  try {
    const data = userSchema.partial().parse(req.body);
    const db   = getDb();
    if (data.password) {
      data.password_hash = await bcrypt.hash(data.password, 12);
      delete data.password;
    }
    const sets = Object.keys(data).map(k => `${k} = ?`).join(', ');
    db.prepare(`UPDATE users SET ${sets} WHERE id = ?`).run(...Object.values(data), req.params.id);
    res.json({ updated: true });
  } catch (err) {
    res.status(400).json({ error: err.message });
  }
});

// GET/POST /api/users/whatsapp — gerenciar números autorizados no WhatsApp
router.get('/whatsapp', authenticate, authorize('admin'), (req, res) => {
  const db = getDb();
  res.json(db.prepare(`
    SELECT wa.*, u.name as user_name, c.name as client_name
    FROM whatsapp_authorized wa
    LEFT JOIN users u ON wa.user_id = u.id
    LEFT JOIN clients c ON wa.client_id = c.id
  `).all());
});

router.post('/whatsapp', authenticate, authorize('admin'), (req, res) => {
  const { phone, user_id, client_id } = req.body;
  if (!phone) return res.status(400).json({ error: 'Telefone obrigatório' });
  const db = getDb();
  const id = uuidv4();
  db.prepare('INSERT OR REPLACE INTO whatsapp_authorized (id,phone,user_id,client_id) VALUES (?,?,?,?)').run(id, phone, user_id, client_id);
  res.status(201).json({ id, phone });
});

router.delete('/whatsapp/:id', authenticate, authorize('admin'), (req, res) => {
  getDb().prepare('UPDATE whatsapp_authorized SET active = 0 WHERE id = ?').run(req.params.id);
  res.json({ deleted: true });
});

module.exports = router;
