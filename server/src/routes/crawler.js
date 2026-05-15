const express = require('express');
const router = express.Router();
const CrawlerAgent = require('../agents/crawlerAgent');
const NetworkAgent = require('../agents/networkAgent');

// In-memory store for crawl sessions
const crawlSessions = new Map();

// Start a new crawl (CrawlerAgent + NetworkAgent in parallel)
router.post('/start', async (req, res) => {
  const { url, options = {} } = req.body;

  if (!url) {
    return res.status(400).json({ error: 'URL is required' });
  }

  try {
    new URL(url);
  } catch {
    return res.status(400).json({ error: 'Invalid URL format' });
  }

  const sessionId = Date.now().toString();
  const progressLog = [];

  const broadcast = (progress) => {
    progressLog.push({ ...progress, timestamp: new Date().toISOString() });
    const wsClients = req.app.get('wsClients');
    if (wsClients) {
      const message = JSON.stringify({ type: 'crawl_progress', sessionId, ...progress });
      wsClients.forEach(ws => {
        try { ws.send(message); } catch (e) { /* client disconnected */ }
      });
    }
  };

  crawlSessions.set(sessionId, { status: 'running', progressLog, result: null, startTime: new Date() });
  res.json({ sessionId, status: 'started', message: `Crawling ${url}...` });

  // Run CrawlerAgent and NetworkAgent
  try {
    const crawlerAgent = new CrawlerAgent({
      maxPages: options.maxPages || 20,
      maxDepth: options.maxDepth || 3,
      timeout: options.timeout || 30000,
      waitTime: options.waitTime || 2000,
      onProgress: broadcast,
    });

    const networkAgent = new NetworkAgent({
      timeout: options.timeout || 30000,
      waitTime: options.waitTime || 3000,
      onProgress: broadcast,
    });

    // Run crawler first to discover pages
    const crawlResult = await crawlerAgent.crawl(url);

    // Run network agent on all discovered page URLs
    const pageUrls = crawlResult.pages.map(p => p.url).slice(0, options.maxPages || 20);
    const networkResult = await networkAgent.intercept(pageUrls);

    const result = {
      crawlResult,
      networkResult,
      startUrl: url,
      timestamp: new Date().toISOString(),
      summary: {
        pagesDiscovered: crawlResult.summary.pagesDiscovered,
        formsDiscovered: crawlResult.summary.totalForms,
        apisDiscovered: networkResult.summary.uniqueEndpoints,
        interactiveElements: crawlResult.summary.totalInteractiveElements,
      }
    };

    crawlSessions.set(sessionId, {
      status: 'completed', progressLog, result,
      startTime: crawlSessions.get(sessionId).startTime, endTime: new Date()
    });
  } catch (error) {
    crawlSessions.set(sessionId, {
      status: 'error', progressLog, error: error.message,
      startTime: crawlSessions.get(sessionId).startTime, endTime: new Date()
    });
  }
});

// Get crawl status/result
router.get('/status/:sessionId', (req, res) => {
  const session = crawlSessions.get(req.params.sessionId);
  if (!session) {
    return res.status(404).json({ error: 'Session not found' });
  }
  res.json(session);
});

// List all crawl sessions
router.get('/sessions', (req, res) => {
  const sessions = [];
  crawlSessions.forEach((value, key) => {
    sessions.push({
      sessionId: key,
      status: value.status,
      startTime: value.startTime,
      endTime: value.endTime,
      pagesDiscovered: value.result?.summary?.pagesDiscovered || 0
    });
  });
  res.json(sessions);
});

module.exports = router;
