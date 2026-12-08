require('dotenv').config({ path: [require('path').join(__dirname, '..', '.env'), require('path').join(__dirname, '..', 'onair.env')], quiet: true });
const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const db = require('./db');
const { migrate } = db;

const app = express();
app.set('trust proxy', 1);

app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      ...helmet.contentSecurityPolicy.getDefaultDirectives(),
      'img-src': ["'self'", 'data:', 'https:', 'http:'],
      'script-src': ["'self'"],
    },
  },
}));
app.use(cors({ origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : true }));
app.use(express.json({ limit: '1mb' }));
app.use(morgan(process.env.NODE_ENV === 'production' ? 'combined' : 'dev'));

app.get('/health', async (_req, res) => {
  try { await db.pool.query('SELECT 1'); res.json({ status: 'ok' }); }
  catch (_) { res.status(503).json({ status: 'db_unavailable' }); }
});

app.use('/api/auth', require('./routes/auth'));
app.use('/api/movies', require('./routes/movies').router);
app.use('/api/admin', require('./routes/admin'));
app.use('/api', require('./routes/reviews'));
app.use('/api', require('./routes/public'));

// Swagger: документация API для фронтенда
const swaggerUi = require('swagger-ui-express');
const openapi = require('./openapi');
app.get('/api-docs.json', (_req, res) => res.json(openapi));
app.use('/api-docs', swaggerUi.serve, swaggerUi.setup(openapi, {
  customSiteTitle: 'OnAir API',
  swaggerOptions: { persistAuthorization: true, docExpansion: 'list', tryItOutEnabled: true },
}));

app.get('/', (_req, res) => res.redirect('/api-docs'));

app.use('/api', (_req, res) => res.status(404).json({ error: 'Не найдено' }));
app.use((err, _req, res, _next) => {
  if (err.type === 'entity.parse.failed') return res.status(400).json({ error: 'Некорректный JSON в теле запроса' });
  console.error(err);
  res.status(500).json({ error: 'Внутренняя ошибка сервера' });
});

const PORT = process.env.PORT || 3000;
migrate()
  .then(() => app.listen(PORT, () => console.log(`OnAir API on :${PORT}`)))
  .catch((e) => { console.error('Migration failed', e); process.exit(1); });

module.exports = app;
