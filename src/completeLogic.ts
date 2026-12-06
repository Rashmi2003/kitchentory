export type InventoryItem={id:string;name:string;category:string;quantity:number;quantityUnit?:string;barcode?:string;location:'Refrigerator'|'Freezer'|'Pantry'|'Other';expiration?:string;estimated:boolean;status:'active'|'discarded';householdId:string;updatedAt:string};
export type Recipe={id:string;name:string;image:string;description?:string;cuisine:string;time:number;prepTime?:number;cookTime?:number;servings:number;difficulty:string;ingredients:{name:string;amount:string}[];optionalIngredients:{name:string;amount:string}[];equipment:string[];dietary:string[];allergies:string[];instructions:string[];notes:string;saved?:boolean;missing?:string[];matched?:number;score?:number;expiringUsed?:string[];availableIngredients?:string[];source?:{provider?:string;id?:string;title?:string;url?:string;pageUrl?:string;imageUrl?:string;area?:string;category?:string;ingredients?:unknown[];instructions?:string;creativeCommons?:string}};
export type HouseholdSettings={name:string;members:string[];dietary:string[];allergies:string[];cuisines:string[];maxTime:number;equipment:string[]};
export const normalize=(v:any):string=>typeof v==='string'?v.toLowerCase().trim():normalize(v?.name||'');
export const ingredientName=(v:any)=>typeof v==='string'?v:v?.name||'';

export function isValidExpirationDate(date: string): boolean {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
        return false;
    }

    const parsed = new Date(date + 'T00:00:00Z');

    return Number.isFinite(parsed.getTime()) &&
        parsed.toISOString().slice(0, 10) === date;
}

export const daysUntil = (date: string, today: string): number => {
    if (!isValidExpirationDate(date) ||
        !isValidExpirationDate(today)) {
        return NaN;
    }

    const expirationTime = Date.parse(date + 'T00:00:00Z');
    const currentTime = Date.parse(today + 'T00:00:00Z');

    return Math.round(
        (expirationTime - currentTime) / 86400000
    );
};

export const statusFor = (item: InventoryItem, today: string) => {
    if (!item.expiration) return 'fresh';

    const days = daysUntil(item.expiration, today);

    if (days < 0) return 'expired';
    if (days <= 2) return 'soon';

    return 'fresh';
};

export function expirationStatus(
    item: InventoryItem,
    today: string
): 'fresh' | 'soon' | 'expired' | 'unknown' {

    if (!item.expiration ||
        !isValidExpirationDate(item.expiration)) {
        return 'unknown';
    }

    return statusFor(item, today);
}

export function estimateExpirationDate(
    today: string,
    days: number
): string {
    if (!isValidExpirationDate(today) ||
        !Number.isInteger(days) ||
        days < 1 || days > 365) {
        throw new Error('Invalid expiration estimate.');
    }

    const date = new Date(today + 'T00:00:00Z');
    date.setUTCDate(date.getUTCDate() + days);

    return date.toISOString().slice(0, 10);
}

