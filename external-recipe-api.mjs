const API_URL =
    'https://api.spoonacular.com/recipes/complexSearch';

const normalize = value =>
    String(value ?? '').trim().toLowerCase();

export function getUsableIngredients(inventory = []) {
    return inventory.filter(item =>
        item &&
        typeof item.name === 'string' &&
        item.name.trim() !== '' &&
        item.status === 'active' &&
        Number(item.quantity) > 0 &&
        item.usable !== false &&
        (
            item.daysUntilExpiration == null ||
            Number(item.daysUntilExpiration) >= 0
        )
    );
}

export async function fetchExternalRecipes(
    payload = {},
    {
        apiKey = process.env.SPOONACULAR_API_KEY,
        fetchImpl = globalThis.fetch
    } = {}
) {
    const inventory = getUsableIngredients(
        payload.inventory || []
    );

    if (!inventory.length) {
        return [];
    }

    if (!apiKey) {
        throw new Error('External recipe API is not configured.');
    }

    const preferences = payload.preferences || {};

    const selected = new Set(
        (payload.selectedIngredients || []).map(normalize)
    );

    const ingredients = selected.size
        ? inventory.filter(item =>
            selected.has(normalize(item.name))
        )
        : inventory;

    if (!ingredients.length) {
        return [];
    }

    const sorted = [...ingredients].sort((a, b) =>
        (a.daysUntilExpiration ?? Infinity) -
        (b.daysUntilExpiration ?? Infinity)
    );

    const params = new URLSearchParams({
        includeIngredients: sorted[0].name,
        number: '8',
        instructionsRequired: 'true',
        addRecipeInformation: 'true',
        addRecipeInstructions: 'true',
        fillIngredients: 'true',
        sort: 'max-used-ingredients'
    });

    if (preferences.preferredCuisine) {
        params.set('cuisine', preferences.preferredCuisine);
    }

    if (preferences.dietaryRestrictions?.length) {
        params.set(
            'diet',
            preferences.dietaryRestrictions.join(',')
        );
    }

    if (preferences.allergies?.length) {
        params.set(
            'intolerances',
            preferences.allergies.join(',')
        );
    }

    const maxTime = Number(
        preferences.maximumCookingTime
    );

    if (Number.isFinite(maxTime) && maxTime > 0) {
        params.set('maxReadyTime', String(maxTime));
    }

    const response = await fetchImpl(
        `${API_URL}?${params.toString()}`,
        {
            headers: {
                'x-api-key': apiKey,
                Accept: 'application/json'
            },
            signal: AbortSignal.timeout(10000)
        }
    );

    if (!response.ok) {
        throw new Error(
            `External recipe API failed: ${response.status}`
        );
    }

    const data = await response.json();

    if (!Array.isArray(data.results)) {
        throw new Error('Invalid external recipe response.');
    }

    return data.results;
}
export function normalizeExternalRecipe(recipe, inventory = []) {
    if (!recipe || !recipe.id || !recipe.title) {
        return null;
    }

    const ingredients = (
        recipe.extendedIngredients || []
    ).map(item => ({
        name: item.name || item.originalName || '',
        amount: [
            item.amount,
            item.unit
        ].filter(value => value != null && value !== '')
         .join(' ') || 'As needed'
    })).filter(item => item.name);

    const instructions = (
        recipe.analyzedInstructions || []
    ).flatMap(section =>
        (section.steps || []).map(step => step.step)
    ).filter(Boolean);

    const usable = getUsableIngredients(inventory);

    const matches = (a, b) =>
        normalize(a) === normalize(b);

    const availableIngredients = ingredients
        .filter(ingredient =>
            usable.some(item =>
                matches(item.name, ingredient.name)
            )
        )
        .map(item => item.name);

    const missing = ingredients
        .filter(ingredient =>
            !availableIngredients.includes(ingredient.name)
        )
        .map(item => item.name);

    const expiringUsed = usable
        .filter(item =>
            item.daysUntilExpiration != null &&
            Number(item.daysUntilExpiration) <= 2 &&
            ingredients.some(ingredient =>
                matches(item.name, ingredient.name)
            )
        )
        .map(item => item.name);

    const dietary = [];

    if (recipe.vegetarian) dietary.push('vegetarian');
    if (recipe.vegan) dietary.push('vegan');
    if (recipe.glutenFree) dietary.push('gluten-free');

    const time = Number(recipe.readyInMinutes);
    const servings = Number(recipe.servings);

    if (
        !recipe.image ||
        !ingredients.length ||
        instructions.length < 4 ||
        !Number.isFinite(time) ||
        time <= 0 ||
        !Number.isFinite(servings) ||
        servings <= 0
    ) {
        return null;
    }

    return {
        id: `spoonacular-${recipe.id}`,
        title: recipe.title,
        name: recipe.title,
        image: recipe.image,
        cuisine: recipe.cuisines?.[0] || 'International',
        time,
        servings,
        difficulty: 'Not specified',
        ingredients,
        optionalIngredients: [],
        instructions,
        dietary,
        allergies: [],
        equipment: [...new Set(
    (recipe.analyzedInstructions || [])
        .flatMap(section => section.steps || [])
        .flatMap(step => step.equipment || [])
        .map(item => normalize(item.name))
        .filter(Boolean)
)],
        notes: 'Review ingredients and preparation instructions before cooking.',
        availableIngredients,
        missing,
        expiringUsed,
        matched: availableIngredients.length,
        score:
            availableIngredients.length +
            expiringUsed.length * 2,
        saved: false,
        source: {
            provider: 'Spoonacular',
            id: String(recipe.id),
            title: recipe.title,
            url: recipe.sourceUrl || recipe.spoonacularSourceUrl,
            imageUrl: recipe.image
        }
    };
}
export function rankExternalRecipes(
    recipes = [],
    payload = {}
) {
    const preferences = payload.preferences || {};
    const inventory = payload.inventory || [];

    const diets = (
        preferences.dietaryRestrictions || []
    ).map(normalize);

    const allergies = (
        preferences.allergies || []
    ).map(normalize);

    const selected = (
        payload.selectedIngredients || []
    ).map(normalize);

    const cuisine = normalize(
        preferences.preferredCuisine
    );

    const maxTime = Number(
        preferences.maximumCookingTime
    );

    // External recipes do not yet have verified
    // allergen or equipment metadata.
    // Use the existing database for these requests.
    if (allergies.length) {
    return [];
}

    return recipes
        .map(recipe =>
            normalizeExternalRecipe(recipe, inventory)
        )

        .filter(recipe => recipe !== null)

        .filter(recipe => recipe.matched > 0)
        .filter(recipe =>
    matchesEquipment(
        recipe.equipment,
        preferences.availableEquipment || []
    )
)

        .filter(recipe =>
            !cuisine ||
            normalize(recipe.cuisine) === cuisine
        )

        .filter(recipe =>
            !Number.isFinite(maxTime) ||
            maxTime <= 0 ||
            recipe.time <= maxTime
        )

        .filter(recipe =>
            diets.every(diet =>
                recipe.dietary
                    .map(normalize)
                    .includes(diet)
            )
        )

        .filter(recipe =>
            !selected.length ||
            recipe.availableIngredients.some(name =>
                selected.includes(normalize(name))
            )
        )

        .sort((a, b) =>
            b.score - a.score ||
            a.time - b.time
        )

        .slice(0, 8);
}
export async function getExternalRecommendations(
    payload = {},
    options = {}
) {
    const preferences = payload.preferences || {};

    if (preferences.allergies?.length) {
    return [];
}

    const recipes = await fetchExternalRecipes(
        payload,
        options
    );

    return rankExternalRecipes(recipes, payload);
}
export function equipmentCategory(name) {
    const value = normalize(name);

    if (/microwave/.test(value)) {
        return 'microwave';
    }

    if (/toaster oven/.test(value)) {
        return 'toaster oven';
    }

    if (/air fryer/.test(value)) {
        return 'air fryer';
    }

    if (/oven/.test(value)) {
        return 'oven';
    }

    if (/stove|skillet|saucepan|frying pan|pot|wok|^pan$/.test(value)) {
        return 'stovetop';
    }

    if (/food processor/.test(value)) {
        return 'food processor';
    }

    if (/blender/.test(value)) {
        return 'blender';
    }

    if (/toaster/.test(value)) {
        return 'toaster';
    }

    return value;
}

export function matchesEquipment(required = [], available = []) {
    if (!available.length) {
        return true;
    }

    if (!required.length) {
        return false;
    }

    const supported = available.map(equipmentCategory);

    return required.every(item =>
        supported.includes(equipmentCategory(item))
    );
}