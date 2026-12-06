import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Database from 'better-sqlite3';
import { randomBytes } from 'node:crypto';

const databasePath = path.join(path.dirname(fileURLToPath(import.meta.url)), 'data', 'kitchentory_household.sqlite');
const database = new Database(databasePath);

export function initializeHouseholdSchema(db) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      email TEXT NOT NULL UNIQUE COLLATE NOCASE,
      password_hash TEXT NOT NULL DEFAULT '',
      password_salt TEXT NOT NULL DEFAULT '',
      role TEXT NOT NULL DEFAULT 'member',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS households (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      name TEXT NOT NULL,
      owner_user_id INTEGER NOT NULL REFERENCES users(id),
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
    CREATE TABLE IF NOT EXISTS inventory_items (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      household_id INTEGER REFERENCES households(id) ON DELETE CASCADE,
      name TEXT NOT NULL,
      quantity REAL NOT NULL DEFAULT 0,
      quantity_unit TEXT,
      expiration TEXT,
      location TEXT,
      status TEXT NOT NULL DEFAULT 'active',
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
    CREATE TABLE IF NOT EXISTS push_subscriptions (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      household_id INTEGER REFERENCES households(id) ON DELETE CASCADE,
      user_id INTEGER REFERENCES users(id) ON DELETE CASCADE,
      endpoint TEXT NOT NULL UNIQUE,
      subscription_json TEXT NOT NULL,
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
    );
  `);
}

initializeHouseholdSchema(database);

database.exec(`
  CREATE TABLE IF NOT EXISTS households (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL,
    owner_user_id INTEGER NOT NULL REFERENCES users(id),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
  );
`);
database.exec(`
  CREATE TABLE IF NOT EXISTS household_members (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    household_id INTEGER NOT NULL
      REFERENCES households(id) ON DELETE CASCADE,
    user_id INTEGER REFERENCES users(id),
    name TEXT NOT NULL,
    email TEXT,
    role TEXT NOT NULL CHECK (role IN ('owner', 'member')),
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
    method TEXT NOT NULL DEFAULT 'email' CHECK (method IN ('email', 'phone', 'link', 'code')),
    email TEXT,
    phone TEXT,
    token TEXT NOT NULL UNIQUE,
    code TEXT UNIQUE,
    status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'expired', 'cancelled')),
    created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at TEXT NOT NULL
  );
`);

const invitationColumns = database.prepare('PRAGMA table_info(household_invitations)').all();
if (invitationColumns.length && (invitationColumns.find(column => column.name === 'email')?.notnull || !invitationColumns.some(column => column.name === 'method'))) {
  database.exec(`
    ALTER TABLE household_invitations RENAME TO household_invitations_legacy;
    CREATE TABLE household_invitations (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      household_id INTEGER NOT NULL REFERENCES households(id) ON DELETE CASCADE,
      invited_by_user_id INTEGER NOT NULL REFERENCES users(id),
      method TEXT NOT NULL DEFAULT 'email' CHECK (method IN ('email', 'phone', 'link', 'code')),
      email TEXT,
      phone TEXT,
      token TEXT NOT NULL UNIQUE,
      code TEXT UNIQUE,
      status TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'accepted', 'declined', 'expired', 'cancelled')),
      created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
      expires_at TEXT NOT NULL
    );
    INSERT INTO household_invitations (id, household_id, invited_by_user_id, method, email, token, status, created_at, expires_at)
      SELECT id, household_id, invited_by_user_id, 'email', email, token, status, created_at, expires_at
      FROM household_invitations_legacy;
    DROP TABLE household_invitations_legacy;
  `);
}
database.exec(`
  CREATE UNIQUE INDEX IF NOT EXISTS idx_household_pending_invitation_email
    ON household_invitations(household_id, email) WHERE status = 'pending' AND email IS NOT NULL;
  CREATE UNIQUE INDEX IF NOT EXISTS idx_household_pending_invitation_phone
    ON household_invitations(household_id, phone) WHERE status = 'pending' AND phone IS NOT NULL;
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

