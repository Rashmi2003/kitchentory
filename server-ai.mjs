import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'node:path';
import * as webpush from 'web-push';
import { createManualRecipe, databaseStatus, deleteManualRecipe, getDatabaseRecipes, getManualRecipes, updateManualRecipe } from './recipe-database.mjs';
import { registerUser, authenticateUser, createPasswordResetToken, resetUserPassword } from './auth-database.mjs';
import { createHousehold, getHouseholdsForOwner, updateHouseholdMembers, deleteHousehold, updateHouseholdPreferences, createHouseholdInvitation, getHouseholdInvitations, getHouseholdInvitationByToken, acceptHouseholdInvitation, savePushSubscription, getPushSubscriptions, removePushSubscription } from './household-database.mjs';
import { getExternalRecommendations } from './external-recipe-api.mjs';
try { process.loadEnvFile?.(); } catch { /* .env is optional in deployments without push configured */ }

const app = express();
app.use(express.json({ limit: '4mb' }));
let requestNumber = 0;
const vapidPublicKey = process.env.VAPID_PUBLIC_KEY || '';
const vapidPrivateKey = process.env.VAPID_PRIVATE_KEY || '';
const pushConfigured = Boolean(vapidPublicKey && vapidPrivateKey && process.env.VAPID_SUBJECT);
if (pushConfigured) webpush.setVapidDetails(process.env.VAPID_SUBJECT, vapidPublicKey, vapidPrivateKey);

const errorCode = (message) => String(message || 'Request failed')
  .toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '') || 'api_error';
const safeRequestPath = (value) => String(value || '').replace(/(\/invitations\/)[^/]+/g, '$1[redacted]').split('?')[0];

// Keep all API errors machine-readable while preserving readable messages for
// the UI, including errors returned by older route handlers.
app.use((req, res, next) => {
  if (req.path.startsWith('/api')) {
    const json = res.json.bind(res);
    res.json = (body) => {
      if (res.statusCode >= 400) {
        const message = body?.message || (body?.error && !/^[a-z0-9_]+$/.test(String(body.error)) ? body.error : null) || 'Request failed.';
        return json({ error: String(message), code: body?.code || (body?.error && /^[a-z0-9_]+$/.test(String(body.error)) ? body.error : errorCode(message)) });
      }
      return json(body);
    };
  }
  next();
});

app.use((req, res, next) => {
  if (!req.path.startsWith('/api')) return next();
  res.on('finish', () => console.info(`[api] ${req.method} ${safeRequestPath(req.originalUrl)} -> ${res.statusCode}`));
  next();
});

app.get(['/health', '/api/health'], (req, res) => res.json({ status: 'ok' }));

app.get('/api/push/vapid-public-key', (req, res) => {
  if (!pushConfigured) return res.status(503).json({ error: 'Push notifications are not configured on this server.', code: 'push_not_configured' });
  return res.json({ publicKey: vapidPublicKey });
});

app.post('/api/push/subscribe', (req, res) => {
  if (!pushConfigured) return res.status(503).json({ error: 'Push notifications are not configured on this server.', code: 'push_not_configured' });
  const result = savePushSubscription({ householdId: Number(req.body?.householdId), userId: Number(req.body?.userId), subscription: req.body?.subscription });
  if (!result.success) return res.status(400).json({ error: result.error, code: 'invalid_push_subscription' });
  return res.json(result);
});

app.post('/api/push/notify-expiring', async (req, res) => {
  if (!pushConfigured) return res.status(503).json({ error: 'Push notifications are not configured on this server.', code: 'push_not_configured' });
  const householdId = Number(req.body?.householdId);
  const products = Array.isArray(req.body?.products) ? req.body.products : [];
  const expiring = products.filter(product => product?.name && product?.expirationDate && Number(product.daysUntilExpiration) >= 0 && Number(product.daysUntilExpiration) <= 2);
  if (!Number.isInteger(householdId) || !expiring.length) return res.json({ success: true, sent: 0 });
  const notification = JSON.stringify({ title: 'Kitchentory expiration alert', body: expiring.map(product => `${product.name} expires ${product.expirationDate} (${product.daysUntilExpiration === 0 ? 'today' : `${product.daysUntilExpiration} days left`})`).join('; '), url: '/' });
  let sent = 0;
  for (const row of getPushSubscriptions(householdId)) {
    try { await webpush.sendNotification(JSON.parse(row.subscriptionJson), notification); sent += 1; }
    catch (error) { if (error?.statusCode === 404 || error?.statusCode === 410) removePushSubscription(row.endpoint); }
  }
  return res.json({ success: true, sent });
});

