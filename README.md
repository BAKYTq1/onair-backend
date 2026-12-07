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
users, genres, movies, movie_genres, views (каждый просмотр), ratings (1–10), favorites — см. `src/db/schema.sql`.

## API
Публичные:
- `POST /api/auth/register` `{email,password,name, admin_code?}` · `POST /api/auth/login` · `GET /api/auth/me`
- `GET /api/movies?search=&genre=slug&year=&featured=true&sort=new|popular|rating|year|title&page=&limit=`
- `GET /api/movies/:id|slug` · `GET /api/genres`
- `POST /api/movies/:id/view` (при старте плеера) · `POST /api/movies/:id/rate {score}` · `POST|DELETE /api/movies/:id/favorite`
- `GET /api/me/favorites` · `GET /api/me/history`

Админ (Bearer-токен админа):
- `GET|POST /api/admin/movies`, `GET|PUT|DELETE /api/admin/movies/:id` (поле `genre_ids: [..]`)
- `POST /api/admin/genres`, `DELETE /api/admin/genres/:id`
- `GET /api/admin/users`, `PATCH /api/admin/users/:id/role {role}`
- `GET /api/admin/stats?days=30` — итоги, просмотры и регистрации по дням, топ фильмов, топ по рейтингу, жанры
