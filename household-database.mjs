import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { randomBytes } from 'node:crypto';

const databasePath = path.join(path.dirname(fileURLToPath(import.meta.url)), 'data', 'kitchentory_app.sqlite');
const database = new Database(databasePath);

database.exec(`
  CREATE TABLE IF NOT EXISTS households (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    owner_user_id INTEGER NOT NULL REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
`);

// Upgrade older databases that enforced one household per owner.
// Copy members into a temporary table, rebuild both tables, then restore the members.
const householdIndexes = database.prepare('PRAGMA index_list(households)').all();
const hasUniqueOwner = householdIndexes.some(index => {
  if (!index.unique) return false;
  const columns = database.prepare(`PRAGMA index_info("${index.name}")`).all();
  return columns.length === 1 && columns[0].name === 'owner_user_id';
});

if (hasUniqueOwner) {
  database.pragma('foreign_keys = OFF');
  database.exec(`
    BEGIN IMMEDIATE;
    CREATE TABLE household_members_backup (
      id INTEGER PRIMARY KEY,
      household_id INTEGER NOT NULL,
      user_id INTEGER,
      name TEXT NOT NULL,
      email TEXT,
      role TEXT NOT NULL,
      created_at TEXT NOT NULL
    );
    INSERT INTO household_members_backup
      SELECT id, household_id, user_id, name, email, role, created_at FROM household_members;

    DROP TABLE household_members;
    CREATE TABLE households_new (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      owner_user_id INTEGER NOT NULL REFERENCES users(id),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    INSERT INTO households_new (id, name, owner_user_id, created_at)
      SELECT id, name, owner_user_id, created_at FROM households;
    DROP TABLE households;
    ALTER TABLE households_new RENAME TO households;

    CREATE TABLE household_members (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      household_id INTEGER NOT NULL REFERENCES households(id) ON DELETE CASCADE,
      user_id INTEGER REFERENCES users(id),
      name TEXT NOT NULL,
      email TEXT,
      role TEXT NOT NULL CHECK (role IN ('owner', 'member')),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    INSERT INTO household_members (id, household_id, user_id, name, email, role, created_at)
      SELECT id, household_id, user_id, name, email, role, created_at FROM household_members_backup;
    DROP TABLE household_members_backup;
    COMMIT;
  `);
  database.pragma('foreign_keys = ON');
}

// Enforce the product rule: each account may own at most one household.
// If legacy test data already contains duplicates, leave it untouched and let the
// application-level check below block any additional household creation.
const duplicateOwners = database.prepare(`
  SELECT owner_user_id
  FROM households
  GROUP BY owner_user_id
  HAVING COUNT(*) > 1
`).all();

if (duplicateOwners.length === 0) {
  database.exec(`
    CREATE UNIQUE INDEX IF NOT EXISTS idx_households_one_per_owner
    ON households(owner_user_id);
  `);
} else {
  console.warn('[household] Existing duplicate household owners found; preserving records and enforcing the limit for new creations.');
}

database.exec(`
  CREATE TABLE IF NOT EXISTS household_invitations (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    household_id INTEGER NOT NULL REFERENCES households(id) ON DELETE CASCADE,
    invited_by_user_id INTEGER NOT NULL REFERENCES users(id),
    email TEXT NOT NULL,
    token TEXT NOT NULL UNIQUE,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'expired', 'cancelled')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at TEXT NOT NULL
  );
  CREATE UNIQUE INDEX IF NOT EXISTS idx_household_pending_invitation_email
    ON household_invitations(household_id, email) WHERE status = 'pending';
`);

database.exec(`
  CREATE TABLE IF NOT EXISTS household_preferences (
    household_id INTEGER PRIMARY KEY REFERENCES households(id) ON DELETE CASCADE,
    dietary TEXT NOT NULL DEFAULT '[]',
    allergies TEXT NOT NULL DEFAULT '[]',
    updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
`);

function parsePreferenceList(value) {
  try { const parsed = JSON.parse(value || '[]'); return Array.isArray(parsed) ? parsed : []; }
  catch { return []; }
}