app.post('/api/push/notify-discarded', async (req, res) => {
  if (!pushConfigured) return res.status(503).json({ error: 'Push notifications are not configured on this server.', code: 'push_not_configured' });
  const householdId = Number(req.body?.householdId);
  const products = Array.isArray(req.body?.products) ? req.body.products : [];
  if (!Number.isInteger(householdId) || !products.length) return res.json({ success: true, sent: 0 });
  const notification = JSON.stringify({ title: 'Kitchentory inventory update', body: products.map(product => `${product.name} expired on ${product.expirationDate} and was removed from active inventory.`).join(' '), url: '/?inventory=discarded' });
  let sent = 0;
  for (const row of getPushSubscriptions(householdId)) {
    try { await webpush.sendNotification(JSON.parse(row.subscriptionJson), notification); sent += 1; }
    catch (error) { if (error?.statusCode === 404 || error?.statusCode === 410) removePushSubscription(row.endpoint); }
  }
  return res.json({ success: true, sent });
});

app.post('/api/auth/register', (req, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';

  if (!name || !email || !password) {
    return res.status(400).json({ success: false, error: 'Please complete all fields.' });
  }

  if (name.length > 100) {
    return res.status(400).json({ success: false, error: 'Name must be 100 characters or fewer.' });
  }

  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ success: false, error: 'Enter a valid email address.' });
  }

  if (password.length < 8 || !/[A-Z]/.test(password) || !/\d/.test(password)) {
    return res.status(400).json({ success: false, error: 'Password must be at least 8 characters and include an uppercase letter and a number.' });
  }

  try {
    const result = registerUser({ name, email, password });
    if (!result.success) {
      return res.status(409).json(result);
    }
    return res.status(201).json({
      success: true,
      message: 'Your account was created successfully.',
      user: result.user
    });
  } catch (error) {
    console.error('[auth] registration failed:', error);
    return res.status(500).json({ success: false, error: 'Unable to create your account right now.' });
  }
});

app.post('/api/auth/login', (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !password) {
    return res.status(400).json({ success: false, error: 'Enter a valid email and password.' });
  }
  const result = authenticateUser({ email, password });
  if (!result.success) return res.status(401).json({ success: false, error: 'Email or password is incorrect.' });
  return res.json({ success: true, user: result.user });
});

app.post('/api/auth/recovery', (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ success: false, error: 'Enter a valid email address.' });
  }
  const token = createPasswordResetToken(email);
  const response = {
    success: true,
    message: 'If an account exists for this email, a password reset link has been created. Check your email if delivery is configured.'
  };
  // Local development only: expose a test link because SMTP delivery is not configured.
  if (token && process.env.NODE_ENV !== 'production') {
    response.resetUrl = '/?resetToken=' + token;
  }
  return res.json(response);
});

app.post('/api/auth/reset-password', (req, res) => {
  const token = typeof req.body?.token === 'string' ? req.body.token : '';
  const password = typeof req.body?.password === 'string' ? req.body.password : '';
  if (password.length < 8 || !/[A-Z]/.test(password) || !/\d/.test(password)) {
    return res.status(400).json({ success: false, error: 'Password must be at least 8 characters and include an uppercase letter and a number.' });
  }
  const result = resetUserPassword({ token, password });
  if (!result.success) return res.status(400).json(result);
  return res.json({ success: true, message: 'Your password has been reset. You can now log in with your new password.' });
});

app.get('/api/households', (req, res) => {
  const ownerUserId = Number(req.query.ownerUserId);
  if (!Number.isInteger(ownerUserId)) return res.status(400).json({ success: false, error: 'A valid owner account is required.' });
  try {
    return res.json({ success: true, households: getHouseholdsForOwner(ownerUserId) });
  } catch (error) {
    console.error('[household] lookup failed:', error);
    return res.status(500).json({ success: false, error: 'Unable to load households.' });
  }
});

app.put('/api/households/:id/preferences', (req, res) => {
  const householdId = Number(req.params.id);
  const ownerUserId = Number(req.body?.ownerUserId);
  if (!Number.isInteger(householdId) || !Number.isInteger(ownerUserId)) {
    return res.status(400).json({ success: false, error: 'A valid household and owner are required.' });
  }
  try {
    const result = updateHouseholdPreferences({
      householdId,
      ownerUserId,
      dietary: req.body?.dietary,
      allergies: req.body?.allergies
    });
    if (!result.success) return res.status(404).json(result);
    return res.json(result);
  } catch (error) {
    console.error('[household] preference update failed:', error);
    return res.status(500).json({ success: false, error: 'Unable to save household preferences.' });
  }
});

