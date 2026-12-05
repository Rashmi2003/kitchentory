import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { randomBytes, scryptSync } from 'node:crypto';

const databasePath = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  'data',
  'kitchentory_app.sqlite'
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
  const passwordHash = scryptSync(password, salt, 64).toString('hex');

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