export const validEmail=(email:string)=>/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
export const validPassword=(password:string)=>password.length>=8&&/[A-Z]/.test(password)&&/\d/.test(password);
export type Filters={cuisine:string;maxTime:number;diet:string;allergy:string;equipment:string;prioritize:boolean;selected:string[]};
export function activeInventory(items:InventoryItem[],today=new Date().toISOString().slice(0,10)){return items.filter(i=>i.status==='active'&&i.quantity>0&&!i.expiration||i.status==='active'&&i.quantity>0&&daysUntil(i.expiration!,today)>=0)}
export function buildRecipeGenerationPayload(items:InventoryItem[],settings:HouseholdSettings,selected:string[]=[],cuisine='',today=new Date().toISOString().slice(0,10)){const inventory=items.filter(i=>i.status==='active'&&i.quantity>0).map(i=>({...i,daysUntilExpiration:i.expiration?daysUntil(i.expiration,today):null,usable:!i.expiration||daysUntil(i.expiration,today)>=0}));const usable=inventory.filter(i=>i.usable);const selectedIngredients=selected.filter(name=>usable.some(i=>normalize(i.name)===normalize(name)));return {selectedIngredients,inventory,preferences:{dietaryRestrictions:settings.dietary,allergies:settings.allergies,preferredCuisine:cuisine,maximumCookingTime:settings.maxTime,availableEquipment:settings.equipment}}}
export const imageForCuisine=(cuisine:string)=>({Italian:'https://images.unsplash.com/photo-1473093295043-cdd812d0e601?auto=format&fit=crop&w=1200&q=80',Indian:'https://images.unsplash.com/photo-1601050690597-df0568f70950?auto=format&fit=crop&w=1200&q=80',Mexican:'https://images.unsplash.com/photo-1565299585323-38d6b0865b47?auto=format&fit=crop&w=1200&q=80',Japanese:'https://images.unsplash.com/photo-1569718212165-3a8278d5f624?auto=format&fit=crop&w=1200&q=80',Mediterranean:'https://images.unsplash.com/photo-1512621776951-a57141f2eefd?auto=format&fit=crop&w=1200&q=80',American:'https://images.unsplash.com/photo-1525351484163-7529414344d8?auto=format&fit=crop&w=1200&q=80'}[cuisine]||'https://images.unsplash.com/photo-1547592180-85f173990554?auto=format&fit=crop&w=1200&q=80');
export function validateGeneratedRecipes(value:any){const recipes=Array.isArray(value)?value:Array.isArray(value?.recipes)?value.recipes:null;if(!recipes||recipes.length<1)return null;const normalized=recipes.map((r:any,index:number)=>{const title=typeof r?.title==='string'?r.title.trim():typeof r?.name==='string'?r.name.trim():'';const cuisine=String(r?.cuisine||'');const ingredients=Array.isArray(r?.ingredients)?r.ingredients.map((i:any)=>typeof i==='string'?{name:i,amount:'As needed'}:{name:String(i?.name||''),amount:String(i?.amount||'As needed')}).filter((i:any)=>i.name):[];const instructions=Array.isArray(r?.instructions)?r.instructions.map(String).filter(Boolean):[];const prep=Number(r?.preparationTime??r?.prepTime);const cook=Number(r?.cookingTime??r?.cookTime);const missing=r?.missingIngredients??r?.missing;const expiring=r?.expiringIngredients??r?.expiringUsed;return {id:String(r?.id||`catalog-${Date.now()}-${index}`),name:title,image:String(r?.image||r?.source?.imageUrl||''),description:String(r?.description||''),cuisine,time:Number(r?.time)||((Number.isFinite(prep)?prep:0)+(Number.isFinite(cook)?cook:0)),prepTime:Number.isFinite(prep)?prep:undefined,cookTime:Number.isFinite(cook)?cook:undefined,servings:Number(r?.servings),difficulty:String(r?.difficulty||'Not specified'),ingredients,optionalIngredients:Array.isArray(r?.optionalIngredients)?r.optionalIngredients:[],equipment:Array.isArray(r?.equipment)?r.equipment.map(String):[],dietary:Array.isArray(r?.dietary)?r.dietary.map(String):[],allergies:Array.isArray(r?.allergies)?r.allergies.map(String):[],instructions,notes:String(r?.preparationNotes||r?.notes||''),missing:Array.isArray(missing)?missing.map(String):[],availableIngredients:Array.isArray(r?.availableIngredients)?r.availableIngredients.map(String):[],expiringUsed:Array.isArray(expiring)?expiring.map(String):[],source:r?.source};});const validRecipes = normalized.filter((r:any)=>r.name&&r.image&&r.cuisine&&r.ingredients.length&&Number.isFinite(r.servings)&&r.servings>0&&r.difficulty&&Number.isFinite(r.time)&&r.time>0&&r.instructions.length>=4&&Array.isArray(r.missing)&&Array.isArray(r.availableIngredients)&&Array.isArray(r.expiringUsed));return validRecipes.length ? validRecipes : null}
export function recommend(all:Recipe[],items:InventoryItem[],filters:Filters,settings:HouseholdSettings,today=new Date().toISOString().slice(0,10)){const active=activeInventory(items,today);const selected=new Set((filters.selected.length?filters.selected:active.map(i=>ingredientName(i))).map(normalize));const available=new Set(active.map(i=>normalize(ingredientName(i))));const allergies=[...settings.allergies,...(filters.allergy?[filters.allergy]:[])].map(normalize);const diets=filters.diet?[filters.diet]:settings.dietary;return all.filter(r=>r.time<=Math.min(filters.maxTime,settings.maxTime)).filter(r=>!filters.cuisine||r.cuisine===filters.cuisine).filter(r=>diets.every(d=>r.dietary.map(normalize).includes(normalize(d)))).filter(r=>!allergies.some(a=>r.allergies.map(normalize).includes(a)||r.ingredients.some(i=>normalize(ingredientName(i)).includes(a)||a.includes(normalize(ingredientName(i)))))).filter(r=>!filters.equipment||r.equipment.includes(filters.equipment)).map(r=>{const missing=r.ingredients.filter(i=>!selected.has(normalize(ingredientName(i)))&&!available.has(normalize(ingredientName(i)))).map(i=>ingredientName(i));const matched=r.ingredients.length-missing.length;const expiringUsed=active.filter(i=>i.expiration&&daysUntil(i.expiration,today)<=2&&r.ingredients.some(x=>normalize(ingredientName(x))===normalize(ingredientName(i)))).sort((a,b)=>daysUntil(a.expiration!,today)-daysUntil(b.expiration!,today)).map(i=>ingredientName(i));const hasSelected=r.ingredients.filter(i=>selected.has(normalize(ingredientName(i)))).length;const score=(matched/r.ingredients.length)+(hasSelected*.12)+(filters.prioritize&&expiringUsed.length?.25:0)+(settings.cuisines.includes(r.cuisine)?.08:0);const availableIngredients=r.ingredients.filter(i=>active.some(item=>normalize(item.name)===normalize(ingredientName(i)))).map(i=>ingredientName(i));return {...r,missing,availableIngredients,matched,score,expiringUsed};}).filter(r=>r.matched>0).sort((a,b)=>b.score-a.score||a.time-b.time)}
export function toggleSavedRecipe(recipes:Recipe[], id:string){return recipes.map(recipe=>recipe.id===id?{...recipe,saved:!recipe.saved}:recipe)}
