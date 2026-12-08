// Текстовые отзывы и лайки к ним
const router = require('express').Router();
const { query } = require('../db');
const { optionalAuth, requireAuth } = require('../middleware/auth');

router.param('id', (req, res, next, id) => {
  if (!/^\d+$/.test(id)) return res.status(400).json({ error: 'Некорректный id' });
  next();
});

const TEXT_MIN = 3;
const TEXT_MAX = 2000;

function checkText(text) {
  const t = String(text ?? '').trim();
  if (t.length < TEXT_MIN) return { error: `Текст отзыва минимум ${TEXT_MIN} символа` };
  if (t.length > TEXT_MAX) return { error: `Текст отзыва максимум ${TEXT_MAX} символов` };
  return { text: t };
}

function checkScore(score) {
  if (score === undefined || score === null || score === '') return { score: undefined };
  const s = parseInt(score);
  if (!(s >= 1 && s <= 10)) return { error: 'score от 1 до 10' };
  return { score: s };
}

async function saveScore(userId, movieId, score) {
  if (score === undefined) return;
  await query(
    `INSERT INTO ratings (user_id, movie_id, score) VALUES ($1,$2,$3)
     ON CONFLICT (user_id, movie_id) DO UPDATE SET score = EXCLUDED.score, created_at = now()`,
    [userId, movieId, score]);
}

// $1 = id текущего пользователя (или null)
const REVIEW_SELECT = `
  SELECT rv.id, rv.movie_id, rv.text, rv.created_at, rv.updated_at,
    json_build_object('id', u.id, 'name', u.name) AS user,
    (SELECT score FROM ratings r WHERE r.user_id = rv.user_id AND r.movie_id = rv.movie_id) AS score,
    (SELECT COUNT(*)::int FROM review_likes l WHERE l.review_id = rv.id) AS likes_count,
    EXISTS (SELECT 1 FROM review_likes l WHERE l.review_id = rv.id AND l.user_id = $1) AS liked_by_me,
    (rv.user_id = $1) AS is_mine
  FROM reviews rv JOIN users u ON u.id = rv.user_id`;

const SORTS = { new: 'rv.created_at DESC', popular: 'likes_count DESC, rv.created_at DESC' };

async function getReview(id, userId) {
  return (await query(`${REVIEW_SELECT} WHERE rv.id = $2`, [userId || null, id])).rows[0];
}

// GET /api/movies/:id/reviews?sort=new|popular&page=&limit=
router.get('/movies/:id/reviews', optionalAuth, async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(100, Math.max(1, parseInt(req.query.limit) || 20));
    const exists = await query('SELECT 1 FROM movies WHERE id=$1 AND is_published', [req.params.id]);
    if (!exists.rowCount) return res.status(404).json({ error: 'Фильм не найден' });
    const total = (await query('SELECT COUNT(*)::int c FROM reviews WHERE movie_id=$1', [req.params.id])).rows[0].c;
    const { rows } = await query(
      `SELECT * FROM (${REVIEW_SELECT} WHERE rv.movie_id = $2) rv
       ORDER BY ${(SORTS[req.query.sort] || SORTS.new).replace(/rv\./g, '')} LIMIT $3 OFFSET $4`,
      [req.user?.id || null, req.params.id, limit, (page - 1) * limit]);
    res.json({ items: rows, page, limit, total, pages: Math.ceil(total / limit) });
  } catch (e) { next(e); }
});

// POST /api/movies/:id/reviews { text, score? } — один отзыв на фильм от пользователя
router.post('/movies/:id/reviews', requireAuth, async (req, res, next) => {
  try {
    const t = checkText(req.body?.text);
    if (t.error) return res.status(400).json({ error: t.error });
    const s = checkScore(req.body?.score);
    if (s.error) return res.status(400).json({ error: s.error });
    const movie = await query('SELECT 1 FROM movies WHERE id=$1 AND is_published', [req.params.id]);
    if (!movie.rowCount) return res.status(404).json({ error: 'Фильм не найден' });
    const ins = await query(
      `INSERT INTO reviews (movie_id, user_id, text) VALUES ($1,$2,$3)
       ON CONFLICT (movie_id, user_id) DO NOTHING RETURNING id`,
      [req.params.id, req.user.id, t.text]);
    if (!ins.rowCount) {
      const own = await query('SELECT id FROM reviews WHERE movie_id=$1 AND user_id=$2', [req.params.id, req.user.id]);
      return res.status(409).json({ error: 'Вы уже оставили отзыв на этот фильм. Измените его: PUT /api/reviews/' + own.rows[0]?.id, review_id: own.rows[0]?.id });
    }
    await saveScore(req.user.id, req.params.id, s.score);
    res.status(201).json(await getReview(ins.rows[0].id, req.user.id));
  } catch (e) { next(e); }
});

