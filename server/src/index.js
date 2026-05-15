// ── Corporate proxy SSL bypass ────────────────────────────────────────────────
// Cognizant's network performs TLS inspection (MITM) with its own CA certificate.
// Node.js rejects these because the corporate CA is not in its trust store.
// Setting this env flag BEFORE any require() ensures ALL outbound HTTPS calls
// (GitHub API, Anthropic API, etc.) succeed through the corporate proxy.
process.env.NODE_TLS_REJECT_UNAUTHORIZED = '0';
// ─────────────────────────────────────────────────────────────────────────────

const express = require('express');
const cors = require('cors');
const http = require('http');
const { WebSocketServer } = require('ws');
const path = require('path');
const crawlerRoutes = require('./routes/crawler');
const analysisRoutes = require('./routes/analysis');
const testGenRoutes = require('./routes/testgen');
const playwrightRoutes = require('./routes/playwright');
const maskingRoutes    = require('./routes/dataMasking');
const githubRoutes     = require('./routes/github');
const mobileRoutes     = require('./routes/mobile');

// Prevent Playwright / async errors from killing the process
process.on('uncaughtException', (err) => {
  console.error('[Server] Uncaught exception (process kept alive):', err.message);
});
process.on('unhandledRejection', (reason) => {
  console.error('[Server] Unhandled rejection (process kept alive):', reason?.message || reason);
});

const app = express();
const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

app.use(cors());
app.use(express.json({ limit: '50mb' }));

// Serve static files from React build — no-cache so browser always gets the latest bundle
const distPath = path.join(__dirname, '../../client/dist');
app.use(express.static(distPath, {
  setHeaders(res, filePath) {
    // HTML: never cache (so new hashed assets are discovered)
    if (filePath.endsWith('.html')) {
      res.setHeader('Cache-Control', 'no-store');
    } else if (/\.(js|css)$/.test(filePath)) {
      // Hashed assets: cache for 1 year in production; for dev force revalidation
      res.setHeader('Cache-Control', 'no-cache');  // revalidate every request
    }
  },
}));

// Store active WebSocket connections
const wsClients = new Map();

wss.on('connection', (ws) => {
  const clientId = Date.now().toString();
  wsClients.set(clientId, ws);

  try { ws.send(JSON.stringify({ type: 'connected', clientId })); } catch {}

  ws.on('close', () => wsClients.delete(clientId));
  ws.on('error', () => wsClients.delete(clientId));
});

// Make wsClients available to routes
app.set('wsClients', wsClients);

// API routes
app.use('/api/crawler', crawlerRoutes);
app.use('/api/analysis', analysisRoutes);
app.use('/api/testgen', testGenRoutes);
app.use('/api/playwright', playwrightRoutes);
app.use('/api/masking',    maskingRoutes);
app.use('/api/github',     githubRoutes);
app.use('/api/mobile',     mobileRoutes);

// Health check
app.get('/api/health', (req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// Solution Architecture slide — view in browser or download
const SLIDE_PATH = path.join(__dirname, 'assets', 'solution-architecture.html');
app.get('/api/slide/view',     (_req, res) => res.sendFile(SLIDE_PATH));
app.get('/api/slide/download', (_req, res) => res.download(SLIDE_PATH, 'RE-Agent-Solution-Architecture.html'));

// Catch-all: serve React app in production, 404 in dev
app.get('*', (req, res) => {
  const fs = require('fs');
  const indexPath = path.join(distPath, 'index.html');
  if (fs.existsSync(indexPath)) {
    res.sendFile(indexPath);
  } else {
    res.status(404).json({ error: 'Not found' });
  }
});

const PORT = process.env.PORT || 4001;
server.listen(PORT, () => {
  console.log(`[Server] Reverse Engineering Agent running on port ${PORT}`);
});

server.on('error', (err) => {
  console.error('[Server] Listen error:', err.message);
});
