// Одноразовое наполнение базы демо-данными (фильмы, актёры, просмотры, оценки).
// Выполняется при старте, если в app_meta нет отметки demo_seed_v1.
// Отключить: SEED_DEMO=false
const crypto = require('crypto');
const { slugify } = require('../utils');
const movies = require('./seed-data');

const DEMO_USERS = 8;

async function seedDemo(pool) {
  if (process.env.SEED_DEMO === 'false') return;
  const done = await pool.query("SELECT 1 FROM app_meta WHERE key='demo_seed_v1'");
  if (done.rowCount) return;

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    const genreIds = Object.fromEntries((await client.query('SELECT id, slug FROM genres')).rows.map((g) => [g.slug, g.id]));

    // демо-зрители (войти под ними нельзя — пароль случайный)
    const userIds = [];
    for (let i = 1; i <= DEMO_USERS; i++) {
      const { rows } = await client.query(
        `INSERT INTO users (email, name, password_hash, role, created_at)
         VALUES ($1, $2, $3, 'user', now() - ($4 || ' days')::interval)
         ON CONFLICT (email) DO UPDATE SET email = EXCLUDED.email RETURNING id`,
        [`demo${i}@onair.local`, `Демо-зритель ${i}`, '!' + crypto.randomBytes(16).toString('hex'), String(Math.floor(Math.random() * 30))]
      );
      userIds.push(rows[0].id);
    }

    const actorIds = {};
    let added = 0;
    for (const m of movies) {
      const ins = await client.query(
        `INSERT INTO movies (title, slug, description, year, duration_min, country, director, age_rating,
                             poster_url, backdrop_url, is_published, is_featured)
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,true,$11)
         ON CONFLICT (slug) DO NOTHING RETURNING id`,
        [m.title, m.slug, m.description, m.year, m.duration_min, m.country, m.director, m.age_rating,
         `https://picsum.photos/seed/${m.slug}/400/600`, `https://picsum.photos/seed/${m.slug}-bg/1280/720`, !!m.featured]
      );
      if (!ins.rowCount) continue; // такой фильм уже есть
      const movieId = ins.rows[0].id;
      added++;

      for (const g of m.genres) {
        if (genreIds[g]) await client.query('INSERT INTO movie_genres VALUES ($1,$2) ON CONFLICT DO NOTHING', [movieId, genreIds[g]]);
      }

      let pos = 0;
      for (const [name, character] of m.cast) {
        const slug = slugify(name, 'actor');
        if (!actorIds[slug]) {
          const a = await client.query(
            `INSERT INTO actors (name, slug, photo_url) VALUES ($1,$2,$3)
             ON CONFLICT (slug) DO UPDATE SET name = EXCLUDED.name RETURNING id`,
            [name, slug, `https://picsum.photos/seed/actor-${slug}/300/300`]
          );
          actorIds[slug] = a.rows[0].id;
        }
        await client.query(
          'INSERT INTO movie_actors (movie_id, actor_id, character, position) VALUES ($1,$2,$3,$4) ON CONFLICT DO NOTHING',
          [movieId, actorIds[slug], character, pos++]
        );
      }

      // просмотры за последние 30 дней — чтобы работали сортировка «популярные» и статистика
      const views = 15 + Math.floor(Math.random() * (m.featured ? 400 : 200));
      await client.query(
        `INSERT INTO views (movie_id, user_id, created_at)
         SELECT $1, CASE WHEN random() < 0.3 THEN ($2::int[])[1 + floor(random() * array_length($2::int[], 1))::int] END,
                now() - random() * interval '30 days'
         FROM generate_series(1, $3)`,
        [movieId, userIds, views]
      );

      // оценки 5–10 от части демо-зрителей
      for (const uid of userIds) {
        if (Math.random() < 0.6) {
          const score = Math.min(10, 5 + Math.floor(Math.random() * 4) + Math.floor(Math.random() * 3));
          await client.query('INSERT INTO ratings (user_id, movie_id, score) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING', [uid, movieId, score]);
        }
      }
    }

    await client.query("INSERT INTO app_meta (key, value) VALUES ('demo_seed_v1', now()::text) ON CONFLICT (key) DO NOTHING");
    await client.query('COMMIT');
    console.log(`Demo seed: added ${added} movies`);
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Demo seed failed:', e.message);
  } finally {
    client.release();
  }
}

// v2: трейлеры, демо-видео и текстовые отзывы для демо-фильмов (created_by IS NULL)
async function seedDemoV2(pool) {
  if (process.env.SEED_DEMO === 'false') return;
  const done = await pool.query("SELECT 1 FROM app_meta WHERE key='demo_seed_v2'");
  if (done.rowCount) return;
  const { TRAILERS, DEMO_VIDEOS, REVIEW_TEMPLATES } = require('./seed-media');

  const client = await pool.connect();
  try {
    await client.query('BEGIN');
    let i = 0;
    for (const m of movies) {
      const yt = TRAILERS[m.slug];
      await client.query(
        `UPDATE movies SET trailer_url = COALESCE(trailer_url, $1), video_url = COALESCE(video_url, $2), updated_at = now()
         WHERE slug = $3 AND created_by IS NULL`,
        [yt ? `https://www.youtube.com/watch?v=${yt}` : null, DEMO_VIDEOS[i++ % DEMO_VIDEOS.length], m.slug]);
    }

    // отзывы от демо-зрителей, которые уже поставили оценку
    const rated = (await client.query(
      `SELECT r.user_id, r.movie_id, r.score FROM ratings r
       JOIN users u ON u.id = r.user_id AND u.email LIKE 'demo%@onair.local'
       JOIN movies m ON m.id = r.movie_id AND m.created_by IS NULL`)).rows;
    const used = {}; // movie_id -> тексты, уже использованные для этого фильма
    const pick = (arr, movieId) => {
      const set = (used[movieId] ||= new Set());
      const free = arr.filter((t) => !set.has(t));
      if (!free.length) return null;
      const t = free[Math.floor(Math.random() * free.length)];
      set.add(t);
      return t;
    };
    let reviews = 0;
    for (const r of rated) {
      if (Math.random() > 0.45) continue;
      const tpl = r.score >= 8 ? REVIEW_TEMPLATES.high : r.score >= 6 ? REVIEW_TEMPLATES.mid : REVIEW_TEMPLATES.low;
      const text = pick(tpl, r.movie_id);
      if (!text) continue;
      const ins = await client.query(
        `INSERT INTO reviews (movie_id, user_id, text, created_at, updated_at)
         VALUES ($1, $2, $3, now() - random() * interval '25 days', now())
         ON CONFLICT (movie_id, user_id) DO NOTHING RETURNING id`,
        [r.movie_id, r.user_id, text]);
      if (!ins.rowCount) continue;
      reviews++;
      // лайки от других демо-зрителей
      await client.query(
        `INSERT INTO review_likes (review_id, user_id)
         SELECT $1, u.id FROM users u
         WHERE u.email LIKE 'demo%@onair.local' AND u.id <> $2 AND random() < 0.35
         ON CONFLICT DO NOTHING`, [ins.rows[0].id, r.user_id]);
    }

    await client.query("INSERT INTO app_meta (key, value) VALUES ('demo_seed_v2', now()::text) ON CONFLICT (key) DO NOTHING");
    await client.query('COMMIT');
    console.log(`Demo seed v2: trailers/videos updated, ${reviews} reviews added`);
  } catch (e) {
    await client.query('ROLLBACK').catch(() => {});
    console.error('Demo seed v2 failed:', e.message);
  } finally {
    client.release();
  }
}

module.exports = { seedDemo, seedDemoV2 };
