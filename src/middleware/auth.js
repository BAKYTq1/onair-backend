const jwt = require('jsonwebtoken');

const SECRET = () => process.env.JWT_SECRET || 'dev-secret-change-me';

function sign(user) {
  return jwt.sign({ id: user.id, role: user.role }, SECRET(), { expiresIn: '7d' });
}

function readToken(req) {
  const h = req.headers.authorization || '';
  return h.startsWith('Bearer ') ? h.slice(7) : null;
}

// attaches req.user if a valid token is present, never blocks
function optionalAuth(req, _res, next) {
  const t = readToken(req);
  if (t) {
    try { req.user = jwt.verify(t, SECRET()); } catch (_) { /* ignore */ }
  }
  next();
}

function requireAuth(req, res, next) {
  const t = readToken(req);
  if (!t) return res.status(401).json({ error: 'Требуется авторизация' });
  try {
    req.user = jwt.verify(t, SECRET());
    next();
  } catch (_) {
    res.status(401).json({ error: 'Неверный или истёкший токен' });
  }
}

function requireAdmin(req, res, next) {
  requireAuth(req, res, () => {
    if (req.user.role !== 'admin') return res.status(403).json({ error: 'Только для администратора' });
    next();
  });
}

module.exports = { sign, optionalAuth, requireAuth, requireAdmin };
