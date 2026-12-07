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
