const router = require('express').Router();
const db = require('../db');
const { query } = db;
const { requireAdmin } = require('../middleware/auth');
const { MOVIE_SELECT, getCast } = require('./movies');
const { slugify, uniqueSlug, toInt } = require('../utils');

router.use(requireAdmin);
router.param('id', (req, res, next, id) => {
  if (!/^\d+$/.test(id)) return res.status(400).json({ error: 'Некорректный id' });
  next();
});

/* ---------- права ----------
   Главный админ (ADMIN_EMAIL из настроек, преподаватель) может всё.
   Остальные админы (ученики) меняют и удаляют только то, что создали сами. */

router.use(async (req, _res, next) => {
  try {
    const { rows } = await query('SELECT email FROM users WHERE id=$1', [req.user.id]);
    const owner = (process.env.ADMIN_EMAIL || '').toLowerCase();
    req.isSuper = !!owner && rows[0]?.email === owner;
    next();
  } catch (e) { next(e); }
});

const canEdit = (req, createdBy) => req.isSuper || createdBy === req.user.id;
const forbidOwn = (res) => res.status(403).json({ error: 'Можно изменять и удалять только то, что вы добавили сами' });
const superOnly = (req, res, next) => (req.isSuper ? next() : res.status(403).json({ error: 'Только для главного администратора' }));

/* ---------- фильмы ---------- */

const FIELDS = ['title', 'description', 'year', 'duration_min', 'country', 'director', 'age_rating',
  'poster_url', 'backdrop_url', 'trailer_url', 'video_url', 'is_published', 'is_featured'];

function pickMovie(body) {
  const out = {};
  for (const f of FIELDS) if (body[f] !== undefined) out[f] = body[f] === '' ? null : body[f];
  for (const n of ['year', 'duration_min']) if (n in out) out[n] = toInt(out[n]);
  for (const b of ['is_published', 'is_featured']) if (b in out) out[b] = out[b] === true || out[b] === 'true';
  return out;
}

