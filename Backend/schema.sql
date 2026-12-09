-- ieRide PostgreSQL Schema (Self-Hosted / Render Blueprint)

CREATE TABLE IF NOT EXISTS users (
  id TEXT PRIMARY KEY,
  firstname TEXT NOT NULL,
  lastname TEXT DEFAULT '',
  email TEXT NOT NULL UNIQUE,
  password TEXT NOT NULL,
  phone TEXT,
  socket_id TEXT,
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  rides JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_users_email ON users (email);

CREATE TABLE IF NOT EXISTS captains (
  id TEXT PRIMARY KEY,
  firstname TEXT NOT NULL,
  lastname TEXT DEFAULT '',
  email TEXT NOT NULL UNIQUE,
  password TEXT NOT NULL,
  phone TEXT,
  socket_id TEXT,
  rides JSONB NOT NULL DEFAULT '[]'::jsonb,
  status TEXT NOT NULL DEFAULT 'inactive',
  vehicle JSONB NOT NULL DEFAULT '{}'::jsonb,
  location JSONB NOT NULL DEFAULT '{"type":"Point","coordinates":[0,0]}'::jsonb,
  email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_captains_email ON captains (email);
CREATE INDEX IF NOT EXISTS idx_captains_status ON captains (status);

CREATE TABLE IF NOT EXISTS rides (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  captain_id TEXT,
  pickup TEXT NOT NULL,
  destination TEXT NOT NULL,
  fare NUMERIC NOT NULL,
  vehicle TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  duration NUMERIC,
  distance NUMERIC,
  payment_id TEXT,
  order_id TEXT,
  signature TEXT,
  otp TEXT NOT NULL,
  messages JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_rides_user_id ON rides (user_id);
CREATE INDEX IF NOT EXISTS idx_rides_captain_id ON rides (captain_id);
CREATE INDEX IF NOT EXISTS idx_rides_status ON rides (status);

CREATE TABLE IF NOT EXISTS blacklisted_tokens (
  id TEXT PRIMARY KEY,
  token TEXT NOT NULL UNIQUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_blacklisted_tokens_token ON blacklisted_tokens (token);

CREATE TABLE IF NOT EXISTS frontend_logs (
  id TEXT PRIMARY KEY,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS backend_logs (
  id TEXT PRIMARY KEY,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
