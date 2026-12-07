const router = require('express').Router();
const { query } = require('../db');
const { optionalAuth, requireAuth } = require('../middleware/auth');

// shared SELECT with genres, view count and avg rating
const MOVIE_SELECT = `
  SELECT m.*,
    COALESCE((SELECT json_agg(json_build_object('id', g.id, 'name', g.name, 'slug', g.slug) ORDER BY g.name)
              FROM movie_genres mg JOIN genres g ON g.id = mg.genre_id
              WHERE mg.movie_id = m.id), '[]') AS genres,
    (SELECT COUNT(*)::int FROM views v WHERE v.movie_id = m.id) AS views_count,
    (SELECT ROUND(AVG(score)::numeric, 1)::float FROM ratings r WHERE r.movie_id = m.id) AS rating,
    (SELECT COUNT(*)::int FROM ratings r WHERE r.movie_id = m.id) AS ratings_count
  FROM movies m`;

const SORTS = {
  new: 'm.created_at DESC',
  year: 'm.year DESC NULLS LAST',
  popular: 'views_count DESC',
  rating: 'rating DESC NULLS LAST',
  title: 'm.title ASC',
};

// numeric :id guard for action routes
router.param('id', (req, res, next, id) => {
  if (!/^\d+$/.test(id)) return res.status(400).json({ error: 'Некорректный id' });
  next();
});

// GET /api/movies?search=&genre=slug&year=&featured=true&sort=new|popular|rating|year|title&page=&limit=
router.get('/', async (req, res, next) => {
  try {
    const { search, genre, year, featured, sort = 'new' } = req.query;
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 20));
    const where = ['m.is_published = true'];
    const params = [];
    if (search) { params.push(`%${search}%`); where.push(`(m.title ILIKE $${params.length} OR m.description ILIKE $${params.length})`); }
    if (year) { params.push(parseInt(year)); where.push(`m.year = $${params.length}`); }
    if (featured === 'true') where.push('m.is_featured = true');
    if (genre) {
      params.push(genre);
      where.push(`EXISTS (SELECT 1 FROM movie_genres mg JOIN genres g ON g.id = mg.genre_id WHERE mg.movie_id = m.id AND g.slug = $${params.length})`);
    }
    const whereSql = 'WHERE ' + where.join(' AND ');
    const total = (await query(`SELECT COUNT(*)::int AS c FROM movies m ${whereSql}`, params)).rows[0].c;
    params.push(limit, (page - 1) * limit);
    const { rows } = await query(
      `SELECT * FROM (${MOVIE_SELECT} ${whereSql}) m ORDER BY ${SORTS[sort] || SORTS.new} LIMIT $${params.length - 1} OFFSET $${params.length}`,
      params
    );
    res.json({ items: rows, page, limit, total, pages: Math.ceil(total / limit) });
  } catch (e) { next(e); }
});

// GET /api/movies/:idOrSlug
router.get('/:key', optionalAuth, async (req, res, next) => {
  try {
    const isId = /^\d+$/.test(req.params.key);
    const { rows } = await query(
      `${MOVIE_SELECT} WHERE ${isId ? 'm.id = $1' : 'm.slug = $1'} AND m.is_published = true`,
      [req.params.key]
    );
    const movie = rows[0];
    if (!movie) return res.status(404).json({ error: 'Фильм не найден' });
    if (req.user) {
      const [r, f] = await Promise.all([
        query('SELECT score FROM ratings WHERE user_id=$1 AND movie_id=$2', [req.user.id, movie.id]),
        query('SELECT 1 FROM favorites WHERE user_id=$1 AND movie_id=$2', [req.user.id, movie.id]),
      ]);
      movie.my_rating = r.rows[0]?.score ?? null;
      movie.is_favorite = f.rowCount > 0;
    }
    res.json(movie);
  } catch (e) { next(e); }
});

// POST /api/movies/:id/view — call when the player starts
router.post('/:id/view', optionalAuth, async (req, res, next) => {
  try {
    await query('INSERT INTO views (movie_id, user_id) VALUES ($1,$2)', [req.params.id, req.user?.id || null]);
    res.status(201).json({ ok: true });
  } catch (e) {
    if (e.code === '23503') return res.status(404).json({ error: 'Фильм не найден' });
    next(e);
  }
});

// POST /api/movies/:id/rate { score: 1..10 }
router.post('/:id/rate', requireAuth, async (req, res, next) => {
  try {
    const score = parseInt(req.body?.score);
    if (!(score >= 1 && score <= 10)) return res.status(400).json({ error: 'score от 1 до 10' });
    await query(
      `INSERT INTO ratings (user_id, movie_id, score) VALUES ($1,$2,$3)
       ON CONFLICT (user_id, movie_id) DO UPDATE SET score = EXCLUDED.score, created_at = now()`,
      [req.user.id, req.params.id, score]
    );
    res.json({ ok: true, score });
  } catch (e) {
    if (e.code === '23503') return res.status(404).json({ error: 'Фильм не найден' });
    next(e);
  }
});

// favorites
router.post('/:id/favorite', requireAuth, async (req, res, next) => {
  try {
    await query('INSERT INTO favorites (user_id, movie_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [req.user.id, req.params.id]);
    res.status(201).json({ ok: true });
  } catch (e) {
    if (e.code === '23503') return res.status(404).json({ error: 'Фильм не найден' });
    next(e);
  }
});
router.delete('/:id/favorite', requireAuth, async (req, res, next) => {
  try {
    await query('DELETE FROM favorites WHERE user_id=$1 AND movie_id=$2', [req.user.id, req.params.id]);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

module.exports = { router, MOVIE_SELECT };
