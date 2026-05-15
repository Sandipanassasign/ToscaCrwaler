const express = require('express');
const router = express.Router();
const SynthesisAgent = require('../agents/synthesisAgent');
const FormatterAgent = require('../agents/formatterAgent');

const formatter = new FormatterAgent();

// Generate test cases using SynthesisAgent (5 Claude calls)
router.post('/generate', async (req, res) => {
  const { crawlResult, schemaResult, requirements } = req.body;

  if (!crawlResult) {
    return res.status(400).json({ error: 'crawlResult is required' });
  }

  // Get the actual crawl data (handle both old and new formats)
  const actualCrawl = crawlResult.crawlResult || crawlResult;
  const networkData = crawlResult.networkResult || null;

  const broadcast = (progress) => {
    const wsClients = req.app.get('wsClients');
    if (wsClients) {
      const message = JSON.stringify({ type: 'synthesis_progress', ...progress });
      wsClients.forEach(ws => {
        try { ws.send(message); } catch (e) { /* disconnected */ }
      });
    }
  };

  try {
    const synthesisAgent = new SynthesisAgent({
      apiKey: process.env.ANTHROPIC_API_KEY,
      onProgress: broadcast,
    });

    // Use schema result if provided, otherwise build from network captures
    const schemaForSynthesis = schemaResult || (networkData ? {
      endpoints: networkData.captures?.map(c => ({
        id: c.id,
        method: c.request.method,
        path: c.request.path,
        fullUrl: c.request.url,
        status: c.response.status,
        contentType: c.response.contentType,
        requestSchema: null,
        responseSchema: null,
        requestExample: c.request.postDataParsed || null,
        responseExample: c.response.bodyParsed || null,
      })) || [],
    } : null);

    const result = await synthesisAgent.synthesize(actualCrawl, schemaForSynthesis);
    res.json(result);
  } catch (error) {
    res.status(500).json({ error: 'Failed to generate test cases', details: error.message });
  }
});

// Export test cases in various formats
router.post('/export', (req, res) => {
  const { synthesisResult, format = 'json' } = req.body;

  if (!synthesisResult) {
    return res.status(400).json({ error: 'synthesisResult is required' });
  }

  try {
    const result = formatter.format(synthesisResult, format);

    if (format === 'xlsx') {
      res.setHeader('Content-Type', result.mimeType);
      res.setHeader('Content-Disposition', `attachment; filename=${result.filename}`);
      return res.send(Buffer.from(result.data));
    }

    res.setHeader('Content-Type', result.mimeType);
    res.setHeader('Content-Disposition', `attachment; filename=${result.filename}`);
    return res.send(result.data);
  } catch (error) {
    res.status(500).json({ error: 'Failed to export', details: error.message });
  }
});

// Get available export formats
router.get('/formats', (req, res) => {
  res.json(formatter.getAvailableFormats());
});

module.exports = router;
