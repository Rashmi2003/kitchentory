import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { createHash, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

const databasePath = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  'data',
  'kitchentory_household.sqlite'
);

const database = new Database(databasePath);

database.exec(`
  CREATE TABLE IF NOT EXISTS users (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    email TEXT NOT NULL UNIQUE COLLATE NOCASE,
    password_hash TEXT NOT NULL,
    password_salt TEXT NOT NULL,
    role TEXT NOT NULL DEFAULT 'member',
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
`);

database.exec('CREATE TABLE IF NOT EXISTS password_reset_tokens (id INTEGER PRIMARY KEY AUTOINCREMENT, user_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE, token_hash TEXT NOT NULL UNIQUE, expires_at INTEGER NOT NULL, used_at INTEGER, created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP);');

const hashPassword = (password, salt) => scryptSync(password, salt, 64);
const hashToken = token => createHash('sha256').update(token).digest('hex');

export function registerUser({ name, email, password }) {
  const normalizedName = name.trim();
  const normalizedEmail = email.trim().toLowerCase();

  const existingUser = database
    .prepare('SELECT id FROM users WHERE email = ?')
    .get(normalizedEmail);

  if (existingUser) {
    return {
      success: false,
      error: 'An account with this email already exists.'
    };
  }

  const salt = randomBytes(16).toString('hex');
  const passwordHash = hashPassword(password, salt).toString('hex');

  try {
    const result = database.prepare(`
      INSERT INTO users (name, email, password_hash, password_salt)
      VALUES (?, ?, ?, ?)
    `).run(normalizedName, normalizedEmail, passwordHash, salt);

    return {
      success: true,
      user: {
        id: Number(result.lastInsertRowid),
        name: normalizedName,
        email: normalizedEmail,
        role: 'member'
      }
    };
  } catch (error) {
    if (error?.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      return {
        success: false,
        error: 'An account with this email already exists.'
      };
    }
    throw error;
  }
}


export function authenticateUser({ email, password }) {
  const normalizedEmail = email.trim().toLowerCase();
  const user = database.prepare('SELECT id, name, email, role, password_hash, password_salt FROM users WHERE email = ?').get(normalizedEmail);
  if (!user) return { success: false };
  const candidate = hashPassword(password, user.password_salt);
  const stored = Buffer.from(user.password_hash, 'hex');
  if (candidate.length !== stored.length || !timingSafeEqual(candidate, stored)) return { success: false };
  return { success: true, user: { id: user.id, name: user.name, email: user.email, role: user.role } };
}

export function createPasswordResetToken(email) {
  const user = database.prepare('SELECT id FROM users WHERE email = ?').get(email.trim().toLowerCase());
  if (!user) return null;
  const token = randomBytes(32).toString('hex');
  const expiresAt = Date.now() + 60 * 60 * 1000;
  const transaction = database.transaction(() => {
    database.prepare('UPDATE password_reset_tokens SET used_at = ? WHERE user_id = ? AND used_at IS NULL').run(Date.now(), user.id);
    database.prepare('INSERT INTO password_reset_tokens (user_id, token_hash, expires_at) VALUES (?, ?, ?)').run(user.id, hashToken(token), expiresAt);
  });
  transaction();
  return token;
}

export function resetUserPassword({ token, password }) {
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) return { success: false, error: 'This reset link is invalid or has expired. Request a new one.' };
  const reset = database.prepare('SELECT id, user_id FROM password_reset_tokens WHERE token_hash = ? AND used_at IS NULL AND expires_at > ?').get(hashToken(token), Date.now());
  if (!reset) return { success: false, error: 'This reset link is invalid or has expired. Request a new one.' };
  const salt = randomBytes(16).toString('hex');
  const passwordHash = hashPassword(password, salt).toString('hex');
  const transaction = database.transaction(() => {
    database.prepare('UPDATE users SET password_hash = ?, password_salt = ? WHERE id = ?').run(passwordHash, salt, reset.user_id);
    database.prepare('UPDATE password_reset_tokens SET used_at = ? WHERE id = ?').run(Date.now(), reset.id);
  });
  transaction();
  return { success: true };
}
