import { pool } from '../config/db.js';

export async function initDb() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS roles (
      id SERIAL PRIMARY KEY,
      name TEXT UNIQUE NOT NULL,
      max_groups INT
    );
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS users (
      id SERIAL PRIMARY KEY,
      email TEXT UNIQUE NOT NULL,
      name TEXT NOT NULL,
      role_id INT REFERENCES roles(id),
      google_sub TEXT,
      is_banned BOOLEAN NOT NULL DEFAULT FALSE,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
  `);
  // Migration for existing DBs created before is_banned existed
  await pool.query(`ALTER TABLE users ADD COLUMN IF NOT EXISTS is_banned BOOLEAN NOT NULL DEFAULT FALSE`);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS groups (
      id SERIAL PRIMARY KEY,
      name TEXT NOT NULL,
      join_code TEXT UNIQUE NOT NULL,
      owner_id INT REFERENCES users(id) ON DELETE SET NULL,
      created_at TIMESTAMPTZ DEFAULT NOW()
    );
    CREATE INDEX IF NOT EXISTS idx_groups_join_code ON groups(join_code);
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS group_members (
      group_id INT REFERENCES groups(id) ON DELETE CASCADE,
      user_id INT REFERENCES users(id) ON DELETE CASCADE,
      joined_at TIMESTAMPTZ DEFAULT NOW(),
      PRIMARY KEY (group_id, user_id)
    );
    CREATE INDEX IF NOT EXISTS idx_group_members_user ON group_members(user_id);
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS availabilities (
      id SERIAL PRIMARY KEY,
      user_id INT REFERENCES users(id) ON DELETE CASCADE,
      group_id INT REFERENCES groups(id) ON DELETE CASCADE,
      date DATE NOT NULL,
      meal_type TEXT NOT NULL CHECK (meal_type IN ('breakfast','lunch','dinner')),
      status TEXT NOT NULL CHECK (status IN ('in','out')),
      UNIQUE(user_id, group_id, date, meal_type)
    );
    CREATE INDEX IF NOT EXISTS idx_avail_group_date ON availabilities(group_id, date);
    CREATE INDEX IF NOT EXISTS idx_avail_user_group ON availabilities(user_id, group_id);
  `);
  await pool.query(`
    CREATE TABLE IF NOT EXISTS user_settings (
      user_id INT PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
      first_day INT NOT NULL CHECK (first_day IN (0,1)) DEFAULT 1
    );
  `);

  // Seed roles
  await pool.query(`
    INSERT INTO roles (name, max_groups) VALUES ('Free', 2)
    ON CONFLICT (name) DO UPDATE SET max_groups = EXCLUDED.max_groups;
  `);
  await pool.query(`
    INSERT INTO roles (name, max_groups) VALUES ('Premium', 10)
    ON CONFLICT (name) DO UPDATE SET max_groups = EXCLUDED.max_groups;
  `);
  await pool.query(`
    INSERT INTO roles (name, max_groups) VALUES ('Admin', NULL)
    ON CONFLICT (name) DO UPDATE SET max_groups = EXCLUDED.max_groups;
  `);
  console.log('DB initialized');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  initDb()
    .then(() => process.exit(0))
    .catch((e) => {
      console.error(e);
      process.exit(1);
    });
}
