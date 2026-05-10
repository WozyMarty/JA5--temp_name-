'use strict';
const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');
const { getDb } = require('../config/database');
require('dotenv').config();

const JWT_SECRET = process.env.JWT_SECRET || 'dev_secret_TROQUE_EM_PRODUCAO';
const JWT_EXPIRES_IN = process.env.JWT_EXPIRES_IN || '15m';
const JWT_REFRESH_EXPIRES_IN = process.env.JWT_REFRESH_EXPIRES_IN || '7d';

function generateAccessToken(user) {
  return jwt.sign(
    { id: user.id, email: user.email, role: user.role, client_id: user.client_id, name: user.name },
    JWT_SECRET,
    { expiresIn: JWT_EXPIRES_IN, issuer: 'vigiai', audience: 'vigiai-client' }
  );
}

function generateRefreshToken() {
  return crypto.randomBytes(64).toString('hex');
}

async function login(email, password) {
  const db = getDb();
  const user = db.prepare('SELECT * FROM users WHERE email = ? AND active = 1').get(email);
  if (!user) throw { status: 401, message: 'Credenciais inválidas' };

  const valid = await bcrypt.compare(password, user.password_hash);
  if (!valid) throw { status: 401, message: 'Credenciais inválidas' };

  // Atualizar último login
  db.prepare("UPDATE users SET last_login = datetime('now') WHERE id = ?").run(user.id);

  const accessToken = generateAccessToken(user);
  const refreshToken = generateRefreshToken();
  const refreshHash = crypto.createHash('sha256').update(refreshToken).digest('hex');
  const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();

  db.prepare('INSERT INTO refresh_tokens (id, user_id, token_hash, expires_at) VALUES (?, ?, ?, ?)')
    .run(uuidv4(), user.id, refreshHash, expiresAt);

  const { password_hash, ...safeUser } = user;
  return { accessToken, refreshToken, user: safeUser };
}

function refreshAccessToken(refreshToken) {
  const db = getDb();
  const hash = crypto.createHash('sha256').update(refreshToken).digest('hex');
  const record = db.prepare(
    "SELECT rt.*, u.id as uid, u.email, u.role, u.client_id, u.name, u.active FROM refresh_tokens rt JOIN users u ON rt.user_id = u.id WHERE rt.token_hash = ? AND rt.expires_at > datetime('now')"
  ).get(hash);

  if (!record || !record.active) throw { status: 401, message: 'Token de renovação inválido ou expirado' };

  const newAccessToken = generateAccessToken({
    id: record.uid, email: record.email, role: record.role,
    client_id: record.client_id, name: record.name
  });
  return { accessToken: newAccessToken };
}

function logout(refreshToken) {
  if (!refreshToken) return;
  const db = getDb();
  const hash = crypto.createHash('sha256').update(refreshToken).digest('hex');
  db.prepare('DELETE FROM refresh_tokens WHERE token_hash = ?').run(hash);
}

function verifyAccessToken(token) {
  return jwt.verify(token, JWT_SECRET, { issuer: 'vigiai', audience: 'vigiai-client' });
}

module.exports = { login, refreshAccessToken, logout, verifyAccessToken, generateAccessToken };
