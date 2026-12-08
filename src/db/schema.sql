-- OnAir database schema (PostgreSQL)

CREATE TABLE IF NOT EXISTS users (
  id            SERIAL PRIMARY KEY,
  email         TEXT UNIQUE NOT NULL,
  name          TEXT NOT NULL,
  password_hash TEXT NOT NULL,
  role          TEXT NOT NULL DEFAULT 'user' CHECK (role IN ('user','admin')),
  created_at    TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS genres (
  id   SERIAL PRIMARY KEY,
  name TEXT UNIQUE NOT NULL,
  slug TEXT UNIQUE NOT NULL
);

CREATE TABLE IF NOT EXISTS movies (
  id           SERIAL PRIMARY KEY,
  title        TEXT NOT NULL,
  slug         TEXT UNIQUE NOT NULL,
  description  TEXT,
  year         INT,
  duration_min INT,
  country      TEXT,
  director     TEXT,
  age_rating   TEXT,
  poster_url   TEXT,
  backdrop_url TEXT,
  trailer_url  TEXT,
  video_url    TEXT,
  is_published BOOLEAN NOT NULL DEFAULT true,
  is_featured  BOOLEAN NOT NULL DEFAULT false,
  created_at   TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at   TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS movie_genres (
  movie_id INT REFERENCES movies(id) ON DELETE CASCADE,
  genre_id INT REFERENCES genres(id) ON DELETE CASCADE,
  PRIMARY KEY (movie_id, genre_id)
);

-- every play of a movie (anonymous views allowed)
CREATE TABLE IF NOT EXISTS views (
  id         BIGSERIAL PRIMARY KEY,
  movie_id   INT NOT NULL REFERENCES movies(id) ON DELETE CASCADE,
  user_id    INT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS views_movie_idx ON views(movie_id);
CREATE INDEX IF NOT EXISTS views_created_idx ON views(created_at);

CREATE TABLE IF NOT EXISTS ratings (
  user_id    INT REFERENCES users(id) ON DELETE CASCADE,
  movie_id   INT REFERENCES movies(id) ON DELETE CASCADE,
  score      INT NOT NULL CHECK (score BETWEEN 1 AND 10),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, movie_id)
);

CREATE TABLE IF NOT EXISTS favorites (
  user_id    INT REFERENCES users(id) ON DELETE CASCADE,
  movie_id   INT REFERENCES movies(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, movie_id)
);

-- v2: owner of a movie (who added it), actors, service table

ALTER TABLE movies ADD COLUMN IF NOT EXISTS created_by INT REFERENCES users(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS movie_genres_genre_idx ON movie_genres(genre_id);

CREATE TABLE IF NOT EXISTS actors (
  id         SERIAL PRIMARY KEY,
  name       TEXT NOT NULL,
  slug       TEXT UNIQUE NOT NULL,
  photo_url  TEXT,
  bio        TEXT,
  birth_year INT,
  country    TEXT,
  created_by INT REFERENCES users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS movie_actors (
  movie_id  INT REFERENCES movies(id) ON DELETE CASCADE,
  actor_id  INT REFERENCES actors(id) ON DELETE CASCADE,
  character TEXT,
  position  INT NOT NULL DEFAULT 0,
  PRIMARY KEY (movie_id, actor_id)
);
CREATE INDEX IF NOT EXISTS movie_actors_actor_idx ON movie_actors(actor_id);

CREATE TABLE IF NOT EXISTS app_meta (
  key   TEXT PRIMARY KEY,
  value TEXT
);

-- v3: text reviews and likes

CREATE TABLE IF NOT EXISTS reviews (
  id         SERIAL PRIMARY KEY,
  movie_id   INT NOT NULL REFERENCES movies(id) ON DELETE CASCADE,
  user_id    INT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  text       TEXT NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  UNIQUE (movie_id, user_id)
);
CREATE INDEX IF NOT EXISTS reviews_movie_idx ON reviews(movie_id);

CREATE TABLE IF NOT EXISTS review_likes (
  review_id  INT REFERENCES reviews(id) ON DELETE CASCADE,
  user_id    INT REFERENCES users(id) ON DELETE CASCADE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (review_id, user_id)
);
