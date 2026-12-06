import { describe, expect, it } from 'vitest';

import {
    buildRecipeGenerationPayload,
    toggleSavedRecipe,
    validateGeneratedRecipes,
    daysUntil,
    statusFor,
    expirationStatus,
    estimateExpirationDate,
    isValidExpirationDate,
    activeInventory,
    type InventoryItem
} from './completeLogic';

const settings:any={name:'Kitchen',members:[],dietary:[],allergies:[],cuisines:[],maxTime:60,equipment:['Pan']};
const items:any=[{id:'spinach',name:'Spinach',quantity:1,status:'active',expiration:'2026-11-26'},{id:'pasta',name:'Pasta',quantity:2,status:'active',expiration:'2026-12-20'}];
const recipe=(n:number)=>({title:`Recipe ${n}`,image:`https://example.com/${n}.jpg`,description:'A detailed imported recipe summary.',cuisine:'Italian',servings:2,preparationTime:10,cookingTime:20,difficulty:'Easy',ingredients:[{name:'Spinach',amount:'1 cup'}],instructions:['Wash the spinach.','Heat the pan.','Cook until tender.','Serve immediately.'],availableIngredients:['Spinach'],missingIngredients:[],expiringIngredients:[],source:{provider:'TheMealDB',imageUrl:`https://example.com/${n}.jpg`}});

describe('recipe generation contracts',()=>{
  it('automatically sends all active inventory and no required selections',()=>{const payload=buildRecipeGenerationPayload(items,settings,[],'','2026-11-25');expect(payload.selectedIngredients).toEqual([]);expect(payload.inventory).toHaveLength(2);expect(payload.inventory[0].daysUntilExpiration).toBe(1);});
  it('filters selected ingredients while retaining the inventory context',()=>{const payload=buildRecipeGenerationPayload(items,settings,['Pasta'],'','2026-11-25');expect(payload.selectedIngredients).toEqual(['Pasta']);expect(payload.inventory).toHaveLength(2);});
  it('rejects a zero-recipe response and accepts complete imported records',()=>{expect(validateGeneratedRecipes({recipes:[]})).toBeNull();expect(validateGeneratedRecipes({recipes:Array.from({length:5},(_,i)=>recipe(i))})).toHaveLength(5);});
  it('rejects incomplete recipe records',()=>{expect(validateGeneratedRecipes({recipes:[{...recipe(1),instructions:['only one']}]})).toBeNull();});
  it('saves and unsaves database recipe records',()=>{const saved=toggleSavedRecipe([{...recipe(1),id:'db-1',saved:false} as any], 'db-1');expect(saved[0].saved).toBe(true);const unsaved=toggleSavedRecipe(saved,'db-1');expect(unsaved[0].saved).toBe(false);});
});

// Inventory expiration tracking tests

const testDate = '2026-12-05';

const createTestItem = (
    expiration?: string,
    overrides: Partial<InventoryItem> = {}
): InventoryItem => ({
    id: 'test-item',
    name: 'Milk',
    category: 'Dairy',
    quantity: 1,
    quantityUnit: 'bottles',
    location: 'Refrigerator',
    expiration,
    estimated: false,
    status: 'active',
    householdId: 'test-household',
    updatedAt: '',
    ...overrides
});

describe('Inventory expiration tracking', () => {

    it('identifies expired inventory items', () => {
        const item = createTestItem('2026-12-04');

        expect(expirationStatus(item, testDate))
            .toBe('expired');
    });

    it('identifies items expiring today', () => {
        const item = createTestItem('2026-12-05');

        expect(daysUntil(item.expiration!, testDate))
            .toBe(0);

        expect(expirationStatus(item, testDate))
            .toBe('soon');
    });

    it('identifies items expiring tomorrow', () => {
        const item = createTestItem('2026-12-06');

        expect(expirationStatus(item, testDate))
            .toBe('soon');
    });

    it('identifies items expiring in exactly two days', () => {
        const item = createTestItem('2026-12-07');

        expect(expirationStatus(item, testDate))
            .toBe('soon');
    });

    it('does not flag items expiring in three days', () => {
        const item = createTestItem('2026-12-08');

        expect(expirationStatus(item, testDate))
            .toBe('fresh');
    });

    it('handles missing expiration dates', () => {
        const item = createTestItem();

        expect(expirationStatus(item, testDate))
            .toBe('unknown');
    });

    it('handles invalid expiration dates', () => {
        const item = createTestItem('invalid-date');

        expect(expirationStatus(item, testDate))
            .toBe('unknown');
    });

    it('preserves existing statusFor behavior', () => {
        const item = createTestItem();

        expect(statusFor(item, testDate))
            .toBe('fresh');
    });

    it('calculates days remaining correctly', () => {
        expect(daysUntil('2026-12-07', testDate))
            .toBe(2);

        expect(daysUntil('2026-12-04', testDate))
            .toBe(-1);
    });

});

describe('Expiration date validation and estimation', () => {

    it('accepts valid calendar dates', () => {
        expect(isValidExpirationDate('2026-12-05'))
            .toBe(true);
    });

    it('rejects impossible calendar dates', () => {
        expect(isValidExpirationDate('2026-02-30'))
            .toBe(false);
    });

    it('rejects incorrectly formatted dates', () => {
        expect(isValidExpirationDate('12/05/2026'))
            .toBe(false);
    });

    it('calculates a seven-day expiration estimate', () => {
        expect(estimateExpirationDate(testDate, 7))
            .toBe('2026-12-12');
    });

    it('handles month transitions', () => {
        expect(estimateExpirationDate('2026-11-29', 3))
            .toBe('2026-12-02');
    });

    it('handles year transitions', () => {
        expect(estimateExpirationDate('2026-12-30', 3))
            .toBe('2027-01-02');
    });

    it('handles leap years', () => {
        expect(estimateExpirationDate('2028-02-28', 1))
            .toBe('2028-02-29');
    });

    it('rejects invalid estimation periods', () => {
        expect(() => estimateExpirationDate(testDate, 0))
            .toThrow();

        expect(() => estimateExpirationDate(testDate, 366))
            .toThrow();
    });

});

describe('Inventory availability for recipe generation', () => {

    it('excludes expired items', () => {
        const expired = createTestItem('2026-12-04');

        expect(activeInventory([expired], testDate))
            .toHaveLength(0);
    });

    it('excludes discarded items', () => {
        const discarded = createTestItem('2026-12-20', {
            status: 'discarded'
        });

        expect(activeInventory([discarded], testDate))
            .toHaveLength(0);
    });

    it('excludes zero-quantity items', () => {
        const empty = createTestItem('2026-12-20', {
            quantity: 0
        });

        expect(activeInventory([empty], testDate))
            .toHaveLength(0);
    });

    it('includes items expiring within two days', () => {
        const item = createTestItem('2026-12-07');

        expect(activeInventory([item], testDate))
            .toHaveLength(1);
    });

    it('includes active items with no expiration date', () => {
        const item = createTestItem();

        expect(activeInventory([item], testDate))
            .toHaveLength(1);
    });

});