app.delete('/api/households/:id', (req, res) => {
  const householdId = Number(req.params.id);
  const ownerUserId = Number(req.body?.ownerUserId);
  if (!Number.isInteger(householdId) || !Number.isInteger(ownerUserId)) {
    return res.status(400).json({ success: false, error: 'A valid household and owner are required.' });
  }
  try {
    const result = deleteHousehold({ householdId, ownerUserId });
    if (!result.success) return res.status(404).json(result);
    return res.json({ success: true, message: 'Household deleted.', householdId });
  } catch (error) {
    console.error('[household] deletion failed:', error);
    return res.status(500).json({ success: false, error: 'Unable to delete household.' });
  }
});

app.get('/api/households/:id/invitations', (req, res) => {
  const householdId = Number(req.params.id), ownerUserId = Number(req.query.ownerUserId);
  if (!Number.isInteger(householdId) || !Number.isInteger(ownerUserId)) return res.status(400).json({ success: false, error: 'A valid household and owner are required.' });
  try { return res.json({ success: true, invitations: getHouseholdInvitations({ householdId, ownerUserId }) }); }
  catch (error) { console.error('[household] invitation lookup failed:', error); return res.status(500).json({ success: false, error: 'Unable to load invitations.' }); }
});


app.get('/api/invitations/:token', (req, res) => {
  try {
    const result = getHouseholdInvitationByToken(req.params.token);
    if (!result.success) return res.status(404).json(result);
    const invitation = result.invitation;
    if (invitation.status === 'pending' && new Date(invitation.expiresAt).getTime() <= Date.now()) {
      return res.json({ success: true, invitation: { ...invitation, status: 'expired' } });
    }
    return res.json({ success: true, invitation });
  } catch (error) {
    console.error('[household] invitation lookup failed:', error);
    return res.status(500).json({ success: false, error: 'Unable to load this invitation.' });
  }
});

app.post('/api/invitations/:token/accept', (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email : '';
  const name = typeof req.body?.name === 'string' ? req.body.name : '';
  let now = new Date();
  // Controlled clock is available only in local development for TC-18.
  if (process.env.NODE_ENV !== 'production' && typeof req.body?.testDate === 'string') {
    const testDate = new Date(req.body.testDate);
    if (Number.isNaN(testDate.getTime())) return res.status(400).json({ success: false, error: 'Invalid test date.' });
    now = testDate;
  }
  try {
    const result = acceptHouseholdInvitation({ token: req.params.token, email, name, now });
    if (!result.success) return res.status(400).json(result);
    return res.json({ success: true, message: result.alreadyMember ? 'You are already a member of this household.' : 'Invitation accepted. You have been added to the household.', household: result.household });
  } catch (error) {
    console.error('[household] invitation acceptance failed:', error);
    return res.status(500).json({ success: false, error: 'Unable to accept this invitation.' });
  }
});

app.post('/api/households/:id/invitations', (req, res) => {
  const householdId = Number(req.params.id), ownerUserId = Number(req.body?.ownerUserId);
  const method = typeof req.body?.method === 'string' ? req.body.method : '';
  const email = typeof req.body?.email === 'string' ? req.body.email : '';
  const phone = typeof req.body?.phone === 'string' ? req.body.phone : '';
  if (!Number.isInteger(householdId) || !Number.isInteger(ownerUserId)) return res.status(400).json({ success: false, error: 'A valid household and owner are required.' });
  try {
    const result = createHouseholdInvitation({ householdId, ownerUserId, method, email, phone });
    if (!result.success) return res.status(400).json(result);
    const invitation = result.invitation;
    const origin = req.get('origin') || `${req.protocol}://${req.get('host')}`;
    invitation.url = `${origin}/invite/${invitation.token}`;
    const messages = {
      email: 'Invitation record created. Email delivery is not configured in this environment.',
      phone: 'Phone invitation record created. SMS delivery is not configured in this environment.',
      link: 'Unique household invitation link generated.',
      code: 'Unique household invitation code generated.'
    };
    return res.status(201).json({ success: true, message: messages[method], invitation });
  } catch (error) { console.error('[household] invitation creation failed:', error); return res.status(500).json({ success: false, error: 'Unable to create the invitation.' }); }
});

