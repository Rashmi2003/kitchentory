import { describe, expect, it } from 'vitest';
import Database from 'better-sqlite3';
import { initializeHouseholdSchema } from './household-database.mjs';

describe('household SQLite initialization', () => {
  it('creates every household table in an empty database', () => {
    const database = new Database(':memory:');
    initializeHouseholdSchema(database);
    const tables = database.prepare("SELECT name FROM sqlite_master WHERE type = 'table'").all().map(row => row.name);
    expect(tables).toEqual(expect.arrayContaining(['users', 'households', 'household_members', 'inventory_items']));
    initializeHouseholdSchema(database);
    expect(database.prepare('SELECT COUNT(*) AS count FROM household_members').get().count).toBe(0);
    database.close();
  });
});
