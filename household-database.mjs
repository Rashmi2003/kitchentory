import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';

const databasePath = path.join(
  path.dirname(fileURLToPath(import.meta.url)),
  'data',
  'kitchentory_app.sqlite'
);

const database = new Database(databasePath);

database.exec(`
  CREATE TABLE IF NOT EXISTS households (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    owner_user_id INTEGER NOT NULL UNIQUE REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE TABLE IF NOT EXISTS household_members (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    household_id INTEGER NOT NULL REFERENCES households(id) ON DELETE CASCADE,
    user_id INTEGER REFERENCES users(id),
    name TEXT NOT NULL,
    email TEXT,
    role TEXT NOT NULL CHECK (role IN ('owner', 'member')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );

  CREATE INDEX IF NOT EXISTS idx_household_members_household_id
    ON household_members(household_id);
`);

export function createHousehold({ name, ownerUserId, ownerName, ownerEmail, memberNames }) {
  const normalizedName = typeof name === 'string' ? name.trim() : '';
  const normalizedOwnerName = typeof ownerName === 'string' ? ownerName.trim() : '';
  const normalizedOwnerEmail = typeof ownerEmail === 'string' ? ownerEmail.trim().toLowerCase() : '';
  const names = Array.isArray(memberNames)
    ? memberNames.map(memberName => typeof memberName === 'string' ? memberName.trim() : '')
    : [];

  if (!normalizedName || !normalizedOwnerName || !normalizedOwnerEmail || !Number.isInteger(ownerUserId)) {
    return { success: false, error: 'Household name and owner information are required.' };
  }

  if (names.length !== 3 || names.some(memberName => !memberName)) {
    return { success: false, error: 'Enter exactly three household member names.' };
  }

  if (names[0].toLowerCase() !== normalizedOwnerName.toLowerCase()) {
    return { success: false, error: 'The first member must be the household owner.' };
  }

  const owner = database.prepare('SELECT id, name, email FROM users WHERE id = ? AND email = ?').get(ownerUserId, normalizedOwnerEmail);
  if (!owner) {
    return { success: false, error: 'The signed-in account could not be verified.' };
  }

  const existingHousehold = database.prepare('SELECT id FROM households WHERE owner_user_id = ?').get(ownerUserId);
  if (existingHousehold) {
    return { success: false, error: 'This account already owns a household.' };
  }

  const transaction = database.transaction(() => {
    const result = database.prepare(
      'INSERT INTO households (name, owner_user_id) VALUES (?, ?)'
    ).run(normalizedName, ownerUserId);

    const householdId = Number(result.lastInsertRowid);
    const insertMember = database.prepare(
      'INSERT INTO household_members (household_id, user_id, name, email, role) VALUES (?, ?, ?, ?, ?)'
    );

    names.forEach((memberName, index) => {
      insertMember.run(
        householdId,
        index === 0 ? ownerUserId : null,
        memberName,
        index === 0 ? normalizedOwnerEmail : null,
        index === 0 ? 'owner' : 'member'
      );
    });

    database.prepare('UPDATE users SET role = ? WHERE id = ?').run('owner', ownerUserId);

    return {
      id: householdId,
      name: normalizedName,
      ownerUserId,
      members: names.map((memberName, index) => ({
        name: memberName,
        role: index === 0 ? 'owner' : 'member'
      }))
    };
  });

  try {
    return { success: true, household: transaction() };
  } catch (error) {
    if (error?.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      return { success: false, error: 'This account already owns a household.' };
    }
    throw error;
  }
}

export function getHouseholdForUser(userId) {
  return database.prepare(`
    SELECT h.id, h.name, h.owner_user_id AS ownerUserId,
           hm.name AS memberName, hm.email AS memberEmail, hm.role AS memberRole
    FROM households h
    JOIN household_members hm ON hm.household_id = h.id
    WHERE h.owner_user_id = ? OR hm.user_id = ?
    ORDER BY hm.id
  `).all(userId, userId);
}