export function updateHouseholdPreferences({ householdId, ownerUserId, dietary, allergies }) {
  if (!Number.isInteger(householdId) || !Number.isInteger(ownerUserId)) {
    return { success: false, error: 'A valid household and owner are required.' };
  }
  const household = database.prepare('SELECT id FROM households WHERE id = ? AND owner_user_id = ?').get(householdId, ownerUserId);
  if (!household) return { success: false, error: 'Household not found or you are not its owner.' };
  const allowedDietary = new Set(['vegan', 'vegetarian', 'gluten-free']);
  const allowedAllergies = new Set(['gluten', 'dairy', 'egg', 'soy', 'coconut', 'corn', 'peanuts', 'shellfish']);
  const cleanDietary = Array.isArray(dietary) ? [...new Set(dietary.filter(value => allowedDietary.has(value)))] : [];
  const cleanAllergies = Array.isArray(allergies) ? [...new Set(allergies.filter(value => allowedAllergies.has(value)))] : [];
  database.prepare(`
    INSERT INTO household_preferences (household_id, dietary, allergies, updated_at)
    VALUES (?, ?, ?, CURRENT_TIMESTAMP)
    ON CONFLICT(household_id) DO UPDATE SET
      dietary = excluded.dietary,
      allergies = excluded.allergies,
      updated_at = CURRENT_TIMESTAMP
  `).run(householdId, JSON.stringify(cleanDietary), JSON.stringify(cleanAllergies));
  return { success: true, dietary: cleanDietary, allergies: cleanAllergies };
}

function normalizeNames(memberNames) {
  return Array.isArray(memberNames)
    ? memberNames.map(value => typeof value === 'string' ? value.trim() : '')
    : [];
}

function householdWithMembers(householdId) {
  const household = database.prepare('SELECT id, name, owner_user_id AS ownerUserId FROM households WHERE id = ?').get(householdId);
  if (!household) return null;
  household.members = database.prepare(
    'SELECT id, name, email, role FROM household_members WHERE household_id = ? ORDER BY CASE role WHEN \'owner\' THEN 0 ELSE 1 END, id'
  ).all(householdId);
  const preferences = database.prepare('SELECT dietary, allergies FROM household_preferences WHERE household_id = ?').get(householdId);
  household.dietary = parsePreferenceList(preferences?.dietary);
  household.allergies = parsePreferenceList(preferences?.allergies);
  return household;
}

export function createHousehold({ name, ownerUserId, ownerName, ownerEmail, memberNames }) {
  const normalizedName = typeof name === 'string' ? name.trim() : '';
  const normalizedOwnerName = typeof ownerName === 'string' ? ownerName.trim() : '';
  const normalizedOwnerEmail = typeof ownerEmail === 'string' ? ownerEmail.trim().toLowerCase() : '';
  const names = normalizeNames(memberNames);

  if (!normalizedName || normalizedName.length > 100 || !normalizedOwnerName || !normalizedOwnerEmail || !Number.isInteger(ownerUserId)) {
    return { success: false, error: 'Household name and owner information are required.' };
  }
  if (names.length < 1 || names.length > 20 || names.some(memberName => !memberName)) {
    return { success: false, error: 'Enter between 1 and 20 household member names.' };
  }
  if (names[0].toLowerCase() !== normalizedOwnerName.toLowerCase()) {
    return { success: false, error: 'The first member must be the household owner.' };
  }

  const owner = database.prepare('SELECT id, name FROM users WHERE id = ?').get(ownerUserId);
  if (!owner || owner.name.trim().toLowerCase() !== normalizedOwnerName.toLowerCase()) {
    return { success: false, error: 'The signed-in account could not be verified.' };
  }

  const transaction = database.transaction(() => {
    const existingHousehold = database.prepare('SELECT id FROM households WHERE owner_user_id = ? LIMIT 1').get(ownerUserId);
    if (existingHousehold) {
      return { success: false, error: 'You already own a household. Each account can only create one household.' };
    }
    const result = database.prepare('INSERT INTO households (name, owner_user_id) VALUES (?, ?)').run(normalizedName, ownerUserId);
    const householdId = Number(result.lastInsertRowid);
    const insert = database.prepare('INSERT INTO household_members (household_id, user_id, name, email, role) VALUES (?, ?, ?, ?, ?)');
    names.forEach((memberName, index) => insert.run(
      householdId, index === 0 ? ownerUserId : null, memberName,
      index === 0 ? normalizedOwnerEmail : null, index === 0 ? 'owner' : 'member'
    ));
    database.prepare('UPDATE users SET role = ? WHERE id = ?').run('owner', ownerUserId);
    return householdWithMembers(householdId);
  });

  try {
    const result = transaction();
    if (!result.success && result.error) return result;
    return { success: true, household: result };
  } catch (error) {
    if (error?.code === 'SQLITE_CONSTRAINT_UNIQUE') {
      return { success: false, error: 'You already own a household. Each account can only create one household.' };
    }
    throw error;
  }
}

