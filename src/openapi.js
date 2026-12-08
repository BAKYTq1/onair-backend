// OpenAPI 3 спецификация OnAir API — отображается в Swagger UI на /api-docs

const ref = (name) => ({ $ref: `#/components/schemas/${name}` });
const json = (schema, example) => ({ content: { 'application/json': { schema, ...(example ? { example } : {}) } } });
const err = (description, example) => ({ description, ...json(ref('Error'), { error: example }) });
const idParam = { name: 'id', in: 'path', required: true, schema: { type: 'integer', example: 1 }, description: 'ID фильма' };
const bearer = [{ bearerAuth: [] }];

const movieExample = {
  id: 1, title: 'Интерстеллар', slug: 'interstellar',
  description: 'Команда исследователей отправляется через червоточину в поисках нового дома для человечества.',
  year: 2014, duration_min: 169, country: 'США', director: 'Кристофер Нолан', age_rating: '12+',
  poster_url: 'https://example.com/posters/interstellar.jpg',
  backdrop_url: 'https://example.com/backdrops/interstellar.jpg',
  trailer_url: 'https://www.youtube.com/watch?v=zSWdZVtXT7E',
  trailer_embed_url: 'https://www.youtube.com/embed/zSWdZVtXT7E',
  video_url: 'https://commondatastorage.googleapis.com/gtv-videos-bucket/sample/BigBuckBunny.mp4',
  is_published: true, is_featured: true,
  created_at: '2026-12-07T06:00:00.000Z', updated_at: '2026-12-07T06:00:00.000Z',
  genres: [{ id: 3, name: 'Драма', slug: 'drama' }, { id: 4, name: 'Фантастика', slug: 'sci-fi' }],
  views_count: 128, rating: 8.7, ratings_count: 42, reviews_count: 5, created_by: null,
};

