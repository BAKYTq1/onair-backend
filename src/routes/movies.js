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
    (SELECT COUNT(*)::int FROM ratings r WHERE r.movie_id = m.id) AS ratings_count,
    (SELECT COUNT(*)::int FROM reviews rv WHERE rv.movie_id = m.id) AS reviews_count,
    CASE WHEN substring(m.trailer_url from '(?:v=|youtu\\.be/|embed/|shorts/)([A-Za-z0-9_-]{11})') IS NOT NULL
         THEN 'https://www.youtube.com/embed/' || substring(m.trailer_url from '(?:v=|youtu\\.be/|embed/|shorts/)([A-Za-z0-9_-]{11})')
    END AS trailer_embed_url
  FROM movies m`;

const SORTS = {
  new: 'm.created_at DESC, m.id DESC',
  year: 'm.year DESC NULLS LAST, m.id DESC',
  popular: 'views_count DESC, m.id DESC',
  rating: 'rating DESC NULLS LAST, ratings_count DESC',
  title: 'm.title ASC',
};

// cast of one movie
async function getCast(movieId) {
  const { rows } = await query(
    `SELECT a.id, a.name, a.slug, a.photo_url, ma.character
     FROM movie_actors ma JOIN actors a ON a.id = ma.actor_id
     WHERE ma.movie_id = $1 ORDER BY ma.position, a.name`, [movieId]);
  return rows;
}

// numeric :id guard for action routes
router.param('id', (req, res, next, id) => {
  if (!/^\d+$/.test(id)) return res.status(400).json({ error: 'Некорректный id' });
  next();
});

const num = (v) => (v === undefined || v === '' || Number.isNaN(Number(v)) ? null : Number(v));

// GET /api/movies — каталог с фильтрами
router.get('/', async (req, res, next) => {
  try {
    const q = req.query;
    const page = Math.max(1, parseInt(q.page) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(q.limit) || 20));
    const where = ['m.is_published = true'];
    const outer = [];
    const params = [];
    const p = (v) => { params.push(v); return `$${params.length}`; };

    if (q.search) { const s = p(`%${q.search}%`); where.push(`(m.title ILIKE ${s} OR m.description ILIKE ${s} OR m.director ILIKE ${s})`); }
    if (num(q.year) !== null) where.push(`m.year = ${p(num(q.year))}`);
    if (num(q.year_from) !== null) where.push(`m.year >= ${p(num(q.year_from))}`);
    if (num(q.year_to) !== null) where.push(`m.year <= ${p(num(q.year_to))}`);
    if (num(q.duration_max) !== null) where.push(`m.duration_min <= ${p(num(q.duration_max))}`);
    if (q.country) where.push(`m.country ILIKE ${p(`%${q.country}%`)}`);
    if (q.age_rating) where.push(`m.age_rating = ${p(q.age_rating)}`);
    if (q.featured === 'true') where.push('m.is_featured = true');
    if (q.genre) {
      // genre=drama или genre=drama,comedy (любой из жанров)
      const list = String(q.genre).split(',').map((x) => x.trim()).filter(Boolean);
      where.push(`EXISTS (SELECT 1 FROM movie_genres mg JOIN genres g ON g.id = mg.genre_id WHERE mg.movie_id = m.id AND g.slug = ANY(${p(list)}))`);
    }
    if (q.actor) {
      const key = /^\d+$/.test(q.actor) ? 'a.id = ' + p(parseInt(q.actor)) : 'a.slug = ' + p(q.actor);
      where.push(`EXISTS (SELECT 1 FROM movie_actors ma JOIN actors a ON a.id = ma.actor_id WHERE ma.movie_id = m.id AND ${key})`);
    }
    if (num(q.rating_min) !== null) outer.push(`m.rating >= ${p(num(q.rating_min))}`);
    if (num(q.rating_max) !== null) outer.push(`m.rating <= ${p(num(q.rating_max))}`);

    const base = `SELECT * FROM (${MOVIE_SELECT} WHERE ${where.join(' AND ')}) m ${outer.length ? 'WHERE ' + outer.join(' AND ') : ''}`;
    const total = (await query(`SELECT COUNT(*)::int AS c FROM (${base}) x`, params)).rows[0].c;
    const lim = p(limit), off = p((page - 1) * limit);
    const { rows } = await query(`${base} ORDER BY ${SORTS[q.sort] || SORTS.new} LIMIT ${lim} OFFSET ${off}`, params);
    res.json({ items: rows, page, limit, total, pages: Math.ceil(total / limit) });
  } catch (e) { next(e); }
});

// GET /api/movies/:id/similar — похожие по жанрам
router.get('/:id/similar', async (req, res, next) => {
  try {
    const limit = Math.min(30, Math.max(1, parseInt(req.query.limit) || 10));
    const { rows } = await query(
      `SELECT s.* FROM (${MOVIE_SELECT}) s
       JOIN (SELECT mg2.movie_id, COUNT(*) AS common
             FROM movie_genres mg1 JOIN movie_genres mg2 ON mg2.genre_id = mg1.genre_id AND mg2.movie_id <> mg1.movie_id
             WHERE mg1.movie_id = $1 GROUP BY mg2.movie_id) c ON c.movie_id = s.id
       WHERE s.is_published
       ORDER BY c.common DESC, s.rating DESC NULLS LAST LIMIT $2`,
      [req.params.id, limit]);
    res.json(rows);
  } catch (e) { next(e); }
});

// GET /api/movies/:idOrSlug — карточка фильма с актёрами
router.get('/:key', optionalAuth, async (req, res, next) => {
  try {
    const isId = /^\d+$/.test(req.params.key);
    const { rows } = await query(
      `${MOVIE_SELECT} WHERE ${isId ? 'm.id = $1' : 'm.slug = $1'} AND m.is_published = true`,
      [req.params.key]
    );
    const movie = rows[0];
    if (!movie) return res.status(404).json({ error: 'Фильм не найден' });
    movie.cast = await getCast(movie.id);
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

module.exports = { router, MOVIE_SELECT, getCast };
