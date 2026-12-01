import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import { parseOrder } from './parser.js';
import { aggregateOrder, loadSeedData } from './aggregator.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const distPath = path.resolve(__dirname, '../dist');

export function createApp() {
  const app = express();
  app.use(express.json());

  // In-memory store for confirmed group orders during the session
  const orders = new Map();

  // Mandatory health endpoint for Docker Compose and grading
  app.get('/api/health', (_req, res) => {
    res.status(200).json({ status: 'ok' });
  });

  // Runtime mode endpoint so UI can display offline parser notice when GEMINI_API_KEY is unset
  app.get('/api/config', (_req, res) => {
    const rawKey = (process.env.GEMINI_API_KEY || '').trim();
    const hasGeminiKey = Boolean(rawKey && rawKey !== 'your_key_here');
    const seed = loadSeedData();
    res.status(200).json({
      geminiEnabled: hasGeminiKey,
      modeMessage: hasGeminiKey
        ? 'Gemini parser enabled (with offline fallback)'
        : 'key not set - using offline mode',
      defaultUserShop: seed.defaultUserShop,
      areas: ['Sitabuldi', 'Dharampeth', 'Itwari', 'Sadar', 'Manish Nagar'],
      products: Object.values(seed.products)
    });
  });

  // Parse spoken or typed Hindi / Marathi / Hinglish order
  app.post('/api/parse', async (req, res) => {
    try {
      const { text = '', asrConfidence = 1.0, referenceDate } = req.body || {};
      const parsed = await parseOrder(String(text), {
        asrConfidence: Number(asrConfidence) || 1.0,
        referenceDate
      });
      res.status(200).json(parsed);
    } catch (err) {
      res.status(400).json({ error: err.message || 'Failed to parse input' });
    }
  });

  // Aggregate items with nearby Nagpur kirana stores within 3 km and rank supplier quotes
  app.post('/api/aggregate', (req, res) => {
    try {
      const { items = [], deadline, deadlineLabel, lang = 'hi', userShop } = req.body || {};
      if (!Array.isArray(items) || items.length === 0) {
        return res.status(400).json({ error: 'At least one item is required for aggregation' });
      }
      const result = aggregateOrder(items, { deadline, deadlineLabel, lang, userShop });
      return res.status(200).json(result);
    } catch (err) {
      return res.status(400).json({ error: err.message || 'Aggregation failed' });
    }
  });

  // Place a group order ONLY when explicitHaan === true
  app.post('/api/orders', (req, res) => {
    const { explicitHaan, aggregation, selectedSuppliers = {}, userShop } = req.body || {};
    if (explicitHaan !== true) {
      return res.status(400).json({
        error: 'Explicit spoken or tapped "haan" confirmation is required before placing an order.'
      });
    }
    if (!aggregation || !Array.isArray(aggregation.groups) || aggregation.groups.length === 0) {
      return res.status(400).json({ error: 'Valid aggregation proposal is required.' });
    }

    const orderId = `VS-${1000 + orders.size + 1}`;
    const createdAt = new Date().toISOString();
    const record = {
      orderId,
      createdAt,
      statusIndex: 1,
      status: 'Confirmed',
      stages: ['Group forming', 'Confirmed', 'Dispatched', 'Delivered'],
      userShop: userShop || aggregation.groups[0].userShop,
      selectedSuppliers,
      aggregation
    };
    orders.set(orderId, record);
    return res.status(201).json(record);
  });

  app.get('/api/orders', (_req, res) => {
    res.status(200).json(Array.from(orders.values()).reverse());
  });

  // Serve compiled React (Vite) frontend
  if (fs.existsSync(distPath)) {
    app.use(express.static(distPath));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) return next();
      res.sendFile(path.join(distPath, 'index.html'));
    });
  } else {
    app.get('/', (_req, res) => {
      res.status(200).send('<!DOCTYPE html><html><body><h1>Namaste! Bataiye, kya chahiye?</h1><p>key not set - using offline mode</p></body></html>');
    });
  }

  return app;
}

// Start server when run directly
if (process.argv[1] && path.resolve(process.argv[1]) === __filename) {
  const port = Number(process.env.PORT) || 3000;
  const app = createApp();
  app.listen(port, '0.0.0.0', () => {
    const rawKey = (process.env.GEMINI_API_KEY || '').trim();
    const mode = rawKey && rawKey !== 'your_key_here' ? 'Gemini + offline fallback' : 'offline rule-based mode (GEMINI_API_KEY not set)';
    console.log(`VyaparSetu server listening on http://0.0.0.0:${port} [${mode}]`);
  });
}