export function createHouseholdInvitation({ householdId, ownerUserId, email }) {
  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  if (!Number.isInteger(householdId) || !Number.isInteger(ownerUserId) ||
      !/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(normalizedEmail)) {
    return { success: false, error: 'Enter a valid email address.' };
  }
  const household = database.prepare(
    'SELECT id, name FROM households WHERE id = ? AND owner_user_id = ?'
  ).get(householdId, ownerUserId);
  if (!household) return { success: false, error: 'Household not found or you are not its owner.' };
  const existingMember = database.prepare(
    'SELECT id FROM household_members WHERE household_id = ? AND lower(email) = ?'
  ).get(householdId, normalizedEmail);
  if (existingMember) return { success: false, error: 'That email address is already a household member.' };
  database.prepare("UPDATE household_invitations SET status = 'expired' WHERE household_id = ? AND status = 'pending' AND expires_at <= datetime('now')").run(householdId);
  const existingInvitation = database.prepare(
    "SELECT id FROM household_invitations WHERE household_id = ? AND email = ? AND status = 'pending' AND expires_at > datetime('now')"
  ).get(householdId, normalizedEmail);
  if (existingInvitation) return { success: false, error: 'A pending invitation already exists for that email address.' };

  const token = randomBytes(32).toString('hex');
  const createdAt = new Date();
  const expiresAt = new Date(createdAt.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();
  try {
    const result = database.prepare(`
      INSERT INTO household_invitations (household_id, invited_by_user_id, email, token, status, expires_at)
      VALUES (?, ?, ?, ?, 'pending', ?)
    `).run(householdId, ownerUserId, normalizedEmail, token, expiresAt);
    return { success: true, invitation: {
      id: Number(result.lastInsertRowid), householdId, householdName: household.name,
      email: normalizedEmail, status: 'pending', createdAt: createdAt.toISOString(), expiresAt
    }};
  } catch (error) {
    if (error?.code === 'SQLITE_CONSTRAINT_UNIQUE') return { success: false, error: 'A pending invitation already exists for that email address.' };
    throw error;
  }
}

export function getHouseholdInvitations({ householdId, ownerUserId }) {
  if (!Number.isInteger(householdId) || !Number.isInteger(ownerUserId)) return [];
  const household = database.prepare(
    'SELECT id FROM households WHERE id = ? AND owner_user_id = ?'
  ).get(householdId, ownerUserId);
  if (!household) return [];
  database.prepare(`
    UPDATE household_invitations SET status = 'expired'
    WHERE household_id = ? AND status = 'pending' AND expires_at <= datetime('now')
  `).run(householdId);
  return database.prepare(`
    SELECT id, email, status, created_at AS createdAt, expires_at AS expiresAt
    FROM household_invitations WHERE household_id = ? ORDER BY created_at DESC, id DESC
  `).all(householdId);
}

export function getHouseholdsForOwner(ownerUserId) {
  return database.prepare('SELECT id FROM households WHERE owner_user_id = ? ORDER BY created_at, id').all(ownerUserId)
    .map(row => householdWithMembers(row.id));
}

export function updateHouseholdMembers({ householdId, ownerUserId, memberNames }) {
  const names = normalizeNames(memberNames);
  if (!Number.isInteger(householdId) || !Number.isInteger(ownerUserId)) {
    return { success: false, error: 'A valid household and owner are required.' };
  }
  if (names.length < 1 || names.length > 20 || names.some(memberName => !memberName)) {
    return { success: false, error: 'Enter between 1 and 20 household member names.' };
  }
  const household = database.prepare('SELECT id FROM households WHERE id = ? AND owner_user_id = ?').get(householdId, ownerUserId);
  if (!household) return { success: false, error: 'Household not found or you are not its owner.' };

  const owner = database.prepare('SELECT id, name, email FROM users WHERE id = ?').get(ownerUserId);
  if (names[0].toLowerCase() !== owner.name.trim().toLowerCase()) {
    return { success: false, error: 'The first member must remain the household owner.' };
  }

  const transaction = database.transaction(() => {
    database.prepare('DELETE FROM household_members WHERE household_id = ? AND role != ?').run(householdId, 'owner');
    database.prepare('UPDATE household_members SET name = ?, email = ? WHERE household_id = ? AND role = ?')
      .run(owner.name, owner.email, householdId, 'owner');
    const insert = database.prepare('INSERT INTO household_members (household_id, user_id, name, email, role) VALUES (?, NULL, ?, NULL, ?)');
    names.slice(1).forEach(memberName => insert.run(householdId, memberName, 'member'));
    return householdWithMembers(householdId);
  });
  return { success: true, household: transaction() };
}


export function deleteHousehold({ householdId, ownerUserId }) {
  if (!Number.isInteger(householdId) || !Number.isInteger(ownerUserId)) {
    return { success: false, error: 'A valid household and owner are required.' };
  }
  const household = database.prepare(
    'SELECT id, name FROM households WHERE id = ? AND owner_user_id = ?'
  ).get(householdId, ownerUserId);
  if (!household) return { success: false, error: 'Household not found or you are not its owner.' };

  const transaction = database.transaction(() => {
    database.prepare('DELETE FROM household_members WHERE household_id = ?').run(householdId);
    database.prepare('DELETE FROM households WHERE id = ? AND owner_user_id = ?').run(householdId, ownerUserId);
  });
  transaction();
  return { success: true, householdId, name: household.name };
}
