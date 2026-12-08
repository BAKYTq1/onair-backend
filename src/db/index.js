const fs = require('fs');
const path = require('path');
const { Pool } = require('pg');
const bcrypt = require('bcryptjs');

// DATABASE_URL may hold several URLs separated by spaces/commas — the first one that connects is used.
const urls = String(process.env.DATABASE_URL || '').split(/[\s,]+/).filter(Boolean);
const useSsl = process.env.DATABASE_SSL === 'true';
const schema = process.env.DB_SCHEMA || null;

let pool = null;

function makePool(connectionString) {
  const p = new Pool({
    connectionString,
    ssl: useSsl ? { rejectUnauthorized: false } : false,
    max: 5,
    ...(schema ? { options: `-c search_path=${schema.replace(/[^a-zA-Z0-9_]/g, '')}` } : {}),
  });
  p.on('error', (e) => console.error('pg pool error', e.message));
  return p;
}

async function connect() {
  let lastErr;
  for (const url of urls.length ? urls : [undefined]) {
    const p = makePool(url);
    try {
      await p.query('SELECT 1');
      pool = p;
      console.log('DB connected:', url ? new URL(url).host : 'default');
      return;
    } catch (e) {
      lastErr = e;
      console.warn('DB connect failed:', url ? new URL(url).host : 'default', '-', e.message);
      await p.end().catch(() => {});
    }
  }
  throw lastErr;
}

const query = (text, params) => pool.query(text, params);

const DEFAULT_GENRES = [
  ['Боевик', 'action'], ['Комедия', 'comedy'], ['Драма', 'drama'],
  ['Фантастика', 'sci-fi'], ['Ужасы', 'horror'], ['Триллер', 'thriller'],
  ['Мультфильм', 'animation'], ['Документальный', 'documentary'],
  ['Мелодрама', 'romance'], ['Приключения', 'adventure'],
];

async function migrate() {
  await connect();
  const sql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
  await pool.query(sql);

  for (const [name, slug] of DEFAULT_GENRES) {
    await pool.query(
      'INSERT INTO genres (name, slug) VALUES ($1,$2) ON CONFLICT (slug) DO NOTHING',
      [name, slug]
    );
  }

  // first admin from env
  const { ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
  if (ADMIN_EMAIL && ADMIN_PASSWORD) {
    const hash = await bcrypt.hash(ADMIN_PASSWORD, 10);
    await pool.query(
      `INSERT INTO users (email, name, password_hash, role)
       VALUES ($1, 'Admin', $2, 'admin')
       ON CONFLICT (email) DO UPDATE SET role = 'admin'`,
      [ADMIN_EMAIL.toLowerCase(), hash]
    );
  }

  const seed = require('./seed');
  await seed.seedDemo(pool);
  await seed.seedDemoV2(pool);
}

module.exports = {
  get pool() { return pool; },
  query,
  migrate,
};
