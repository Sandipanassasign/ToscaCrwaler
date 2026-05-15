const express = require('express');
const multer = require('multer');
const router = express.Router();
const SchemaAgent = require('../agents/schemaAgent');
const RequirementsExtractor = require('../services/requirementsExtractor');

const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: 50 * 1024 * 1024, fieldSize: 50 * 1024 * 1024 }
});
const schemaAgent = new SchemaAgent();
const extractor = new RequirementsExtractor();

// Schema analysis from network captures + optional file uploads
router.post('/schema', (req, res, next) => {
  upload.fields([
    { name: 'har', maxCount: 1 },
    { name: 'openapi', maxCount: 1 }
  ])(req, res, (err) => {
    if (err) {
      return res.status(400).json({ error: `Upload error: ${err.message}` });
    }
    next();
  });
}, (req, res) => {
  let networkResult;
  try {
    networkResult = req.body.networkResult
      ? (typeof req.body.networkResult === 'string' ? JSON.parse(req.body.networkResult) : req.body.networkResult)
      : null;
  } catch {
    return res.status(400).json({ error: 'Invalid networkResult JSON' });
  }

  const uploadedArtifacts = {};

  // Parse uploaded HAR file
  if (req.files?.har?.[0]) {
    try {
      uploadedArtifacts.har = JSON.parse(req.files.har[0].buffer.toString());
    } catch {
      return res.status(400).json({ error: 'Invalid HAR file format' });
    }
  }

  // Parse uploaded OpenAPI spec
  if (req.files?.openapi?.[0]) {
    try {
      uploadedArtifacts.openapi = JSON.parse(req.files.openapi[0].buffer.toString());
    } catch {
      return res.status(400).json({ error: 'Invalid OpenAPI spec format (must be JSON)' });
    }
  }

  try {
    const schemaResult = schemaAgent.analyze(networkResult, uploadedArtifacts);
    res.json(schemaResult);
  } catch (error) {
    res.status(500).json({ error: 'Schema analysis failed', details: error.message });
  }
});

// Quick network capture from a URL (lightweight - just intercepts API calls)
router.post('/capture', async (req, res) => {
  const { url } = req.body;
  if (!url) {
    return res.status(400).json({ error: 'URL is required' });
  }

  try {
    new URL(url);
  } catch {
    return res.status(400).json({ error: 'Invalid URL format' });
  }

  try {
    const NetworkAgent = require('../agents/networkAgent');
    const networkAgent = new NetworkAgent({
      timeout: 30000,
      waitTime: 3000,
      onProgress: () => {},
    });

    const networkResult = await networkAgent.intercept([url]);
    res.json(networkResult);
  } catch (error) {
    res.status(500).json({ error: 'Network capture failed', details: error.message });
  }
});

// Extract requirements (backward-compatible)
router.post('/requirements', (req, res) => {
  const { crawlResult } = req.body;
  if (!crawlResult) {
    return res.status(400).json({ error: 'crawlResult is required' });
  }

  try {
    // Handle new format (nested crawlResult.crawlResult)
    const actualCrawl = crawlResult.crawlResult || crawlResult;

    // Transform to legacy format for requirements extractor
    const legacyFormat = {
      startUrl: crawlResult.startUrl || actualCrawl.startUrl,
      summary: crawlResult.summary || actualCrawl.summary,
      pages: actualCrawl.pages || [],
      apis: (crawlResult.networkResult?.captures || []).map(c => ({
        id: c.id,
        url: c.request.url,
        method: c.request.method,
        discoveredOnPage: c.discoveredOnPage,
        postData: c.request.postData,
        response: c.response ? {
          status: c.response.status,
          contentType: c.response.contentType,
          bodyPreview: (c.response.body || '').substring(0, 500),
        } : null,
      })),
      forms: (actualCrawl.pages || []).flatMap(p => (p.forms || []).map(f => ({ ...f, pageUrl: p.url }))),
      elements: (actualCrawl.pages || []).flatMap(p => (p.interactiveElements || [])),
      errors: (actualCrawl.pages || []).filter(p => p.error).map(p => ({ url: p.url, error: p.error })),
    };

    const requirements = extractor.extract(legacyFormat);
    res.json(requirements);
  } catch (error) {
    res.status(500).json({ error: 'Failed to extract requirements', details: error.message });
  }
});

module.exports = router;