export function createHousehold({ name, ownerUserId, ownerName, ownerEmail, memberNames, memberEmails }) {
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
  const emails = Array.isArray(memberEmails) ? memberEmails.map(value => typeof value === 'string' ? value.trim().toLowerCase() : '') : [];
  if (emails.length !== names.length || emails.some(email => !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))) {
    return { success: false, error: 'Enter a valid email address for every household member.' };
  }
  if (new Set(emails).size !== emails.length) {
    return { success: false, error: 'Each household member must have a different email address.' };
  }
  if (emails[0] !== normalizedOwnerEmail) {
    return { success: false, error: 'The first member email must match the household owner email.' };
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
    const findUserByEmail = database.prepare('SELECT id, name FROM users WHERE lower(email) = ?');
    const insert = database.prepare('INSERT INTO household_members (household_id, user_id, name, email, role) VALUES (?, ?, ?, ?, ?)');
    names.forEach((memberName, index) => {
      const account = findUserByEmail.get(emails[index]);
      if (account && account.name.trim().toLowerCase() !== memberName.trim().toLowerCase()) {
        throw new Error('The name for ' + emails[index] + ' does not match that account. Check the member name and email.');
      }
      insert.run(
        householdId,
        index === 0 ? ownerUserId : (account ? account.id : null),
        memberName,
        emails[index],
        index === 0 ? 'owner' : 'member'
      );
    });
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

export function createHouseholdInvitation({ householdId, ownerUserId, method, email, phone }) {
  const allowedMethods = new Set(['email', 'phone', 'link', 'code']);
  const normalizedMethod = allowedMethods.has(method) ? method : '';
  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  const normalizedPhone = typeof phone === 'string' ? phone.replace(/[\s()-]/g, '') : '';
  if (!Number.isInteger(householdId) || !Number.isInteger(ownerUserId) || !normalizedMethod) {
    return { success: false, error: 'A valid household, owner, and invitation method are required.' };
  }
  if (normalizedMethod === 'email' && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
    return { success: false, error: 'Enter a valid email address.' };
  }
  if (normalizedMethod === 'phone' && !/^\+?[1-9]\d{7,14}$/.test(normalizedPhone)) {
    return { success: false, error: 'Enter a valid phone number, including country code if needed.' };
  }
  const household = database.prepare('SELECT id, name FROM households WHERE id = ? AND owner_user_id = ?').get(householdId, ownerUserId);
  if (!household) return { success: false, error: 'Household not found or you are not its owner.' };
  database.prepare("UPDATE household_invitations SET status = 'expired' WHERE household_id = ? AND status = 'pending' AND expires_at <= datetime('now')").run(householdId);

  if (normalizedMethod === 'email') {
    const member = database.prepare('SELECT id FROM household_members WHERE household_id = ? AND lower(email) = ?').get(householdId, normalizedEmail);
    if (member) return { success: false, error: 'That email address is already a household member.' };
    const duplicate = database.prepare("SELECT id FROM household_invitations WHERE household_id = ? AND email = ? AND status = 'pending'").get(householdId, normalizedEmail);
    if (duplicate) return { success: false, error: 'A pending invitation already exists for that email address.' };
  }
  if (normalizedMethod === 'phone') {
    const duplicate = database.prepare("SELECT id FROM household_invitations WHERE household_id = ? AND phone = ? AND status = 'pending'").get(householdId, normalizedPhone);
    if (duplicate) return { success: false, error: 'A pending invitation already exists for that phone number.' };
  }

  const token = randomBytes(32).toString('hex');
  const code = normalizedMethod === 'code' ? randomBytes(5).toString('hex').toUpperCase() : null;
  const createdAt = new Date();
  const expiresAt = new Date(createdAt.getTime() + 7 * 24 * 60 * 60 * 1000).toISOString();
  const storedEmail = normalizedMethod === 'email' ? normalizedEmail : null;
  const storedPhone = normalizedMethod === 'phone' ? normalizedPhone : null;
  try {
    const result = database.prepare(`
      INSERT INTO household_invitations (household_id, invited_by_user_id, method, email, phone, token, code, status, expires_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 'pending', ?)
    `).run(householdId, ownerUserId, normalizedMethod, storedEmail, storedPhone, token, code, expiresAt);
    return { success: true, invitation: {
      id: Number(result.lastInsertRowid), householdId, householdName: household.name,
      method: normalizedMethod, email: storedEmail, phone: storedPhone, token, code,
      status: 'pending', createdAt: createdAt.toISOString(), expiresAt
    }};
  } catch (error) {
    if (error?.code === 'SQLITE_CONSTRAINT_UNIQUE') return { success: false, error: 'A pending invitation already exists for that recipient.' };
    throw error;
  }
}


export function getHouseholdInvitationByToken(token) {
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) return { success: false, error: 'This invitation link is invalid.' };
  const row = database.prepare(`
    SELECT i.id, i.household_id AS householdId, h.name AS householdName,
      i.method, i.email, i.phone, i.status, i.created_at AS createdAt,
      i.expires_at AS expiresAt
    FROM household_invitations i
    JOIN households h ON h.id = i.household_id
    WHERE i.token = ?
  `).get(token);
  if (!row) return { success: false, error: 'This invitation link is invalid.' };
  return { success: true, invitation: row };
}

