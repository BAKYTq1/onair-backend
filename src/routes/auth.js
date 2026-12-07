const router = require('express').Router();
const bcrypt = require('bcryptjs');
const rateLimit = require('express-rate-limit');
const { query } = require('../db');
const { sign, requireAuth } = require('../middleware/auth');

const limiter = rateLimit({ windowMs: 15 * 60 * 1000, max: 50 });

const publicUser = (u) => ({ id: u.id, email: u.email, name: u.name, role: u.role, created_at: u.created_at });

router.post('/register', limiter, async (req, res, next) => {
  try {
    const { email, password, name, admin_code } = req.body || {};
    if (!email || !password || !name) return res.status(400).json({ error: 'email, password и name обязательны' });
    if (String(password).length < 6) return res.status(400).json({ error: 'Пароль минимум 6 символов' });
    let role = 'user';
    if (admin_code) {
      if (!process.env.ADMIN_CODE || admin_code !== process.env.ADMIN_CODE) {
        return res.status(403).json({ error: 'Неверный код администратора' });
      }
      role = 'admin';
    }
    const hash = await bcrypt.hash(password, 10);
    const { rows } = await query(
      'INSERT INTO users (email, name, password_hash, role) VALUES ($1,$2,$3,$4) RETURNING *',
      [email.toLowerCase().trim(), name.trim(), hash, role]
    );
    res.status(201).json({ token: sign(rows[0]), user: publicUser(rows[0]) });
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ error: 'Email уже зарегистрирован' });
    next(e);
  }
});

router.post('/login', limiter, async (req, res, next) => {
  try {
    const { email, password } = req.body || {};
    const { rows } = await query('SELECT * FROM users WHERE email = $1', [String(email || '').toLowerCase().trim()]);
    const u = rows[0];
    if (!u || !(await bcrypt.compare(String(password || ''), u.password_hash))) {
      return res.status(401).json({ error: 'Неверный email или пароль' });
    }
    res.json({ token: sign(u), user: publicUser(u) });
  } catch (e) { next(e); }
});

router.get('/me', requireAuth, async (req, res, next) => {
  try {
    const { rows } = await query('SELECT * FROM users WHERE id = $1', [req.user.id]);
    if (!rows[0]) return res.status(404).json({ error: 'Пользователь не найден' });
    res.json(publicUser(rows[0]));
  } catch (e) { next(e); }
});

module.exports = router;