app.put('/api/households/:id/members', (req, res) => {
  const householdId = Number(req.params.id);
  const ownerUserId = Number(req.body?.ownerUserId);
  const memberNames = Array.isArray(req.body?.memberNames) ? req.body.memberNames : [];
  const memberEmails = Array.isArray(req.body?.memberEmails) ? req.body.memberEmails : [];
  if (!Number.isInteger(householdId) || !Number.isInteger(ownerUserId)) {
    return res.status(400).json({ success: false, error: 'A valid household and owner are required.' });
  }
  try {
    const result = updateHouseholdMembers({ householdId, ownerUserId, memberNames });
    if (!result.success) return res.status(400).json(result);
    return res.json({ success: true, message: 'Household members updated.', household: result.household });
  } catch (error) {
    console.error('[household] member update failed:', error);
    return res.status(500).json({ success: false, error: 'Unable to update household members.' });
  }
});

app.post('/api/households', (req, res) => {
  const name = typeof req.body?.name === 'string' ? req.body.name.trim() : '';
  const ownerUserId = Number(req.body?.ownerUserId);
  const ownerName = typeof req.body?.ownerName === 'string' ? req.body.ownerName.trim() : '';
  const ownerEmail = typeof req.body?.ownerEmail === 'string' ? req.body.ownerEmail.trim() : '';
  const memberCount = Number(req.body?.memberCount);
  const memberNames = Array.isArray(req.body?.memberNames) ? req.body.memberNames : [];
  const memberEmails = Array.isArray(req.body?.memberEmails) ? req.body.memberEmails : [];

  if (!name || name.length > 100) {
    return res.status(400).json({ success: false, error: 'Enter a household name (100 characters or fewer).' });
  }
  if (!Number.isInteger(memberCount) || memberCount < 1 || memberCount !== memberNames.length || memberCount !== memberEmails.length) {
    return res.status(400).json({ success: false, error: 'Member count must match the number of member names.' });
  }
  if (!Number.isInteger(ownerUserId) || !ownerName || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(ownerEmail)) {
    return res.status(400).json({ success: false, error: 'Valid signed-in owner information is required.' });
  }

  try {
    const result = createHousehold({ name, ownerUserId, ownerName, ownerEmail, memberNames, memberEmails });
    if (!result.success) return res.status(409).json(result);
    return res.status(201).json({ success: true, message: 'Your household was created successfully.', household: result.household });
  } catch (error) {
    console.error('[household] creation failed:', error);
    return res.status(500).json({ success: false, error: 'Unable to create your household right now.' });
  }
});

app.get('/api/recipes/status', (req, res) => {
  const status = databaseStatus();
  res.status(status.available ? 200 : 503).json(status.available ? status : { error: 'database_unavailable', message: 'Recipe database unavailable.' });
});

app.get('/api/recipes/manual', (req, res) => res.json({ recipes: getManualRecipes() }));

app.post('/api/recipes/manual', (req, res) => {
  const title = String(req.body?.title || '').trim();
  const ingredients = Array.isArray(req.body?.ingredients) ? req.body.ingredients.map(String).map(value => value.trim()).filter(Boolean) : [];
  const instructions = Array.isArray(req.body?.instructions) ? req.body.instructions.map(String).map(value => value.trim()).filter(Boolean) : [];
  const dietary = Array.isArray(req.body?.dietary) ? req.body.dietary.map(String).map(value => value.trim()).filter(Boolean) : [];
  const allergens = Array.isArray(req.body?.allergens) ? req.body.allergens.map(String).map(value => value.trim()).filter(Boolean) : [];
  const equipment = Array.isArray(req.body?.equipment) ? req.body.equipment.map(String).map(value => value.trim()).filter(Boolean) : [];
  const image = typeof req.body?.image === 'string' && req.body.image.startsWith('data:image/') ? req.body.image : '';
  if (!title) return res.status(400).json({ error: 'title_required', message: 'Recipe title is missing.' });
  if (!instructions.length) return res.status(400).json({ error: 'instructions_required', message: 'Add at least one instruction before saving.' });
  try { return res.status(201).json({ recipe: createManualRecipe({ title, ingredients, instructions, dietary, allergens, equipment, image }) }); } catch { return res.status(503).json({ error: 'database_unavailable', message: 'Recipe database unavailable.' }); }
});

