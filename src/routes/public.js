const router = require('express').Router();
const { query } = require('../db');
const { requireAuth } = require('../middleware/auth');
const { MOVIE_SELECT } = require('./movies');

// GET /api/genres
router.get('/genres', async (_req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT g.*, COUNT(m.id)::int AS movies_count
       FROM genres g
       LEFT JOIN movie_genres mg ON mg.genre_id = g.id
       LEFT JOIN movies m ON m.id = mg.movie_id AND m.is_published
       GROUP BY g.id ORDER BY g.name`
    );
    res.json(rows);
  } catch (e) { next(e); }
});

// GET /api/actors?search=&page=&limit=
router.get('/actors', async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 20));
    const params = [];
    let where = '';
    if (req.query.search) { params.push(`%${req.query.search}%`); where = 'WHERE a.name ILIKE $1'; }
    const total = (await query(`SELECT COUNT(*)::int c FROM actors a ${where}`, params)).rows[0].c;
    params.push(limit, (page - 1) * limit);
    const { rows } = await query(
      `SELECT a.id, a.name, a.slug, a.photo_url, a.birth_year, a.country,
         (SELECT COUNT(*)::int FROM movie_actors ma JOIN movies m ON m.id = ma.movie_id
          WHERE ma.actor_id = a.id AND m.is_published) AS movies_count
       FROM actors a ${where} ORDER BY a.name
       LIMIT $${params.length - 1} OFFSET $${params.length}`, params);
    res.json({ items: rows, page, limit, total, pages: Math.ceil(total / limit) });
  } catch (e) { next(e); }
});

// GET /api/actors/:idOrSlug — актёр и его фильмы
router.get('/actors/:key', async (req, res, next) => {
  try {
    const isId = /^\d+$/.test(req.params.key);
    const { rows } = await query(`SELECT * FROM actors WHERE ${isId ? 'id' : 'slug'} = $1`, [req.params.key]);
    const actor = rows[0];
    if (!actor) return res.status(404).json({ error: 'Актёр не найден' });
    actor.movies = (await query(
      `SELECT m.*, ma.character FROM (${MOVIE_SELECT}) m JOIN movie_actors ma ON ma.movie_id = m.id
       WHERE ma.actor_id = $1 AND m.is_published ORDER BY m.year DESC NULLS LAST`, [actor.id])).rows;
    res.json(actor);
  } catch (e) { next(e); }
});

// GET /api/me/favorites
router.get('/me/favorites', requireAuth, async (req, res, next) => {
  try {
    const { rows } = await query(
      `${MOVIE_SELECT} JOIN favorites f ON f.movie_id = m.id
       WHERE f.user_id = $1 AND m.is_published ORDER BY f.created_at DESC`,
      [req.user.id]
    );
    res.json(rows);
  } catch (e) { next(e); }
});

// GET /api/me/history — recently watched
router.get('/me/history', requireAuth, async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT * FROM (${MOVIE_SELECT}) m
       JOIN (SELECT movie_id, MAX(created_at) AS watched_at FROM views WHERE user_id = $1 GROUP BY movie_id) h
         ON h.movie_id = m.id
       WHERE m.is_published ORDER BY h.watched_at DESC LIMIT 50`,
      [req.user.id]
    );
    res.json(rows);
  } catch (e) { next(e); }
});

module.exports = router;
