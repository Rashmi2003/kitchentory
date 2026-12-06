import { describe, expect, it, vi } from 'vitest';

import {
    getUsableIngredients,
    fetchExternalRecipes,
    normalizeExternalRecipe,
    rankExternalRecipes,
    getExternalRecommendations
} from './external-recipe-api.mjs';

const inventory = [
    {
        name: 'chicken',
        quantity: 2,
        status: 'active',
        daysUntilExpiration: 1
    },
    {
        name: 'rice',
        quantity: 3,
        status: 'active',
        daysUntilExpiration: 10
    },
    {
        name: 'milk',
        quantity: 1,
        status: 'active',
        daysUntilExpiration: -2
    },
    {
        name: 'eggs',
        quantity: 2,
        status: 'discarded'
    },
    {
        name: 'bread',
        quantity: 0,
        status: 'active'
    }
];

const recipe = {
    id: 101,
    title: 'Chicken and Rice',
    image: 'https://example.com/chicken-rice.jpg',
    cuisines: ['American'],
    readyInMinutes: 30,
    servings: 2,
    vegetarian: false,
    vegan: false,
    glutenFree: true,

    extendedIngredients: [
        { name: 'chicken', amount: 2, unit: 'cups' },
        { name: 'rice', amount: 1, unit: 'cup' },
        { name: 'salt', amount: 1, unit: 'tsp' }
    ],

    analyzedInstructions: [
        {
            steps: [
                { step: 'Prepare the ingredients.' },
                { step: 'Cook the chicken.' },
                { step: 'Cook the rice.' },
                { step: 'Combine and serve.' }
            ]
        }
    ]
};

const payload = {
    inventory,
    selectedIngredients: [],
    preferences: {
        dietaryRestrictions: [],
        allergies: [],
        preferredCuisine: '',
        maximumCookingTime: 60,
        availableEquipment: []
    }
};

function mockFetch(results = [recipe]) {
    return vi.fn().mockResolvedValue({
        ok: true,
        status: 200,
        json: async () => ({ results })
    });
}

describe('Usable inventory ingredients', () => {

    it('includes active ingredients', () => {
        const result = getUsableIngredients(inventory);

        expect(result.map(item => item.name))
            .toContain('chicken');

        expect(result.map(item => item.name))
            .toContain('rice');
    });

    it('excludes expired ingredients', () => {
        expect(
            getUsableIngredients(inventory)
                .map(item => item.name)
        ).not.toContain('milk');
    });

    it('excludes discarded ingredients', () => {
        expect(
            getUsableIngredients(inventory)
                .map(item => item.name)
        ).not.toContain('eggs');
    });

    it('excludes zero quantity ingredients', () => {
        expect(
            getUsableIngredients(inventory)
                .map(item => item.name)
        ).not.toContain('bread');
    });

    it('handles empty inventory', () => {
        expect(getUsableIngredients([])).toEqual([]);
    });

});

describe('External recipe API requests', () => {

    it('successfully retrieves recipes', async () => {
        const fetchImpl = mockFetch();

        const result = await fetchExternalRecipes(
            payload,
            {
                apiKey: 'test-key',
                fetchImpl
            }
        );

        expect(fetchImpl).toHaveBeenCalledOnce();
        expect(result).toEqual([recipe]);
    });

    it('prioritizes expiring ingredients in search', async () => {
        const fetchImpl = mockFetch();

        await fetchExternalRecipes(payload, {
            apiKey: 'test-key',
            fetchImpl
        });

        const url = new URL(fetchImpl.mock.calls[0][0]);

        expect(
            url.searchParams.get('includeIngredients')
        ).toBe('chicken');
    });

    it('handles a missing API key', async () => {
        await expect(
            fetchExternalRecipes(payload, {
                apiKey: '',
                fetchImpl: mockFetch()
            })
        ).rejects.toThrow('not configured');
    });

    it('handles network failures', async () => {
        const fetchImpl = vi.fn().mockRejectedValue(
            new Error('Network unavailable')
        );

        await expect(
            fetchExternalRecipes(payload, {
                apiKey: 'test-key',
                fetchImpl
            })
        ).rejects.toThrow('Network unavailable');
    });

    it('handles API rate limits', async () => {
        const fetchImpl = vi.fn().mockResolvedValue({
            ok: false,
            status: 429
        });

        await expect(
            fetchExternalRecipes(payload, {
                apiKey: 'test-key',
                fetchImpl
            })
        ).rejects.toThrow('429');
    });

    it('rejects invalid API responses', async () => {
        const fetchImpl = vi.fn().mockResolvedValue({
            ok: true,
            json: async () => ({ invalid: true })
        });

        await expect(
            fetchExternalRecipes(payload, {
                apiKey: 'test-key',
                fetchImpl
            })
        ).rejects.toThrow('Invalid external recipe response');
    });

    it('handles empty API results', async () => {
        const result = await fetchExternalRecipes(
            payload,
            {
                apiKey: 'test-key',
                fetchImpl: mockFetch([])
            }
        );

        expect(result).toEqual([]);
    });

});