async function setGenres(client, movieId, genreIds) {
  if (!Array.isArray(genreIds)) return;
  await client.query('DELETE FROM movie_genres WHERE movie_id=$1', [movieId]);
  for (const g of genreIds) {
    await client.query('INSERT INTO movie_genres (movie_id, genre_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [movieId, toInt(g)]);
  }
}

// cast: [{ actor_id: 3, character: 'Нео' }, ...]  — порядок в массиве = порядок в титрах
async function setCast(client, movieId, cast) {
  if (!Array.isArray(cast)) return;
  await client.query('DELETE FROM movie_actors WHERE movie_id=$1', [movieId]);
  let pos = 0;
  for (const c of cast) {
    const actorId = toInt(typeof c === 'object' ? c.actor_id : c);
    if (!actorId) continue;
    await client.query(
      'INSERT INTO movie_actors (movie_id, actor_id, character, position) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING',
      [movieId, actorId, (typeof c === 'object' && c.character) || null, pos++]);
  }
}

async function getMovie(id) {
  const m = (await query(`${MOVIE_SELECT} WHERE m.id=$1`, [id])).rows[0];
  if (m) m.cast = await getCast(id);
  return m;
}

const fkError = (e, res) => {
  if (e.code === '23503') { res.status(400).json({ error: 'Неизвестный жанр или актёр (проверьте genre_ids / cast)' }); return true; }
  return false;
};

// GET /api/admin/movies?search=&mine=true&page=&limit=  (вместе с черновиками)
router.get('/movies', async (req, res, next) => {
  try {
    const page = Math.max(1, parseInt(req.query.page) || 1);
    const limit = Math.min(200, Math.max(1, parseInt(req.query.limit) || 50));
    const params = [];
    const where = [];
    if (req.query.search) { params.push(`%${req.query.search}%`); where.push(`m.title ILIKE $${params.length}`); }
    if (req.query.mine === 'true') { params.push(req.user.id); where.push(`m.created_by = $${params.length}`); }
    const w = where.length ? 'WHERE ' + where.join(' AND ') : '';
    const total = (await query(`SELECT COUNT(*)::int c FROM movies m ${w}`, params)).rows[0].c;
    params.push(limit, (page - 1) * limit);
    const { rows } = await query(
      `${MOVIE_SELECT} ${w} ORDER BY m.created_at DESC, m.id DESC LIMIT $${params.length - 1} OFFSET $${params.length}`, params);
    for (const m of rows) m.can_edit = canEdit(req, m.created_by);
    res.json({ items: rows, page, limit, total, pages: Math.ceil(total / limit) });
  } catch (e) { next(e); }
});

router.get('/movies/:id', async (req, res, next) => {
  try {
    const m = await getMovie(req.params.id);
    if (!m) return res.status(404).json({ error: 'Фильм не найден' });
    m.can_edit = canEdit(req, m.created_by);
    res.json(m);
  } catch (e) { next(e); }
});

// POST /api/admin/movies  { title, ..., genre_ids: [1,2], cast: [{actor_id, character}] }
router.post('/movies', async (req, res, next) => {
  const client = await db.pool.connect();
  try {
    const data = pickMovie(req.body || {});
    if (!data.title) return res.status(400).json({ error: 'Название обязательно' });
    await client.query('BEGIN');
    data.slug = await uniqueSlug(client, 'movies', slugify(req.body.slug || data.title, 'movie'));
    data.created_by = req.user.id;
    const cols = Object.keys(data);
    const { rows } = await client.query(
      `INSERT INTO movies (${cols.join(',')}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(',')}) RETURNING id`,
      cols.map((c) => data[c]));
    await setGenres(client, rows[0].id, req.body.genre_ids);
    await setCast(client, rows[0].id, req.body.cast);
    await client.query('COMMIT');
    res.status(201).json(await getMovie(rows[0].id));
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    if (!fkError(e, res)) next(e);
  } finally { client.release(); }
});

// PUT /api/admin/movies/:id — можно передать только изменённые поля
router.put('/movies/:id', async (req, res, next) => {
  const client = await db.pool.connect();
  try {
    const id = parseInt(req.params.id);
    const data = pickMovie(req.body || {});
    await client.query('BEGIN');
    const cur = await client.query('SELECT created_by FROM movies WHERE id=$1 FOR UPDATE', [id]);
    if (!cur.rowCount) { await client.query('ROLLBACK'); return res.status(404).json({ error: 'Фильм не найден' }); }
    if (!canEdit(req, cur.rows[0].created_by)) { await client.query('ROLLBACK'); return forbidOwn(res); }
    if (data.title === null) { await client.query('ROLLBACK'); return res.status(400).json({ error: 'Название не может быть пустым' }); }
    if (req.body.slug) data.slug = await uniqueSlug(client, 'movies', slugify(req.body.slug, 'movie'), id);
    const cols = Object.keys(data);
    if (cols.length) {
      await client.query(
        `UPDATE movies SET ${cols.map((c, i) => `${c}=$${i + 1}`).join(',')}, updated_at=now() WHERE id=$${cols.length + 1}`,
        [...cols.map((c) => data[c]), id]);
    }
    await setGenres(client, id, req.body.genre_ids);
    await setCast(client, id, req.body.cast);
    await client.query('COMMIT');
    res.json(await getMovie(id));
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    if (!fkError(e, res)) next(e);
  } finally { client.release(); }
});

router.delete('/movies/:id', async (req, res, next) => {
  try {
    const cur = await query('SELECT created_by FROM movies WHERE id=$1', [req.params.id]);
    if (!cur.rowCount) return res.status(404).json({ error: 'Фильм не найден' });
    if (!canEdit(req, cur.rows[0].created_by)) return forbidOwn(res);
    await query('DELETE FROM movies WHERE id=$1', [req.params.id]);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

/* ---------- актёры ---------- */

const ACTOR_FIELDS = ['name', 'photo_url', 'bio', 'birth_year', 'country'];
function pickActor(body) {
  const out = {};
  for (const f of ACTOR_FIELDS) if (body[f] !== undefined) out[f] = body[f] === '' ? null : body[f];
  if ('birth_year' in out) out.birth_year = toInt(out.birth_year);
  return out;
}

router.post('/actors', async (req, res, next) => {
  const client = await db.pool.connect();
  try {
    const data = pickActor(req.body || {});
    if (!data.name) return res.status(400).json({ error: 'Имя актёра обязательно' });
    data.slug = await uniqueSlug(client, 'actors', slugify(req.body.slug || data.name, 'actor'));
    data.created_by = req.user.id;
    const cols = Object.keys(data);
    const { rows } = await client.query(
      `INSERT INTO actors (${cols.join(',')}) VALUES (${cols.map((_, i) => `$${i + 1}`).join(',')}) RETURNING *`,
      cols.map((c) => data[c]));
    res.status(201).json(rows[0]);
  } catch (e) { next(e); } finally { client.release(); }
});

router.put('/actors/:id', async (req, res, next) => {
  const client = await db.pool.connect();
  try {
    const id = parseInt(req.params.id);
    const cur = await client.query('SELECT created_by FROM actors WHERE id=$1', [id]);
    if (!cur.rowCount) return res.status(404).json({ error: 'Актёр не найден' });
    if (!canEdit(req, cur.rows[0].created_by)) return forbidOwn(res);
    const data = pickActor(req.body || {});
    if (data.name === null) return res.status(400).json({ error: 'Имя не может быть пустым' });
    if (req.body.slug) data.slug = await uniqueSlug(client, 'actors', slugify(req.body.slug, 'actor'), id);
    const cols = Object.keys(data);
    if (cols.length) {
      await client.query(`UPDATE actors SET ${cols.map((c, i) => `${c}=$${i + 1}`).join(',')} WHERE id=$${cols.length + 1}`,
        [...cols.map((c) => data[c]), id]);
    }
    res.json((await client.query('SELECT * FROM actors WHERE id=$1', [id])).rows[0]);
  } catch (e) { next(e); } finally { client.release(); }
});

router.delete('/actors/:id', async (req, res, next) => {
  try {
    const cur = await query('SELECT created_by FROM actors WHERE id=$1', [req.params.id]);
    if (!cur.rowCount) return res.status(404).json({ error: 'Актёр не найден' });
    if (!canEdit(req, cur.rows[0].created_by)) return forbidOwn(res);
    await query('DELETE FROM actors WHERE id=$1', [req.params.id]);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

/* ---------- жанры ---------- */

router.post('/genres', async (req, res, next) => {
  try {
    const name = String(req.body?.name || '').trim();
    if (!name) return res.status(400).json({ error: 'Название жанра обязательно' });
    const { rows } = await query('INSERT INTO genres (name, slug) VALUES ($1,$2) RETURNING *', [name, slugify(req.body.slug || name, 'genre')]);
    res.status(201).json(rows[0]);
  } catch (e) {
    if (e.code === '23505') return res.status(409).json({ error: 'Такой жанр уже есть' });
    next(e);
  }
});

// жанры общие для всех — удаляет только главный админ
router.delete('/genres/:id', superOnly, async (req, res, next) => {
  try {
    await query('DELETE FROM genres WHERE id=$1', [req.params.id]);
    res.json({ ok: true });
  } catch (e) { next(e); }
});

/* ---------- пользователи ---------- */

router.get('/users', async (_req, res, next) => {
  try {
    const { rows } = await query(
      `SELECT u.id, u.email, u.name, u.role, u.created_at,
         (SELECT COUNT(*)::int FROM views v WHERE v.user_id = u.id) AS views_count
       FROM users u ORDER BY u.created_at DESC LIMIT 500`);
    res.json(rows);
  } catch (e) { next(e); }
});

router.patch('/users/:id/role', superOnly, async (req, res, next) => {
  try {
    const role = req.body?.role;
    if (!['user', 'admin'].includes(role)) return res.status(400).json({ error: 'role: user | admin' });
    if (parseInt(req.params.id) === req.user.id && role !== 'admin') return res.status(400).json({ error: 'Нельзя снять права с себя' });
    const { rows } = await query('UPDATE users SET role=$1 WHERE id=$2 RETURNING id, email, name, role', [role, req.params.id]);
    if (!rows[0]) return res.status(404).json({ error: 'Пользователь не найден' });
    res.json(rows[0]);
  } catch (e) { next(e); }
});

/* ---------- статистика ---------- */

// GET /api/admin/stats?days=30
router.get('/stats', async (req, res, next) => {
  try {
    const days = Math.min(365, Math.max(1, parseInt(req.query.days) || 30));
    const [totals, viewsByDay, usersByDay, topMovies, topRated, byGenre] = await Promise.all([
      query(`SELECT
        (SELECT COUNT(*)::int FROM movies) AS movies,
        (SELECT COUNT(*)::int FROM movies WHERE is_published) AS published,
        (SELECT COUNT(*)::int FROM actors) AS actors,
        (SELECT COUNT(*)::int FROM users) AS users,
        (SELECT COUNT(*)::int FROM views) AS views,
        (SELECT COUNT(*)::int FROM views WHERE created_at >= now() - interval '1 day') AS views_today,
        (SELECT COUNT(*)::int FROM views WHERE created_at >= now() - ($1 || ' days')::interval) AS views_period,
        (SELECT COUNT(*)::int FROM users WHERE created_at >= now() - ($1 || ' days')::interval) AS new_users_period,
        (SELECT COUNT(*)::int FROM ratings) AS ratings,
        (SELECT ROUND(AVG(score)::numeric, 2)::float FROM ratings) AS avg_rating,
        (SELECT COUNT(*)::int FROM favorites) AS favorites,
        (SELECT COUNT(*)::int FROM reviews) AS reviews,
        (SELECT COUNT(*)::int FROM reviews WHERE created_at >= now() - ($1 || ' days')::interval) AS reviews_period`, [days]),
      query(`SELECT to_char(d, 'YYYY-MM-DD') AS date, COALESCE(c, 0)::int AS count
        FROM generate_series(current_date - ($1::int - 1), current_date, '1 day') d
        LEFT JOIN (SELECT created_at::date dd, COUNT(*) c FROM views GROUP BY dd) v ON v.dd = d
        ORDER BY d`, [days]),
      query(`SELECT to_char(d, 'YYYY-MM-DD') AS date, COALESCE(c, 0)::int AS count
        FROM generate_series(current_date - ($1::int - 1), current_date, '1 day') d
        LEFT JOIN (SELECT created_at::date dd, COUNT(*) c FROM users GROUP BY dd) u ON u.dd = d
        ORDER BY d`, [days]),
      query(`SELECT m.id, m.title, m.poster_url, COUNT(v.id)::int AS views
        FROM movies m JOIN views v ON v.movie_id = m.id
        WHERE v.created_at >= now() - ($1 || ' days')::interval
        GROUP BY m.id ORDER BY views DESC LIMIT 10`, [days]),
      query(`SELECT m.id, m.title, ROUND(AVG(r.score)::numeric, 1)::float AS rating, COUNT(*)::int AS votes
        FROM movies m JOIN ratings r ON r.movie_id = m.id
        GROUP BY m.id ORDER BY rating DESC, votes DESC LIMIT 10`),
      query(`SELECT g.name, COUNT(DISTINCT mg.movie_id)::int AS movies, COUNT(v.id)::int AS views
        FROM genres g
        LEFT JOIN movie_genres mg ON mg.genre_id = g.id
        LEFT JOIN views v ON v.movie_id = mg.movie_id
        GROUP BY g.id ORDER BY views DESC, movies DESC`),
    ]);
    res.json({
      period_days: days,
      totals: totals.rows[0],
      views_by_day: viewsByDay.rows,
      users_by_day: usersByDay.rows,
      top_movies: topMovies.rows,
      top_rated: topRated.rows,
      genres: byGenre.rows,
    });
  } catch (e) { next(e); }
});

module.exports = router;
