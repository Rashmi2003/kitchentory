import express from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'node:path';
import { databaseStatus, getDatabaseRecipes } from './recipe-database.mjs';
import { registerUser } from './auth-database.mjs';

const app = express();
app.use(express.json({ limit: '1mb' }));
let requestNumber = 0;

app.get('/health', (req, res) => res.json({ status: 'ok' }));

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

app.post('/api/auth/recovery', (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';

  if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(email)) {
    return res.status(400).json({ success: false, error: 'Enter a valid email address.' });
  }

  // Keep the response identical for registered and unregistered addresses
  // so this endpoint does not reveal which email addresses have accounts.
  return res.json({
    success: true,
    message: 'If an account exists for this email, recovery instructions would be sent. Email delivery is not configured yet, so contact the application administrator to reset your password.'
  });
});

app.get('/api/recipes/status', (req, res) => {
  const status = databaseStatus();
  res.status(status.available ? 200 : 503).json(status.available ? status : { error: 'database_unavailable', message: 'Recipe database unavailable.' });
});

app.post(['/api/recipes/recommendations', '/api/generate-recipes'], (req, res) => {
  requestNumber += 1;
  const inventory = Array.isArray(req.body?.inventory) ? req.body.inventory : [];
  const selectedIngredients = Array.isArray(req.body?.selectedIngredients) ? req.body.selectedIngredients : [];
  const result = getDatabaseRecipes({ inventory, selectedIngredients, preferences: req.body?.preferences || {} });
  if (result.error) return res.status(503).json({ error: result.error, message: 'Recipe database unavailable.' });
  console.log(`[recipe-database] request=${requestNumber} inventory=${inventory.length} selected=${selectedIngredients.length} results=${result.recipes.length}`);
  return res.json({ source: 'sqlite', recipes: result.recipes, notice: result.recipes.length ? 'Kitchentory recipe database recommendations.' : 'No matching recipes found for these ingredients and filters.' });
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
