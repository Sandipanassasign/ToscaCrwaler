// @ts-check
'use strict';

const express = require('express');
const path = require('path');
const fs = require('fs');
const router = express.Router();

const PlaywrightGenerator = require('../agents/playwrightGenerator');
const executor = require('../services/playwrightExecutor');
const frameworkGen = require('../agents/frameworkGenerator');

const generator = new PlaywrightGenerator();

// ─── POST /api/playwright/generate ─────────────────────────────────────────
// Converts synthesisResult (manual test cases) + crawlResult → .spec.js
router.post('/generate', async (req, res) => {
  try {
    const { synthesisResult, crawlResult, baseUrl } = req.body;
    if (!synthesisResult?.scenarios?.length) {
      return res.status(400).json({
        error: 'synthesisResult with scenarios is required. Generate test cases first in the Test Cases tab.',
      });
    }
    const result = await generator.generate({ synthesisResult, crawlResult, baseUrl });
    res.json(result);
  } catch (err) {
    console.error('[/playwright/generate]', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── POST /api/playwright/execute ──────────────────────────────────────────
// Starts async execution; streams progress via WebSocket.
router.post('/execute', async (req, res) => {
  try {
    const { scriptContent, baseUrl, options, frameworkId, suiteName } = req.body;
    if (!scriptContent?.trim()) {
      return res.status(400).json({ error: 'scriptContent is required' });
    }
    const wsClients = req.app.get('wsClients');

    let frameworkDir;
    if (frameworkId) {
      const record = frameworkGen.get(frameworkId);
      if (record?.outDir && fs.existsSync(record.outDir)) frameworkDir = record.outDir;
    }

    const result = await executor.execute({ scriptContent, baseUrl, options, wsClients, frameworkDir, suiteName });
    res.json({ ...result, usingFramework: !!frameworkDir });
  } catch (err) {
    console.error('[/playwright/execute]', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── GET /api/playwright/status/:executionId ───────────────────────────────
router.get('/status/:executionId', (req, res) => {
  const execution = executor.getExecution(req.params.executionId);
  if (!execution) return res.status(404).json({ error: 'Execution not found' });
  res.json({
    id: execution.id,
    status: execution.status,
    startTime: execution.startTime,
    endTime: execution.endTime,
    duration: execution.duration,
    logs: execution.logs,
    results: execution.results,
    allureAvailable: execution.allureAvailable,
    error: execution.error,
  });
});

// ─── GET /api/playwright/executions ────────────────────────────────────────
// Returns full persistent history (survives server restarts).
router.get('/executions', (_req, res) => {
  const executions = executor.listExecutions().map(e => ({
    ...e,
    // Build report URL if not already set (for entries restored from disk)
    reportUrl: e.reportUrl
      || (e.allureAvailable
        ? `/api/playwright/report/${e.id}/index.html`
        : `/api/playwright/pw-report/${e.id}/index.html`),
  }));
  res.json({ executions });
});

// ─── GET /api/playwright/report/:executionId/* ─────────────────────────────
router.get('/report/:executionId/*', (req, res) => {
  const execution = executor.getExecution(req.params.executionId);
  if (!execution) return res.status(404).send('Execution not found');
  const filePath = req.params[0] || 'index.html';
  const fullPath = path.join(execution.allureReportDir, filePath);
  if (!fs.existsSync(fullPath)) return res.status(404).send(`Report file not found: ${filePath}`);
  res.sendFile(fullPath);
});

// ─── GET /api/playwright/pw-report/:executionId/* ──────────────────────────
router.get('/pw-report/:executionId/*', (req, res) => {
  const execution = executor.getExecution(req.params.executionId);
  if (!execution) return res.status(404).send('Execution not found');
  const filePath = req.params[0] || 'index.html';
  const fullPath = path.join(execution.pwReportDir, filePath);
  if (!fs.existsSync(fullPath)) return res.status(404).send(`Report file not found: ${filePath}`);
  res.sendFile(fullPath);
});

// ─── POST /api/playwright/generate-suites ──────────────────────────────────
// Generates N suite sets of ~25 logically-grouped tests each.
// Returns { suites, totalScenarios, totalSets, typeBreakdown }
router.post('/generate-suites', async (req, res) => {
  try {
    const { synthesisResult, crawlResult, baseUrl } = req.body;
    if (!synthesisResult?.scenarios?.length) {
      return res.status(400).json({
        error: 'synthesisResult with scenarios is required. Generate test cases first.',
      });
    }
    const result = await generator.generateSuites({ synthesisResult, crawlResult, baseUrl });
    res.json(result);
  } catch (err) {
    console.error('[/playwright/generate-suites]', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── POST /api/playwright/execute-suite ────────────────────────────────────
router.post('/execute-suite', async (req, res) => {
  try {
    const { scriptContent, baseUrl, options, suiteName } = req.body;
    if (!scriptContent?.trim()) {
      return res.status(400).json({ error: 'scriptContent is required' });
    }
    const wsClients = req.app.get('wsClients');
    const label = suiteName ? `Suite: ${suiteName}` : 'Playwright Suite Run';
    const result = await executor.execute({ scriptContent, baseUrl, options, wsClients, suiteName: label });
    res.json(result);
  } catch (err) {
    console.error('[/playwright/execute-suite]', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── POST /api/playwright/generate-framework ───────────────────────────────
// Builds the complete Playwright framework (POMs, specs, config, ZIP)
router.post('/generate-framework', async (req, res) => {
  try {
    const { synthesisResult, crawlResult, schemaResult, baseUrl } = req.body;
    const record = await frameworkGen.generate({ synthesisResult, crawlResult, schemaResult, baseUrl });
    res.json({
      frameworkId: record.id,
      structure: record.structure,
      files: record.files.map(f => ({ path: f.path, size: f.content.length })),
      meta: record.meta,
    });
  } catch (err) {
    console.error('[/playwright/generate-framework]', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── GET /api/playwright/framework/:id ─────────────────────────────────────
// Returns the full framework structure + file contents
router.get('/framework/:id', (req, res) => {
  const record = frameworkGen.get(req.params.id);
  if (!record) return res.status(404).json({ error: 'Framework not found' });
  res.json({
    frameworkId: record.id,
    structure: record.structure,
    files: record.files,
    meta: record.meta,
  });
});

// ─── GET /api/playwright/framework/:id/download ─────────────────────────────
// Downloads the framework as a ZIP
router.get('/framework/:id/download', (req, res) => {
  const record = frameworkGen.get(req.params.id);
  if (!record) return res.status(404).json({ error: 'Framework not found' });
  if (!fs.existsSync(record.zipPath)) return res.status(404).json({ error: 'ZIP not ready yet' });
  res.download(record.zipPath, 'playwright-automation-framework.zip');
});

// ─── GET /api/playwright/download/:executionId ─────────────────────────────
router.get('/download/:executionId', (req, res) => {
  const execution = executor.getExecution(req.params.executionId);
  if (!execution) return res.status(404).json({ error: 'Execution not found' });
  const scriptPath = path.join(execution.execDir, 'tests', 'generated.spec.js');
  if (!fs.existsSync(scriptPath)) return res.status(404).json({ error: 'Script not found' });
  res.download(scriptPath, 'playwright-tests.spec.js');
});

module.exports = router;
