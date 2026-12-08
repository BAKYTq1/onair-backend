# OnAir — backend

Node.js (Express 5) + PostgreSQL. REST API кино-сервиса для учебных проектов.

**Документация Swagger: `/api-docs`** (JSON-спецификация: `/api-docs.json`).

## Запуск локально
```bash
npm install
cp .env.example .env    # укажите DATABASE_URL, ADMIN_EMAIL, ADMIN_PASSWORD, JWT_SECRET
npm run dev
```
Таблицы и жанры создаются автоматически при старте, админ — из `ADMIN_EMAIL` / `ADMIN_PASSWORD`.
Swagger: http://localhost:3000/api-docs

Настройки читаются из `.env` или `onair.env`.

## Админ-доступ для учеников
При регистрации передайте `admin_code` (значение `ADMIN_CODE` из настроек) — пользователь получит роль `admin`
и сможет добавлять фильмы, жанры и смотреть статистику через `/api/admin/*`.

## Деплой на Render
1. Залейте папку в GitHub-репозиторий.
2. Render → New → Blueprint → выберите репозиторий (используется `render.yaml`: web-сервис + Postgres).
3. Задайте `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_CODE` (`CORS_ORIGIN` можно оставить пустым — тогда API доступен с любого сайта).

## База данных
users, genres, movies, movie_genres, actors, movie_actors, views (каждый просмотр), ratings (1–10), reviews, review_likes, favorites, app_meta — см. `src/db/schema.sql`.
Схема обновляется сама при запуске.

## Демо-данные
При первом запуске база наполняется 30+ фильмами с актёрами, просмотрами и оценками (`src/db/seed-data.js`).
Трейлеры — ссылки на YouTube (`src/db/seed-media.js`), `video_url` — открытые демо-ролики Blender (CC), не сами фильмы.
Добавляются и демо-отзывы. Повторно ничего не добавляется. Отключить: `SEED_DEMO=false`.

## Права админов
- Главный админ — пользователь из `ADMIN_EMAIL` (преподаватель): может всё.
- Админы-ученики (регистрация с `admin_code`) меняют и удаляют только свои фильмы и актёров,
  не могут удалять жанры и менять роли.

## API
Публичные:
- `POST /api/auth/register` `{email,password,name, admin_code?}` · `POST /api/auth/login` · `GET /api/auth/me`
- `GET /api/movies?search=&genre=drama,comedy&actor=&year=&year_from=&year_to=&rating_min=&rating_max=&country=&age_rating=&duration_max=&featured=true&sort=new|popular|rating|year|title&page=&limit=`
- `GET /api/movies/:id/similar` · `GET /api/actors?search=` · `GET /api/actors/:id|slug`
- `GET /api/movies/:id|slug` · `GET /api/genres`
- `POST /api/movies/:id/view` (при старте плеера) · `POST /api/movies/:id/rate {score}` · `POST|DELETE /api/movies/:id/favorite`
- `GET /api/me/favorites` · `GET /api/me/history`
- Отзывы: `GET|POST /api/movies/:id/reviews`, `PUT|DELETE /api/reviews/:id`, `POST|DELETE /api/reviews/:id/like`,
  `GET /api/reviews/latest`, `GET /api/me/reviews`

Админ (Bearer-токен админа):
- `GET|POST /api/admin/movies`, `GET|PUT|DELETE /api/admin/movies/:id` (поля `genre_ids: [..]`, `cast: [{actor_id, character}]`)
- `POST /api/admin/actors`, `PUT|DELETE /api/admin/actors/:id`
- `POST /api/admin/genres`, `DELETE /api/admin/genres/:id`
- `GET /api/admin/users`, `PATCH /api/admin/users/:id/role {role}`
- `GET /api/admin/stats?days=30` — итоги, просмотры и регистрации по дням, топ фильмов, топ по рейтингу, жанры
