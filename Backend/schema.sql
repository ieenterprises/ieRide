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
  role TEXT NOT NULL DEFAULT 'user',
  profile_image TEXT DEFAULT '',
  id_type TEXT DEFAULT '',
  id_number TEXT DEFAULT '',
  id_document JSONB,
  kyc_status TEXT NOT NULL DEFAULT 'unverified',
  suspended BOOLEAN NOT NULL DEFAULT FALSE,
  suspension_info JSONB,
  country TEXT DEFAULT '',
  currency TEXT DEFAULT 'USD',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE users ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'user';
ALTER TABLE users ADD COLUMN IF NOT EXISTS profile_image TEXT DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS id_type TEXT DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS id_number TEXT DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS id_document JSONB;
ALTER TABLE users ADD COLUMN IF NOT EXISTS kyc_status TEXT NOT NULL DEFAULT 'unverified';
ALTER TABLE users ADD COLUMN IF NOT EXISTS suspended BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE users ADD COLUMN IF NOT EXISTS suspension_info JSONB;
ALTER TABLE users ADD COLUMN IF NOT EXISTS country TEXT DEFAULT '';
ALTER TABLE users ADD COLUMN IF NOT EXISTS currency TEXT DEFAULT 'USD';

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
  wallet_balance NUMERIC NOT NULL DEFAULT 0,
  wallet_currency TEXT NOT NULL DEFAULT 'NGN',
  debt_limit NUMERIC,
  rating_avg NUMERIC NOT NULL DEFAULT 5,
  rating_count INTEGER NOT NULL DEFAULT 0,
  role TEXT NOT NULL DEFAULT 'captain',
  profile_image TEXT DEFAULT '',
  id_type TEXT DEFAULT '',
  id_number TEXT DEFAULT '',
  id_document JSONB,
  vehicle_documents JSONB NOT NULL DEFAULT '[]'::jsonb,
  kyc_status TEXT NOT NULL DEFAULT 'unverified',
  suspended BOOLEAN NOT NULL DEFAULT FALSE,
  suspension_info JSONB,
  country TEXT DEFAULT '',
  currency TEXT DEFAULT 'USD',
  bank_details JSONB,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE captains ADD COLUMN IF NOT EXISTS wallet_balance NUMERIC NOT NULL DEFAULT 0;
ALTER TABLE captains ADD COLUMN IF NOT EXISTS wallet_currency TEXT NOT NULL DEFAULT 'NGN';
ALTER TABLE captains ADD COLUMN IF NOT EXISTS debt_limit NUMERIC;
ALTER TABLE captains ADD COLUMN IF NOT EXISTS rating_avg NUMERIC NOT NULL DEFAULT 5;
ALTER TABLE captains ADD COLUMN IF NOT EXISTS rating_count INTEGER NOT NULL DEFAULT 0;
ALTER TABLE captains ADD COLUMN IF NOT EXISTS role TEXT NOT NULL DEFAULT 'captain';
ALTER TABLE captains ADD COLUMN IF NOT EXISTS profile_image TEXT DEFAULT '';
ALTER TABLE captains ADD COLUMN IF NOT EXISTS id_type TEXT DEFAULT '';
ALTER TABLE captains ADD COLUMN IF NOT EXISTS id_number TEXT DEFAULT '';
ALTER TABLE captains ADD COLUMN IF NOT EXISTS id_document JSONB;
ALTER TABLE captains ADD COLUMN IF NOT EXISTS vehicle_documents JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE captains ADD COLUMN IF NOT EXISTS kyc_status TEXT NOT NULL DEFAULT 'unverified';
ALTER TABLE captains ADD COLUMN IF NOT EXISTS suspended BOOLEAN NOT NULL DEFAULT FALSE;
ALTER TABLE captains ADD COLUMN IF NOT EXISTS suspension_info JSONB;
ALTER TABLE captains ADD COLUMN IF NOT EXISTS country TEXT DEFAULT '';
ALTER TABLE captains ADD COLUMN IF NOT EXISTS currency TEXT DEFAULT 'USD';
ALTER TABLE captains ADD COLUMN IF NOT EXISTS bank_details JSONB;

CREATE INDEX IF NOT EXISTS idx_captains_email ON captains (email);
CREATE INDEX IF NOT EXISTS idx_captains_status ON captains (status);