describe('Recipe response conversion', () => {

    it('converts recipes into Kitchentory format', () => {
        const result = normalizeExternalRecipe(
            recipe,
            inventory
        );

        expect(result.id).toBe('spoonacular-101');
        expect(result.name).toBe('Chicken and Rice');
        expect(result.time).toBe(30);
        expect(result.servings).toBe(2);
        expect(result.instructions).toHaveLength(4);
        expect(result.source.provider).toBe('Spoonacular');
    });

    it('calculates available ingredients', () => {
        const result = normalizeExternalRecipe(
            recipe,
            inventory
        );

        expect(result.availableIngredients)
            .toEqual(['chicken', 'rice']);
    });

    it('calculates missing ingredients', () => {
        const result = normalizeExternalRecipe(
            recipe,
            inventory
        );

        expect(result.missing).toContain('salt');
    });

    it('identifies expiring ingredients', () => {
        const result = normalizeExternalRecipe(
            recipe,
            inventory
        );

        expect(result.expiringUsed).toContain('chicken');
        expect(result.expiringUsed).not.toContain('rice');
    });

    it('rejects incomplete recipes', () => {
        const result = normalizeExternalRecipe(
            {
                ...recipe,
                analyzedInstructions: []
            },
            inventory
        );

        expect(result).toBeNull();
    });

});

describe('Recipe recommendation filtering', () => {

    it('filters by preferred cuisine', () => {
        const result = rankExternalRecipes(
            [recipe],
            {
                ...payload,
                preferences: {
                    ...payload.preferences,
                    preferredCuisine: 'Indian'
                }
            }
        );

        expect(result).toEqual([]);
    });

    it('filters by maximum cooking time', () => {
        const result = rankExternalRecipes(
            [recipe],
            {
                ...payload,
                preferences: {
                    ...payload.preferences,
                    maximumCookingTime: 15
                }
            }
        );

        expect(result).toEqual([]);
    });

    it('respects vegetarian preferences', () => {
        const result = rankExternalRecipes(
            [recipe],
            {
                ...payload,
                preferences: {
                    ...payload.preferences,
                    dietaryRestrictions: ['vegetarian']
                }
            }
        );

        expect(result).toEqual([]);
    });

    it('avoids unverified external allergy recommendations', () => {
        const result = rankExternalRecipes(
            [recipe],
            {
                ...payload,
                preferences: {
                    ...payload.preferences,
                    allergies: ['peanuts']
                }
            }
        );

        expect(result).toEqual([]);
    });

    it('filters by selected ingredients', () => {
        const result = rankExternalRecipes(
            [recipe],
            {
                ...payload,
                selectedIngredients: ['tomato']
            }
        );

        expect(result).toEqual([]);
    });

    it('ranks recipes using expiring ingredients first', () => {
        const riceRecipe = {
            ...recipe,
            id: 102,
            title: 'Rice Bowl',
            extendedIngredients: [
                { name: 'rice', amount: 1, unit: 'cup' },
                { name: 'salt', amount: 1, unit: 'tsp' }
            ]
        };

        const result = rankExternalRecipes(
            [riceRecipe, recipe],
            payload
        );

        expect(result[0].name).toBe('Chicken and Rice');
    });

    it('returns normalized recommendations', async () => {
        const result = await getExternalRecommendations(
            payload,
            {
                apiKey: 'test-key',
                fetchImpl: mockFetch()
            }
        );

        expect(result).toHaveLength(1);
        expect(result[0].name).toBe('Chicken and Rice');
    });

});
describe('Equipment compatibility', () => {

    const equipmentRecipe = {
        ...recipe,
        analyzedInstructions: [
            {
                steps: [
                    {
                        step: 'Prepare ingredients.',
                        equipment: []
                    },
                    {
                        step: 'Heat the frying pan.',
                        equipment: [
                            { name: 'frying pan' }
                        ]
                    },
                    {
                        step: 'Cook the chicken.',
                        equipment: [
                            { name: 'frying pan' }
                        ]
                    },
                    {
                        step: 'Serve with rice.',
                        equipment: []
                    }
                ]
            }
        ]
    };

    it('extracts equipment from recipe instructions', () => {
        const result = normalizeExternalRecipe(
            equipmentRecipe,
            inventory
        );

        expect(result.equipment)
            .toEqual(['frying pan']);
    });

    it('accepts compatible stovetop equipment', () => {
        const result = rankExternalRecipes(
            [equipmentRecipe],
            {
                ...payload,
                preferences: {
                    ...payload.preferences,
                    availableEquipment: ['Stovetop']
                }
            }
        );

        expect(result).toHaveLength(1);
    });

    it('rejects incompatible cooking equipment', () => {
        const result = rankExternalRecipes(
            [equipmentRecipe],
            {
                ...payload,
                preferences: {
                    ...payload.preferences,
                    availableEquipment: ['Microwave']
                }
            }
        );

        expect(result).toEqual([]);
    });

    it('rejects missing equipment metadata when restricted', () => {
        const result = rankExternalRecipes(
            [recipe],
            {
                ...payload,
                preferences: {
                    ...payload.preferences,
                    availableEquipment: ['Oven']
                }
            }
        );

        expect(result).toEqual([]);
    });

    it('allows recipes without equipment restrictions', () => {
        const result = rankExternalRecipes(
            [equipmentRecipe],
            payload
        );

        expect(result).toHaveLength(1);
    });

    it('retrieves recipes with compatible equipment', async () => {
        const result = await getExternalRecommendations(
            {
                ...payload,
                preferences: {
                    ...payload.preferences,
                    availableEquipment: ['Stovetop']
                }
            },
            {
                apiKey: 'test-key',
                fetchImpl: mockFetch([equipmentRecipe])
            }
        );

        expect(result).toHaveLength(1);
    });

});