// PUT /api/reviews/:id { text?, score? } — только свой
router.put('/reviews/:id', requireAuth, async (req, res, next) => {
  try {
    const cur = (await query('SELECT user_id, movie_id FROM reviews WHERE id=$1', [req.params.id])).rows[0];
    if (!cur) return res.status(404).json({ error: 'Отзыв не найден' });
    if (cur.user_id !== req.user.id) return res.status(403).json({ error: 'Можно изменять только свой отзыв' });
    const s = checkScore(req.body?.score);
    if (s.error) return res.status(400).json({ error: s.error });
    if (req.body?.text !== undefined) {
      const t = checkText(req.body.text);
      if (t.error) return res.status(400).json({ error: t.error });
      await query('UPDATE reviews SET text=$1, updated_at=now() WHERE id=$2', [t.text, req.params.id]);
    }
    await saveScore(req.user.id, cur.movie_id, s.score);
    res.json(await getReview(req.params.id, req.user.id));
  } catch (e) { next(e); }
});

// DELETE /api/reviews/:id — автор или любой админ (модерация). Оценка остаётся.
router.delete('/reviews/:id', requireAuth, async (req, res, next) => {
  try {
    const cur = (await query('SELECT user_id FROM reviews WHERE id=$1', [req.params.id])).rows[0];
    if (!cur) return res.status(404).json({ error: 'Отзыв не найден' });
    if (cur.user_id !== req.user.id && req.user.role !== 'admin') return res.status(403).json({ error: 'Можно удалить только свой отзыв' });
    await query('DELETE FROM reviews WHERE id=$1', [req.params.id]);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

// лайки
router.post('/reviews/:id/like', requireAuth, async (req, res, next) => {
  try {
    const r = await query('INSERT INTO review_likes (review_id, user_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [req.params.id, req.user.id]);
    const c = (await query('SELECT COUNT(*)::int c FROM review_likes WHERE review_id=$1', [req.params.id])).rows[0].c;
    res.status(r.rowCount ? 201 : 200).json({ ok: true, liked: true, likes_count: c });
  } catch (e) {
    if (e.code === '23503') return res.status(404).json({ error: 'Отзыв не найден' });
    next(e);
  }
});
router.delete('/reviews/:id/like', requireAuth, async (req, res, next) => {
  try {
    await query('DELETE FROM review_likes WHERE review_id=$1 AND user_id=$2', [req.params.id, req.user.id]);
    const c = (await query('SELECT COUNT(*)::int c FROM review_likes WHERE review_id=$1', [req.params.id])).rows[0].c;
    res.json({ ok: true, liked: false, likes_count: c });
  } catch (e) { next(e); }
});

// GET /api/me/reviews — мои отзывы
router.get('/me/reviews', requireAuth, async (req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT rv.*, json_build_object('id', m.id, 'title', m.title, 'slug', m.slug, 'poster_url', m.poster_url) AS movie
       FROM (${REVIEW_SELECT} WHERE rv.user_id = $1) rv JOIN movies m ON m.id = rv.movie_id
       ORDER BY rv.created_at DESC`, [req.user.id]);
    res.json(rows);
  } catch (e) { next(e); }
});

// GET /api/reviews/latest?limit= — свежие отзывы по всему сайту (для главной)
router.get('/reviews/latest', optionalAuth, async (req, res, next) => {
  try {
    const limit = Math.min(50, Math.max(1, parseInt(req.query.limit) || 10));
    const { rows } = await query(
      `SELECT rv.*, json_build_object('id', m.id, 'title', m.title, 'slug', m.slug, 'poster_url', m.poster_url) AS movie
       FROM (${REVIEW_SELECT}) rv JOIN movies m ON m.id = rv.movie_id AND m.is_published
       ORDER BY rv.created_at DESC LIMIT $2`, [req.user?.id || null, limit]);
    res.json(rows);
  } catch (e) { next(e); }
});

module.exports = router;
