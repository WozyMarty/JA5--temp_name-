'use strict';
const { verifyAccessToken } = require('../services/authService');

// Middleware: verifica JWT e injeta user no req
function authenticate(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.startsWith('Bearer ') ? authHeader.slice(7) : null;

  if (!token) return res.status(401).json({ error: 'Token de acesso não fornecido' });

  try {
    req.user = verifyAccessToken(token);
    next();
  } catch (err) {
    if (err.name === 'TokenExpiredError') return res.status(401).json({ error: 'Token expirado', code: 'TOKEN_EXPIRED' });
    return res.status(401).json({ error: 'Token inválido' });
  }
}

// Middleware: exige roles específicas
function authorize(...roles) {
  return (req, res, next) => {
    if (!req.user) return res.status(401).json({ error: 'Não autenticado' });
    if (!roles.includes(req.user.role)) {
      return res.status(403).json({ error: 'Acesso negado. Permissão insuficiente.' });
    }
    next();
  };
}

// Middleware: garante que cliente só acessa seus próprios dados
function scopeToClient(req, res, next) {
  if (!req.user) return res.status(401).json({ error: 'Não autenticado' });
  // Admin e operator enxergam tudo
  if (req.user.role === 'admin' || req.user.role === 'operator') return next();
  // Client só enxerga seus dados
  if (req.user.role === 'client') {
    req.clientScope = req.user.client_id;
    return next();
  }
  return res.status(403).json({ error: 'Acesso negado' });
}

module.exports = { authenticate, authorize, scopeToClient };