CREATE TABLE IF NOT EXISTS rides (
  id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL,
  captain_id TEXT,
  pickup TEXT NOT NULL,
  destination TEXT NOT NULL,
  fare NUMERIC NOT NULL,
  recommended_fare NUMERIC,
  payment_method TEXT NOT NULL DEFAULT 'Cash',
  pickup_lat NUMERIC,
  pickup_lng NUMERIC,
  booking_for TEXT NOT NULL DEFAULT 'self',
  passenger_name TEXT DEFAULT '',
  passenger_phone TEXT DEFAULT '',
  currency JSONB NOT NULL DEFAULT '{}'::jsonb,
  bids JSONB NOT NULL DEFAULT '[]'::jsonb,
  vehicle TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'pending',
  duration NUMERIC,
  distance NUMERIC,
  payment_id TEXT,
  order_id TEXT,
  signature TEXT,
  otp TEXT NOT NULL,
  messages JSONB NOT NULL DEFAULT '[]'::jsonb,
  base_fare NUMERIC,
  booking_fee NUMERIC,
  platform_fee NUMERIC,
  driver_net NUMERIC,
  payment_status TEXT DEFAULT 'pending',
  rating NUMERIC,
  review TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

ALTER TABLE rides ADD COLUMN IF NOT EXISTS recommended_fare NUMERIC;
ALTER TABLE rides ADD COLUMN IF NOT EXISTS payment_method TEXT NOT NULL DEFAULT 'Cash';
ALTER TABLE rides ADD COLUMN IF NOT EXISTS pickup_lat NUMERIC;
ALTER TABLE rides ADD COLUMN IF NOT EXISTS pickup_lng NUMERIC;
ALTER TABLE rides ADD COLUMN IF NOT EXISTS booking_for TEXT NOT NULL DEFAULT 'self';
ALTER TABLE rides ADD COLUMN IF NOT EXISTS passenger_name TEXT DEFAULT '';
ALTER TABLE rides ADD COLUMN IF NOT EXISTS passenger_phone TEXT DEFAULT '';
ALTER TABLE rides ADD COLUMN IF NOT EXISTS currency JSONB NOT NULL DEFAULT '{}'::jsonb;
ALTER TABLE rides ADD COLUMN IF NOT EXISTS bids JSONB NOT NULL DEFAULT '[]'::jsonb;
ALTER TABLE rides ADD COLUMN IF NOT EXISTS base_fare NUMERIC;
ALTER TABLE rides ADD COLUMN IF NOT EXISTS booking_fee NUMERIC;
ALTER TABLE rides ADD COLUMN IF NOT EXISTS platform_fee NUMERIC;
ALTER TABLE rides ADD COLUMN IF NOT EXISTS driver_net NUMERIC;
ALTER TABLE rides ADD COLUMN IF NOT EXISTS payment_status TEXT DEFAULT 'pending';
ALTER TABLE rides ADD COLUMN IF NOT EXISTS rating NUMERIC;
ALTER TABLE rides ADD COLUMN IF NOT EXISTS review TEXT DEFAULT '';

CREATE INDEX IF NOT EXISTS idx_rides_user_id ON rides (user_id);
CREATE INDEX IF NOT EXISTS idx_rides_captain_id ON rides (captain_id);
CREATE INDEX IF NOT EXISTS idx_rides_status ON rides (status);

CREATE TABLE IF NOT EXISTS wallet_transactions (
  id TEXT PRIMARY KEY,
  captain_id TEXT NOT NULL,
  ride_id TEXT,
  type TEXT NOT NULL,
  amount NUMERIC NOT NULL,
  currency TEXT NOT NULL DEFAULT 'NGN',
  balance_after NUMERIC NOT NULL,
  description TEXT DEFAULT '',
  gateway_ref TEXT DEFAULT '',
  status TEXT NOT NULL DEFAULT 'completed',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_wallet_tx_captain_id ON wallet_transactions (captain_id);
CREATE INDEX IF NOT EXISTS idx_wallet_tx_ride_id ON wallet_transactions (ride_id);

CREATE TABLE IF NOT EXISTS payout_requests (
  id TEXT PRIMARY KEY,
  captain_id TEXT NOT NULL,
  amount NUMERIC NOT NULL,
  currency TEXT NOT NULL DEFAULT 'NGN',
  bank_details JSONB NOT NULL DEFAULT '{}'::jsonb,
  status TEXT NOT NULL DEFAULT 'pending',
  gateway_ref TEXT DEFAULT '',
  wallet_tx_id TEXT DEFAULT '',
  note TEXT DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_payout_requests_captain_id ON payout_requests (captain_id);
CREATE INDEX IF NOT EXISTS idx_payout_requests_status ON payout_requests (status);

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

CREATE TABLE IF NOT EXISTS app_settings (
  id TEXT PRIMARY KEY,
  payload JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);