export function acceptHouseholdInvitation({ token, email, name, now = new Date() }) {
  const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
  const normalizedName = typeof name === 'string' ? name.trim() : '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail) || !normalizedName) {
    return { success: false, error: 'Log in or create an account before accepting this invitation.' };
  }
  if (typeof token !== 'string' || !/^[a-f0-9]{64}$/.test(token)) return { success: false, error: 'This invitation link is invalid.' };
  const nowDate = now instanceof Date ? now : new Date(now);
  if (Number.isNaN(nowDate.getTime())) return { success: false, error: 'Invalid invitation test date.' };
  const nowIso = nowDate.toISOString();
  const nowSql = nowIso.replace('T', ' ').replace('Z', '');
  const invitation = database.prepare(`
    SELECT i.*, h.name AS household_name
    FROM household_invitations i JOIN households h ON h.id = i.household_id
    WHERE i.token = ?
  `).get(token);
  if (!invitation) return { success: false, error: 'This invitation link is invalid.' };
  if (invitation.status === 'accepted') return { success: false, error: 'This invitation has already been accepted.' };
  if (invitation.status !== 'pending') return { success: false, error: 'This invitation is no longer active.' };
  if (new Date(invitation.expires_at).getTime() <= nowDate.getTime()) {
    database.prepare("UPDATE household_invitations SET status = 'expired' WHERE id = ? AND status = 'pending'").run(invitation.id);
    return { success: false, error: 'This invitation has expired. Ask the household owner for a new invitation.' };
  }
  if (invitation.method === 'email' && invitation.email?.toLowerCase() !== normalizedEmail) {
    return { success: false, error: 'This invitation was sent to a different email address. Sign in with the invited email.' };
  }
  const user = database.prepare('SELECT id, name, email FROM users WHERE email = ?').get(normalizedEmail);
  const memberName = user?.name || normalizedName;
  const transaction = database.transaction(() => {
    const existing = database.prepare('SELECT id, user_id FROM household_members WHERE household_id = ? AND lower(email) = ?').get(invitation.household_id, normalizedEmail);
    if (existing) {
      // A prior local test may have added the member before the account existed.
      if (!existing.user_id && user?.id) {
        database.prepare('UPDATE household_members SET user_id = ?, name = ? WHERE id = ?').run(user.id, memberName, existing.id);
      }
      database.prepare("UPDATE household_invitations SET status = 'accepted' WHERE id = ? AND status = 'pending'").run(invitation.id);
      return { alreadyMember: true };
    }
    database.prepare(`
      INSERT INTO household_members (household_id, user_id, name, email, role)
      VALUES (?, ?, ?, ?, 'member')
    `).run(invitation.household_id, user?.id ?? null, memberName, normalizedEmail);
    database.prepare("UPDATE household_invitations SET status = 'accepted' WHERE id = ? AND status = 'pending'").run(invitation.id);
    return { alreadyMember: false };
  });
  try {
    const result = transaction();
    return { success: true, alreadyMember: result.alreadyMember, household: { id: invitation.household_id, name: invitation.household_name } };
  } catch (error) {
    console.error('[household] invitation acceptance failed:', error);
    return { success: false, error: 'Unable to accept this invitation right now.' };
  }
}

export function getHouseholdInvitations({ householdId, ownerUserId }) {
  if (!Number.isInteger(householdId) || !Number.isInteger(ownerUserId)) return [];
  const household = database.prepare('SELECT id FROM households WHERE id = ? AND owner_user_id = ?').get(householdId, ownerUserId);
  if (!household) return [];
  database.prepare("UPDATE household_invitations SET status = 'expired' WHERE household_id = ? AND status = 'pending' AND expires_at <= datetime('now')").run(householdId);
  return database.prepare(`
    SELECT id, method, email, phone, token, code, status, created_at AS createdAt, expires_at AS expiresAt
    FROM household_invitations WHERE household_id = ? ORDER BY created_at DESC, id DESC
  `).all(householdId);
}

export function getHouseholdsForOwner(ownerUserId) {
  if (!Number.isInteger(ownerUserId)) return [];
  // Include both households owned by the account and households it joined by invitation.
  return database.prepare(`
    SELECT DISTINCT h.id
    FROM households h
    LEFT JOIN household_members hm ON hm.household_id = h.id
    WHERE h.owner_user_id = ? OR hm.user_id = ?
    ORDER BY h.id
  `).all(ownerUserId, ownerUserId).map(row => householdWithMembers(row.id));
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

export function savePushSubscription({ householdId, userId, subscription }) {
  const endpoint = typeof subscription?.endpoint === 'string' ? subscription.endpoint : '';
  if (!endpoint) return { success: false, error: 'A valid push subscription is required.' };
  database.prepare(`
    INSERT INTO push_subscriptions (household_id, user_id, endpoint, subscription_json)
    VALUES (?, ?, ?, ?)
    ON CONFLICT(endpoint) DO UPDATE SET household_id = excluded.household_id, user_id = excluded.user_id, subscription_json = excluded.subscription_json
  `).run(Number.isInteger(householdId) ? householdId : null, Number.isInteger(userId) ? userId : null, endpoint, JSON.stringify(subscription));
  return { success: true };
}

export function getPushSubscriptions(householdId) {
  return database.prepare('SELECT id, endpoint, subscription_json AS subscriptionJson FROM push_subscriptions WHERE household_id = ?').all(householdId);
}

export function removePushSubscription(endpoint) {
  database.prepare('DELETE FROM push_subscriptions WHERE endpoint = ?').run(endpoint);
}