module.exports = {
  openapi: '3.0.3',
  info: {
    title: 'OnAir API',
    version: '1.0.0',
    description: [
      'REST API кино-сервиса **OnAir**.',
      '',
      '### Как начать',
      '1. Зарегистрируйтесь: `POST /api/auth/register` (или войдите: `POST /api/auth/login`).',
      '2. Скопируйте `token` из ответа.',
      '3. Нажмите кнопку **Authorize** справа вверху и вставьте токен (без слова Bearer).',
      '4. Теперь доступны методы с замком 🔒: оценки, избранное, история.',
      '',
      'В своём фронтенде передавайте токен в заголовке: `Authorization: Bearer <token>`.',
      '',
      'Все ответы в JSON. Ошибки приходят в виде `{ "error": "текст" }`.',
      '',
      '### Админ-доступ',
      'Чтобы пользоваться методами **Admin** (добавление фильмов, жанров, статистика), зарегистрируйтесь',
      'с полем `admin_code` — код выдаёт преподаватель. Такой пользователь получит роль `admin`.',
      '',
      'Админ может изменять и удалять **только те фильмы и актёров, которых добавил сам** (поле `created_by`).',
      'Демо-фильмы и общие жанры защищены — их меняет только преподаватель.',
      '',
      '### Демо-данные',
      'В базе уже есть 30+ фильмов с актёрами, жанрами, просмотрами и оценками.',
      'Постеры — картинки-заглушки с picsum.photos.',
      '',
      '### Трейлеры и видео',
      '`trailer_url` — ссылка на YouTube, `trailer_embed_url` — готовая ссылка для `<iframe src=...>`.',
      '`video_url` — mp4 для тега `<video>`. В демо-фильмах это открытые мультфильмы Blender (CC), а не сами фильмы.',
      '',
      '### Отзывы',
      'Один отзыв на фильм от пользователя: `POST /api/movies/{id}/reviews`. Можно сразу передать `score` — он сохранится как оценка.',
      'Изменить — `PUT /api/reviews/{id}`, лайкнуть — `POST /api/reviews/{id}/like`.',
    ].join('\n'),
  },
  servers: [{ url: '/', description: 'Этот сервер' }],
  tags: [
    { name: 'Auth', description: 'Регистрация и вход' },
    { name: 'Movies', description: 'Каталог фильмов' },
    { name: 'Genres', description: 'Жанры' },
    { name: 'Actors', description: 'Актёры' },
    { name: 'Reviews', description: 'Отзывы и лайки' },
    { name: 'User', description: 'Действия пользователя (нужен токен)' },
    { name: 'Admin', description: 'Только для администратора' },
  ],
  components: {
    securitySchemes: { bearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'JWT' } },
    schemas: {
      Error: { type: 'object', properties: { error: { type: 'string' } } },
      Ok: { type: 'object', properties: { ok: { type: 'boolean', example: true } } },
      User: {
        type: 'object',
        properties: {
          id: { type: 'integer', example: 2 },
          email: { type: 'string', example: 'student@mail.kg' },
          name: { type: 'string', example: 'Айбек' },
          role: { type: 'string', enum: ['user', 'admin'], example: 'user' },
          created_at: { type: 'string', format: 'date-time' },
        },
      },
      AuthResponse: {
        type: 'object',
        properties: {
          token: { type: 'string', example: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...' },
          user: ref('User'),
        },
      },
      Genre: {
        type: 'object',
        properties: {
          id: { type: 'integer', example: 4 },
          name: { type: 'string', example: 'Фантастика' },
          slug: { type: 'string', example: 'sci-fi' },
        },
      },
      GenreWithCount: {
        allOf: [ref('Genre'), { type: 'object', properties: { movies_count: { type: 'integer', example: 12 } } }],
      },
      Actor: {
        type: 'object',
        properties: {
          id: { type: 'integer', example: 7 },
          name: { type: 'string', example: 'Киану Ривз' },
          slug: { type: 'string', example: 'kianu-rivz' },
          photo_url: { type: 'string', nullable: true },
          bio: { type: 'string', nullable: true },
          birth_year: { type: 'integer', nullable: true, example: 1964 },
          country: { type: 'string', nullable: true },
          created_by: { type: 'integer', nullable: true },
        },
      },
      CastMember: {
        type: 'object',
        properties: {
          id: { type: 'integer', example: 7 }, name: { type: 'string', example: 'Киану Ривз' },
          slug: { type: 'string', example: 'kianu-rivz' }, photo_url: { type: 'string', nullable: true },
          character: { type: 'string', nullable: true, example: 'Нео' },
        },
      },
      ActorDetails: {
        allOf: [ref('Actor'), { type: 'object', properties: { movies: { type: 'array', items: { allOf: [ref('Movie'), { type: 'object', properties: { character: { type: 'string' } } }] } } } }],
      },
      ActorInput: {
        type: 'object', required: ['name'],
        properties: {
          name: { type: 'string', example: 'Киану Ривз' }, photo_url: { type: 'string' }, bio: { type: 'string' },
          birth_year: { type: 'integer', example: 1964 }, country: { type: 'string', example: 'Канада' },
        },
      },
      Review: {
        type: 'object',
        properties: {
          id: { type: 'integer', example: 15 },
          movie_id: { type: 'integer', example: 1 },
          text: { type: 'string', example: 'Отличная режиссура и актёрская игра. Рекомендую!' },
          score: { type: 'integer', nullable: true, example: 9, description: 'Оценка автора этому фильму (если ставил)' },
          user: { type: 'object', properties: { id: { type: 'integer' }, name: { type: 'string', example: 'Айбек' } } },
          likes_count: { type: 'integer', example: 3 },
          liked_by_me: { type: 'boolean', description: 'С токеном — лайкнул ли я' },
          is_mine: { type: 'boolean', description: 'С токеном — мой ли это отзыв' },
          created_at: { type: 'string', format: 'date-time' },
          updated_at: { type: 'string', format: 'date-time' },
        },
      },
      ReviewWithMovie: {
        allOf: [ref('Review'), { type: 'object', properties: { movie: { type: 'object', properties: {
          id: { type: 'integer' }, title: { type: 'string' }, slug: { type: 'string' }, poster_url: { type: 'string' },
        } } } }],
      },
      ReviewInput: {
        type: 'object', required: ['text'],
        properties: {
          text: { type: 'string', minLength: 3, maxLength: 2000, example: 'Пересматривал несколько раз, очень сильное кино.' },
          score: { type: 'integer', minimum: 1, maximum: 10, example: 9, description: 'Необязательно — сохранится как оценка фильма' },
        },
      },
      Movie: {
        type: 'object',
        properties: {
          id: { type: 'integer' },
          title: { type: 'string' },
          slug: { type: 'string', description: 'Человекочитаемый идентификатор для URL' },
          description: { type: 'string', nullable: true },
          year: { type: 'integer', nullable: true },
          duration_min: { type: 'integer', nullable: true, description: 'Длительность в минутах' },
          country: { type: 'string', nullable: true },
          director: { type: 'string', nullable: true },
          age_rating: { type: 'string', nullable: true, example: '16+' },
          poster_url: { type: 'string', nullable: true },
          backdrop_url: { type: 'string', nullable: true, description: 'Широкая картинка для фона / баннера' },
          trailer_url: { type: 'string', nullable: true, description: 'Ссылка на трейлер (YouTube)' },
          trailer_embed_url: { type: 'string', nullable: true, description: 'Готовый адрес для <iframe>, вычисляется из trailer_url' },
          video_url: { type: 'string', nullable: true, description: 'mp4 для тега <video>' },
          is_published: { type: 'boolean' },
          is_featured: { type: 'boolean', description: 'Показывать на главной (слайдер)' },
          created_at: { type: 'string', format: 'date-time' },
          updated_at: { type: 'string', format: 'date-time' },
          genres: { type: 'array', items: ref('Genre') },
          views_count: { type: 'integer', description: 'Сколько раз смотрели' },
          rating: { type: 'number', nullable: true, description: 'Средняя оценка 1–10' },
          ratings_count: { type: 'integer' },
          reviews_count: { type: 'integer' },
          created_by: { type: 'integer', nullable: true, description: 'ID админа, добавившего фильм (null — демо-данные)' },
        },
        example: movieExample,
      },
      MovieDetails: {
        allOf: [ref('Movie'), {
          type: 'object',
          properties: {
            cast: { type: 'array', items: ref('CastMember'), description: 'Актёры в порядке титров' },
            my_rating: { type: 'integer', nullable: true, description: 'Только с токеном: моя оценка' },
            is_favorite: { type: 'boolean', description: 'Только с токеном: в моём избранном' },
          },
        }],
      },
      MovieList: {
        type: 'object',
        properties: {
          items: { type: 'array', items: ref('Movie') },
          page: { type: 'integer', example: 1 },
          limit: { type: 'integer', example: 20 },
          total: { type: 'integer', example: 57 },
          pages: { type: 'integer', example: 3 },
        },
      },
      MovieInput: {
        type: 'object',
        required: ['title'],
        properties: {
          title: { type: 'string', example: 'Интерстеллар' },
          slug: { type: 'string', description: 'Необязательно, создаётся из названия' },
          description: { type: 'string' }, year: { type: 'integer', example: 2014 },
          duration_min: { type: 'integer', example: 169 }, country: { type: 'string' }, director: { type: 'string' },
          age_rating: { type: 'string', example: '12+' }, poster_url: { type: 'string' }, backdrop_url: { type: 'string' },
          trailer_url: { type: 'string' }, video_url: { type: 'string' },
          is_published: { type: 'boolean', default: true }, is_featured: { type: 'boolean', default: false },
          genre_ids: { type: 'array', items: { type: 'integer' }, example: [3, 4], description: 'Заменяет все жанры фильма' },
          cast: {
            type: 'array', description: 'Заменяет состав. Порядок = порядок в титрах. Сначала создайте актёров через POST /api/admin/actors',
            items: { type: 'object', properties: { actor_id: { type: 'integer' }, character: { type: 'string' } } },
            example: [{ actor_id: 1, character: 'Купер' }],
          },
        },
      },
      Stats: {
        type: 'object',
        properties: {
          period_days: { type: 'integer' },
          totals: { type: 'object', additionalProperties: true },
          views_by_day: { type: 'array', items: { type: 'object', properties: { date: { type: 'string' }, count: { type: 'integer' } } } },
          users_by_day: { type: 'array', items: { type: 'object', properties: { date: { type: 'string' }, count: { type: 'integer' } } } },
          top_movies: { type: 'array', items: { type: 'object' } },
          top_rated: { type: 'array', items: { type: 'object' } },
          genres: { type: 'array', items: { type: 'object' } },
        },
      },
    },
  },
  paths: {
    '/api/auth/register': {
      post: {
        tags: ['Auth'], summary: 'Регистрация',
        requestBody: { required: true, ...json({
          type: 'object', required: ['email', 'password', 'name'],
          properties: {
            email: { type: 'string' }, password: { type: 'string', minLength: 6 }, name: { type: 'string' },
            admin_code: { type: 'string', description: 'Необязательно. Код от преподавателя — даёт роль admin' },
          },
        }, { email: 'student@mail.kg', password: '123456', name: 'Айбек' }) },
        responses: {
          201: { description: 'Пользователь создан', ...json(ref('AuthResponse')) },
          400: err('Не хватает полей', 'email, password и name обязательны'),
          403: err('Неверный код администратора', 'Неверный код администратора'),
          409: err('Email занят', 'Email уже зарегистрирован'),
        },
      },
    },
    '/api/auth/login': {
      post: {
        tags: ['Auth'], summary: 'Вход',
        requestBody: { required: true, ...json({
          type: 'object', required: ['email', 'password'],
          properties: { email: { type: 'string' }, password: { type: 'string' } },
        }, { email: 'student@mail.kg', password: '123456' }) },
        responses: {
          200: { description: 'Успешный вход', ...json(ref('AuthResponse')) },
          401: err('Неверные данные', 'Неверный email или пароль'),
        },
      },
    },
    '/api/auth/me': {
      get: {
        tags: ['Auth'], summary: 'Текущий пользователь', security: bearer,
        responses: { 200: { description: 'OK', ...json(ref('User')) }, 401: err('Нет токена', 'Требуется авторизация') },
      },
    },
    '/api/movies': {
      get: {
        tags: ['Movies'], summary: 'Список фильмов (поиск, фильтры, сортировка, страницы)',
        parameters: [
          { name: 'search', in: 'query', schema: { type: 'string' }, description: 'Поиск по названию, описанию и режиссёру' },
          { name: 'genre', in: 'query', schema: { type: 'string' }, description: 'slug жанра (`sci-fi`) или несколько через запятую (`drama,comedy`)' },
          { name: 'actor', in: 'query', schema: { type: 'string' }, description: 'id или slug актёра' },
          { name: 'year', in: 'query', schema: { type: 'integer' } },
          { name: 'year_from', in: 'query', schema: { type: 'integer' }, example: 2000 },
          { name: 'year_to', in: 'query', schema: { type: 'integer' } },
          { name: 'rating_min', in: 'query', schema: { type: 'number' }, description: 'Минимальная средняя оценка, например 8' },
          { name: 'rating_max', in: 'query', schema: { type: 'number' } },
          { name: 'country', in: 'query', schema: { type: 'string' }, description: 'Часть названия страны: `США`, `Франция`' },
          { name: 'age_rating', in: 'query', schema: { type: 'string', enum: ['0+', '6+', '12+', '16+', '18+'] } },
          { name: 'duration_max', in: 'query', schema: { type: 'integer' }, description: 'Не длиннее N минут' },
          { name: 'featured', in: 'query', schema: { type: 'boolean' }, description: '`true` — только для главного слайдера' },
          { name: 'sort', in: 'query', schema: { type: 'string', enum: ['new', 'popular', 'rating', 'year', 'title'], default: 'new' } },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 20, maximum: 100 } },
        ],
        responses: { 200: { description: 'OK', ...json(ref('MovieList')) } },
      },
    },
    '/api/movies/{idOrSlug}': {
      get: {
        tags: ['Movies'], summary: 'Один фильм по id или slug',
        description: 'Если передать токен, в ответе появятся `my_rating` и `is_favorite`.',
        security: [{}, { bearerAuth: [] }],
        parameters: [{ name: 'idOrSlug', in: 'path', required: true, schema: { type: 'string' }, example: 'interstellar' }],
        responses: { 200: { description: 'OK', ...json(ref('MovieDetails')) }, 404: err('Нет такого фильма', 'Фильм не найден') },
      },
    },
    '/api/movies/{id}/similar': {
      get: {
        tags: ['Movies'], summary: 'Похожие фильмы (по общим жанрам)',
        parameters: [idParam, { name: 'limit', in: 'query', schema: { type: 'integer', default: 10, maximum: 30 } }],
        responses: { 200: { description: 'OK', ...json({ type: 'array', items: ref('Movie') }) } },
      },
    },
    '/api/actors': {
      get: {
        tags: ['Actors'], summary: 'Список актёров',
        parameters: [
          { name: 'search', in: 'query', schema: { type: 'string' } },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 20, maximum: 100 } },
        ],
        responses: { 200: { description: 'OK', ...json({ type: 'object', properties: {
          items: { type: 'array', items: { allOf: [ref('Actor'), { type: 'object', properties: { movies_count: { type: 'integer' } } }] } },
          page: { type: 'integer' }, limit: { type: 'integer' }, total: { type: 'integer' }, pages: { type: 'integer' },
        } }) } },
      },
    },
    '/api/actors/{idOrSlug}': {
      get: {
        tags: ['Actors'], summary: 'Актёр и его фильмы',
        parameters: [{ name: 'idOrSlug', in: 'path', required: true, schema: { type: 'string' }, example: 'tom-henks' }],
        responses: { 200: { description: 'OK', ...json(ref('ActorDetails')) }, 404: err('Нет такого актёра', 'Актёр не найден') },
      },
    },
    '/api/movies/{id}/reviews': {
      get: {
        tags: ['Reviews'], summary: 'Отзывы о фильме',
        description: 'С токеном в каждом отзыве будут `liked_by_me` и `is_mine`.',
        security: [{}, { bearerAuth: [] }],
        parameters: [idParam,
          { name: 'sort', in: 'query', schema: { type: 'string', enum: ['new', 'popular'], default: 'new' }, description: '`popular` — по лайкам' },
          { name: 'page', in: 'query', schema: { type: 'integer', default: 1 } },
          { name: 'limit', in: 'query', schema: { type: 'integer', default: 20, maximum: 100 } }],
        responses: { 200: { description: 'OK', ...json({ type: 'object', properties: {
          items: { type: 'array', items: ref('Review') }, page: { type: 'integer' }, limit: { type: 'integer' }, total: { type: 'integer' }, pages: { type: 'integer' },
        } }) }, 404: err('Нет такого фильма', 'Фильм не найден') },
      },
      post: {
        tags: ['Reviews'], summary: 'Оставить отзыв (один на фильм)', security: bearer,
        parameters: [idParam],
        requestBody: { required: true, ...json(ref('ReviewInput')) },
        responses: {
          201: { description: 'Отзыв создан', ...json(ref('Review')) },
          400: err('Ошибка в тексте или оценке', 'Текст отзыва минимум 3 символа'),
          401: err('Нет токена', 'Требуется авторизация'),
          409: { description: 'Отзыв уже есть — используйте PUT', ...json({ type: 'object', properties: { error: { type: 'string' }, review_id: { type: 'integer' } } }) },
        },
      },
    },
    '/api/reviews/{id}': {
      put: {
        tags: ['Reviews'], summary: 'Изменить свой отзыв (текст и/или оценку)', security: bearer,
        parameters: [{ ...idParam, description: 'ID отзыва' }],
        requestBody: { required: true, ...json({ type: 'object', properties: { text: { type: 'string' }, score: { type: 'integer', minimum: 1, maximum: 10 } } }, { text: 'Пересмотрел — стало ещё лучше', score: 10 }) },
        responses: { 200: { description: 'OK', ...json(ref('Review')) }, 403: err('Чужой отзыв', 'Можно изменять только свой отзыв'), 404: err('Нет отзыва', 'Отзыв не найден') },
      },
      delete: {
        tags: ['Reviews'], summary: 'Удалить отзыв (свой; админ — любой)', security: bearer,
        parameters: [{ ...idParam, description: 'ID отзыва' }],
        responses: { 200: { description: 'Удалён', ...json(ref('Ok')) }, 403: err('Чужой отзыв', 'Можно удалить только свой отзыв') },
      },
    },
    '/api/reviews/{id}/like': {
      post: {
        tags: ['Reviews'], summary: 'Лайкнуть отзыв', security: bearer, parameters: [{ ...idParam, description: 'ID отзыва' }],
        responses: { 201: { description: 'Лайк поставлен', ...json({ type: 'object', properties: { ok: { type: 'boolean' }, liked: { type: 'boolean' }, likes_count: { type: 'integer' } } }) }, 404: err('Нет отзыва', 'Отзыв не найден') },
      },
      delete: {
        tags: ['Reviews'], summary: 'Убрать лайк', security: bearer, parameters: [{ ...idParam, description: 'ID отзыва' }],
        responses: { 200: { description: 'Лайк убран', ...json({ type: 'object', properties: { ok: { type: 'boolean' }, liked: { type: 'boolean' }, likes_count: { type: 'integer' } } }) } },
      },
    },
    '/api/reviews/latest': {
      get: {
        tags: ['Reviews'], summary: 'Свежие отзывы по всему сайту (для главной)',
        parameters: [{ name: 'limit', in: 'query', schema: { type: 'integer', default: 10, maximum: 50 } }],
        responses: { 200: { description: 'OK', ...json({ type: 'array', items: ref('ReviewWithMovie') }) } },
      },
    },
    '/api/me/reviews': {
      get: {
        tags: ['Reviews'], summary: 'Мои отзывы', security: bearer,
        responses: { 200: { description: 'OK', ...json({ type: 'array', items: ref('ReviewWithMovie') }) } },
      },
    },
    '/api/movies/{id}/view': {
      post: {
        tags: ['Movies'], summary: 'Засчитать просмотр',
        description: 'Вызывайте, когда пользователь нажал «Смотреть». Токен необязателен — с ним просмотр попадёт в историю.',
        security: [{}, { bearerAuth: [] }],
        parameters: [idParam],
        responses: { 201: { description: 'Засчитано', ...json(ref('Ok')) }, 404: err('Нет такого фильма', 'Фильм не найден') },
      },
    },
    '/api/genres': {
      get: {
        tags: ['Genres'], summary: 'Все жанры с количеством фильмов',
        responses: { 200: { description: 'OK', ...json({ type: 'array', items: ref('GenreWithCount') }) } },
      },
    },
    '/api/movies/{id}/rate': {
      post: {
        tags: ['User'], summary: 'Поставить оценку (1–10)', security: bearer,
        parameters: [idParam],
        requestBody: { required: true, ...json({ type: 'object', required: ['score'], properties: { score: { type: 'integer', minimum: 1, maximum: 10 } } }, { score: 9 }) },
        responses: {
          200: { description: 'Оценка сохранена (повторный вызов меняет её)', ...json({ type: 'object', properties: { ok: { type: 'boolean' }, score: { type: 'integer' } } }) },
          400: err('Неверная оценка', 'score от 1 до 10'), 401: err('Нет токена', 'Требуется авторизация'),
        },
      },
    },
    '/api/movies/{id}/favorite': {
      post: {
        tags: ['User'], summary: 'Добавить в избранное', security: bearer, parameters: [idParam],
        responses: { 201: { description: 'Добавлено', ...json(ref('Ok')) }, 401: err('Нет токена', 'Требуется авторизация') },
      },
      delete: {
        tags: ['User'], summary: 'Убрать из избранного', security: bearer, parameters: [idParam],
        responses: { 200: { description: 'Удалено', ...json(ref('Ok')) }, 401: err('Нет токена', 'Требуется авторизация') },
      },
    },
    '/api/me/favorites': {
      get: {
        tags: ['User'], summary: 'Моё избранное', security: bearer,
        responses: { 200: { description: 'OK', ...json({ type: 'array', items: ref('Movie') }) } },
      },
    },
    '/api/me/history': {
      get: {
        tags: ['User'], summary: 'История просмотров (последние 50)', security: bearer,
        responses: { 200: { description: 'OK', ...json({ type: 'array', items: { allOf: [ref('Movie'), { type: 'object', properties: { watched_at: { type: 'string', format: 'date-time' } } }] } }) } },
      },
    },
    '/api/admin/movies': {
      get: {
        tags: ['Admin'], summary: 'Все фильмы, включая черновики (у каждого есть can_edit)', security: bearer,
        parameters: [{ name: 'search', in: 'query', schema: { type: 'string' } }, { name: 'mine', in: 'query', schema: { type: 'boolean' }, description: '`true` — только добавленные мной' }, { name: 'page', in: 'query', schema: { type: 'integer' } }, { name: 'limit', in: 'query', schema: { type: 'integer' } }],
        responses: { 200: { description: 'OK', ...json(ref('MovieList')) }, 403: err('Не админ', 'Только для администратора') },
      },
      post: {
        tags: ['Admin'], summary: 'Добавить фильм', security: bearer,
        requestBody: { required: true, ...json(ref('MovieInput')) },
        responses: { 201: { description: 'Создан', ...json(ref('MovieDetails')) }, 400: err('Ошибка данных', 'Название обязательно'), 403: err('Не админ', 'Только для администратора') },
      },
    },
    '/api/admin/movies/{id}': {
      get: { tags: ['Admin'], summary: 'Фильм для редактирования', security: bearer, parameters: [idParam], responses: { 200: { description: 'OK', ...json(ref('Movie')) } } },
      put: {
        tags: ['Admin'], summary: 'Изменить фильм (можно передать только изменённые поля)', security: bearer, parameters: [idParam],
        requestBody: { required: true, ...json(ref('MovieInput')) },
        responses: { 200: { description: 'Обновлён', ...json(ref('MovieDetails')) }, 403: err('Чужой фильм', 'Можно изменять и удалять только то, что вы добавили сами'), 404: err('Нет такого фильма', 'Фильм не найден') },
      },
      delete: { tags: ['Admin'], summary: 'Удалить фильм (только свой)', security: bearer, parameters: [idParam], responses: { 200: { description: 'Удалён', ...json(ref('Ok')) }, 403: err('Чужой фильм', 'Можно изменять и удалять только то, что вы добавили сами') } },
    },
    '/api/admin/actors': {
      post: {
        tags: ['Admin'], summary: 'Добавить актёра', security: bearer,
        requestBody: { required: true, ...json(ref('ActorInput')) },
        responses: { 201: { description: 'Создан', ...json(ref('Actor')) }, 400: err('Нет имени', 'Имя актёра обязательно') },
      },
    },
    '/api/admin/actors/{id}': {
      put: {
        tags: ['Admin'], summary: 'Изменить актёра (только своего)', security: bearer,
        parameters: [{ ...idParam, description: 'ID актёра' }],
        requestBody: { required: true, ...json(ref('ActorInput')) },
        responses: { 200: { description: 'OK', ...json(ref('Actor')) }, 403: err('Чужой фильм', 'Можно изменять и удалять только то, что вы добавили сами') },
      },
      delete: {
        tags: ['Admin'], summary: 'Удалить актёра (только своего)', security: bearer,
        parameters: [{ ...idParam, description: 'ID актёра' }],
        responses: { 200: { description: 'Удалён', ...json(ref('Ok')) }, 403: err('Чужой фильм', 'Можно изменять и удалять только то, что вы добавили сами') },
      },
    },
    '/api/admin/genres': {
      post: {
        tags: ['Admin'], summary: 'Добавить жанр', security: bearer,
        requestBody: { required: true, ...json({ type: 'object', required: ['name'], properties: { name: { type: 'string' }, slug: { type: 'string' } } }, { name: 'Вестерн' }) },
        responses: { 201: { description: 'Создан', ...json(ref('Genre')) }, 409: err('Уже есть', 'Такой жанр уже есть') },
      },
    },
    '/api/admin/genres/{id}': {
      delete: { tags: ['Admin'], summary: 'Удалить жанр (только главный админ)', security: bearer, parameters: [{ ...idParam, description: 'ID жанра' }], responses: { 200: { description: 'Удалён', ...json(ref('Ok')) } } },
    },
    '/api/admin/users': {
      get: { tags: ['Admin'], summary: 'Список пользователей', security: bearer, responses: { 200: { description: 'OK', ...json({ type: 'array', items: ref('User') }) } } },
    },
    '/api/admin/users/{id}/role': {
      patch: {
        tags: ['Admin'], summary: 'Сменить роль пользователя (только главный админ)', security: bearer,
        parameters: [{ ...idParam, description: 'ID пользователя' }],
        requestBody: { required: true, ...json({ type: 'object', properties: { role: { type: 'string', enum: ['user', 'admin'] } } }, { role: 'admin' }) },
        responses: { 200: { description: 'OK', ...json(ref('User')) } },
      },
    },
    '/api/admin/stats': {
      get: {
        tags: ['Admin'], summary: 'Статистика', security: bearer,
        parameters: [{ name: 'days', in: 'query', schema: { type: 'integer', default: 30, maximum: 365 } }],
        responses: { 200: { description: 'OK', ...json(ref('Stats')) } },
      },
    },
  },
};
