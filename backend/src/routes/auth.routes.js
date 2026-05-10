'use strict';
const express  = require('express');
const { login, refreshAccessToken, logout } = require('../services/authService');
const { loginLimiter } = require('../middleware/rateLimit');
const { authenticate } = require('../middleware/auth');
const { getDb } = require('../config/database');
const { z } = require('zod');

const router = express.Router();

const loginSchema = z.object({
  email:    z.string().email('E-mail inválido'),
  password: z.string().min(6, 'Senha deve ter no mínimo 6 caracteres')
});

// POST /api/auth/login
router.post('/login', loginLimiter, async (req, res) => {
  try {
    const { email, password } = loginSchema.parse(req.body);
    const { accessToken, refreshToken, user } = await login(email, password);

    res.cookie('refreshToken', refreshToken, {
      httpOnly: true, secure: process.env.NODE_ENV === 'production',
      sameSite: 'strict', maxAge: 7 * 24 * 60 * 60 * 1000
    });

    res.json({ accessToken, user: { id: user.id, name: user.name, email: user.email, role: user.role, client_id: user.client_id } });
  } catch (err) {
    if (err.issues) return res.status(400).json({ error: err.issues[0].message });
    res.status(err.status || 500).json({ error: err.message || 'Erro interno' });
  }
});

// POST /api/auth/refresh
router.post('/refresh', (req, res) => {
  try {
    const token = req.cookies?.refreshToken;
    if (!token) return res.status(401).json({ error: 'Refresh token não encontrado' });
    const { accessToken } = refreshAccessToken(token);
    res.json({ accessToken });
  } catch (err) {
    res.clearCookie('refreshToken');
    res.status(err.status || 401).json({ error: err.message });
  }
});

// POST /api/auth/logout
router.post('/logout', (req, res) => {
  logout(req.cookies?.refreshToken);
  res.clearCookie('refreshToken');
  res.json({ message: 'Logout realizado com sucesso' });
});

// GET /api/auth/me
router.get('/me', authenticate, (req, res) => {
  const db = getDb();
  const user = db.prepare('SELECT id,name,email,role,phone,client_id,last_login FROM users WHERE id = ?').get(req.user.id);
  if (!user) return res.status(404).json({ error: 'Usuário não encontrado' });
  res.json(user);
});

module.exports = router;