app.put('/api/recipes/manual/:id', (req, res) => {
  const title = String(req.body?.title || '').trim();
  const ingredients = Array.isArray(req.body?.ingredients) ? req.body.ingredients.map(String).map(value => value.trim()).filter(Boolean) : [];
  const instructions = Array.isArray(req.body?.instructions) ? req.body.instructions.map(String).map(value => value.trim()).filter(Boolean) : [];
  const dietary = Array.isArray(req.body?.dietary) ? req.body.dietary.map(String).map(value => value.trim()).filter(Boolean) : [];
  const allergens = Array.isArray(req.body?.allergens) ? req.body.allergens.map(String).map(value => value.trim()).filter(Boolean) : [];
  const equipment = Array.isArray(req.body?.equipment) ? req.body.equipment.map(String).map(value => value.trim()).filter(Boolean) : [];
  const image = typeof req.body?.image === 'string' && req.body.image.startsWith('data:image/') ? req.body.image : undefined;
  if (!title) return res.status(400).json({ error: 'Recipe title is missing.', code: 'title_required' });
  if (!instructions.length) return res.status(400).json({ error: 'Add at least one instruction before saving.', code: 'instructions_required' });
  try {
    const recipe = updateManualRecipe({ id: req.params.id, title, ingredients, instructions, dietary, allergens, equipment, image });
    if (!recipe) return res.status(404).json({ error: 'Manual recipe not found.', code: 'manual_recipe_not_found' });
    return res.json({ recipe });
  } catch { return res.status(503).json({ error: 'Recipe database unavailable.', code: 'database_unavailable' }); }
});

app.delete('/api/recipes/manual/:id', (req, res) => {
  try { return res.json({ deleted: deleteManualRecipe(req.params.id) }); } catch { return res.status(503).json({ error: 'database_unavailable', message: 'Recipe database unavailable.' }); }
});

app.post(
    ['/api/recipes/recommendations', '/api/generate-recipes'],
    async (req, res) => {

        requestNumber += 1;

        const inventory = Array.isArray(req.body?.inventory)
            ? req.body.inventory
            : [];

        const selectedIngredients = Array.isArray(
            req.body?.selectedIngredients
        ) ? req.body.selectedIngredients : [];

        const payload = {
            inventory,
            selectedIngredients,
            preferences: req.body?.preferences || {}
        };

        // Try external recipe API first.
        if (process.env.SPOONACULAR_API_KEY) {
            try {
                const externalRecipes =
                    await getExternalRecommendations(payload);

                if (externalRecipes.length > 0) {
                    return res.json({
                        source: 'spoonacular',
                        recipes: externalRecipes,
                        notice: 'External recipe recommendations.'
                    });
                }
            } catch {
                console.warn(
                    '[recipe-api] External provider unavailable. Using SQLite fallback.'
                );
            }
        }

        // Use SQLite as a fallback.
        const result = getDatabaseRecipes(payload);

        if (result.error) {
            return res.status(503).json({
                error: result.error,
                message: 'Recipe database unavailable.'
            });
        }

        console.log(
            `[recipe-database] request=${requestNumber} ` +
            `inventory=${inventory.length} ` +
            `selected=${selectedIngredients.length} ` +
            `results=${result.recipes.length}`
        );

        return res.json({
            source: 'sqlite',
            recipes: result.recipes,
            notice: result.recipes.length
                ? 'Kitchentory recipe database recommendations.'
                : 'No matching recipes found for these ingredients and filters.'
        });
    }
);

// API misses must never fall through to the SPA HTML document.
app.use('/api', (req, res) => res.status(404).json({ error: 'API endpoint not found.', code: 'api_not_found' }));

// Ensure unexpected API failures are JSON as well.
app.use((error, req, res, next) => {
  if (!req.path.startsWith('/api')) return next(error);
  console.error(`[api] ${req.method} ${safeRequestPath(req.originalUrl)} failed: ${error?.message || 'unknown error'}`);
  return res.status(500).json({ error: 'The API request could not be completed.', code: 'api_internal_error' });
});

if (process.env.NODE_ENV === 'production') {
  app.use(express.static(path.resolve('dist')));
  app.use((req, res) => res.sendFile(path.resolve('dist/index.html')));
} else {
  const vite = await createViteServer({ server: { middlewareMode: true, hmr: false }, appType: 'spa' });
  app.use(vite.middlewares);
}
const port = process.env.PORT || 5173;
app.listen(port, () => console.log(`Kitchentory catalog server listening on http://localhost:${port}`));
