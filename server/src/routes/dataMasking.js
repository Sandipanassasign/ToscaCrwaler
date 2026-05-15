// @ts-check
'use strict';

const express = require('express');
const multer  = require('multer');
const path    = require('path');
const fs      = require('fs');
const { v4: uuidv4 } = require('uuid');

const { DelphixClient, BUILTIN_ALGORITHMS } = require('../services/delphixClient');
const maskingEngine = require('../services/maskingEngine');

const router = express.Router();
const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 20 * 1024 * 1024 } });

// ─── Per-request Delphix client (uses config from body / session) ─────────────
// In a real deployment, persist a client per team / API key.
const clients = new Map(); // teamId → DelphixClient

function getClient(engineConfig = {}) {
  const key = `${engineConfig.host}:${engineConfig.port}:${engineConfig.username}`;
  if (!clients.has(key)) {
    clients.set(key, new DelphixClient({
      host: engineConfig.host || 'localhost',
      port: engineConfig.port || 80,
      username: engineConfig.username || 'admin',
      password: engineConfig.password || 'Admin-12',
      simulationMode: engineConfig.simulationMode !== false,
    }));
  }
  return clients.get(key);
}

// ─── In-memory team registry ─────────────────────────────────────────────────
const teams = new Map();
const jobs  = new Map(); // jobId → job record

// ─── POST /api/masking/connect ───────────────────────────────────────────────
router.post('/connect', async (req, res) => {
  try {
    const { engineConfig } = req.body;
    const client = getClient(engineConfig);
    const info = await client.login();
    const sysInfo = await client.getSystemInfo();
    res.json({ connected: true, token: client.token, engineInfo: sysInfo, ...info });
  } catch (err) {
    console.error('[/masking/connect]', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── POST /api/masking/profile ────────────────────────────────────────────────
// Upload CSV/JSON → run local profiling engine → return PII/PCI/PHI findings
router.post('/profile', upload.single('dataFile'), async (req, res) => {
  try {
    let rows = [];
    if (req.file) {
      const text = req.file.buffer.toString('utf-8');
      const ext  = path.extname(req.file.originalname).toLowerCase();
      if (ext === '.json') {
        const parsed = JSON.parse(text);
        rows = Array.isArray(parsed) ? parsed : parsed.data || parsed.rows || [parsed];
      } else {
        // CSV parsing (simple — no external dep)
        const lines  = text.split(/\r?\n/).filter(l => l.trim());
        const headers = lines[0].split(',').map(h => h.replace(/^"|"$/g, '').trim());
        rows = lines.slice(1).map(line => {
          const vals = line.split(',');
          const obj  = {};
          headers.forEach((h, i) => { obj[h] = (vals[i] || '').replace(/^"|"$/g, '').trim(); });
          return obj;
        });
      }
    } else if (req.body.rows) {
      rows = typeof req.body.rows === 'string' ? JSON.parse(req.body.rows) : req.body.rows;
    }

    if (!rows.length) return res.status(400).json({ error: 'No data rows found in uploaded file' });

    const result = maskingEngine.profileColumns(rows);
    res.json({ ...result, rowCount: rows.length, totalColumns: result.allColumns?.length || 0 });
  } catch (err) {
    console.error('[/masking/profile]', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── GET /api/masking/algorithms ─────────────────────────────────────────────
router.get('/algorithms', async (req, res) => {
  try {
    const engineConfig = req.query.engineConfig ? JSON.parse(req.query.engineConfig) : {};
    if (engineConfig.host) {
      const client = getClient(engineConfig);
      if (!client.token) await client.login();
      const result = await client.listAlgorithms();
      return res.json(result);
    }
    res.json({ responseList: maskingEngine.ALGORITHMS, total: maskingEngine.ALGORITHMS.length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── POST /api/masking/rulesets ───────────────────────────────────────────────
router.post('/rulesets', async (req, res) => {
  try {
    const { engineConfig, rulesetName, description, columns, tags } = req.body;
    const client = getClient(engineConfig);
    if (!client.token) await client.login();
    const rs = await client.createRuleset({ rulesetName, description });
    // Store column config locally
    rs.columns   = columns || [];
    rs.tags      = tags   || [];
    rs.updatedAt = new Date().toISOString();
    // Sync inventory
    if (columns?.length) await client.bulkUpdateInventory(rs.databaseRulesetId, columns);
    res.json(rs);
  } catch (err) {
    console.error('[/masking/rulesets POST]', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── GET /api/masking/rulesets ────────────────────────────────────────────────
router.get('/rulesets', async (req, res) => {
  try {
    const engineConfig = req.query.engineConfig ? JSON.parse(req.query.engineConfig) : {};
    const client = getClient(engineConfig);
    if (!client.token) await client.login();
    const result = await client.listRulesets();
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── PUT /api/masking/rulesets/:id ────────────────────────────────────────────
router.put('/rulesets/:id', async (req, res) => {
  try {
    const { engineConfig, ...data } = req.body;
    const client = getClient(engineConfig);
    if (!client.token) await client.login();
    const updated = await client.updateRuleset(Number(req.params.id), data);
    if (data.columns) await client.bulkUpdateInventory(Number(req.params.id), data.columns);
    res.json(updated);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── DELETE /api/masking/rulesets/:id ─────────────────────────────────────────
router.delete('/rulesets/:id', async (req, res) => {
  try {
    const engineConfig = req.body.engineConfig || {};
    const client = getClient(engineConfig);
    if (!client.token) await client.login();
    await client.deleteRuleset(Number(req.params.id));
    res.json({ deleted: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── POST /api/masking/jobs ────────────────────────────────────────────────────
router.post('/jobs', async (req, res) => {
  try {
    const { engineConfig, jobName, rulesetId, columns, sourceData, options } = req.body;
    const client = getClient(engineConfig);
    if (!client.token) await client.login();
    const mjob = await client.createMaskingJob({ jobName, rulesetId, ...options });
    const jobId = uuidv4();
    const record = {
      id: jobId,
      maskingJobId: mjob.maskingJobId,
      jobName: mjob.jobName,
      rulesetId,
      columns: columns || [],
      sourceData: sourceData || null,
      maskedData: null,
      status: 'CREATED',
      createdAt: new Date().toISOString(),
      executionId: null,
      complianceReport: null,
    };
    jobs.set(jobId, record);
    res.json(record);
  } catch (err) {
    console.error('[/masking/jobs POST]', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── GET /api/masking/jobs ─────────────────────────────────────────────────────
router.get('/jobs', (_req, res) => {
  res.json({ jobs: [...jobs.values()], total: jobs.size });
});

// ─── POST /api/masking/jobs/:id/execute ───────────────────────────────────────
router.post('/jobs/:id/execute', async (req, res) => {
  try {
    const record = jobs.get(req.params.id);
    if (!record) return res.status(404).json({ error: 'Job not found' });

    const { engineConfig } = req.body;
    const wsClients = req.app.get('wsClients');
    const client = getClient(engineConfig);
    if (!client.token) await client.login();

    record.status    = 'RUNNING';
    record.startedAt = new Date().toISOString();

    // If we have source data, use local masking engine
    if (record.sourceData?.length) {
      // Build column→algorithm map from ruleset columns
      const rules = {};
      (record.columns || []).forEach(col => {
        if (col.maskingAlgorithm) rules[col.columnName] = col.maskingAlgorithm;
      });

      // Simulate pipeline with WebSocket progress
      _broadcastMaskingProgress(wsClients, record.id, 10, 'Loading source data…', 0);

      setTimeout(() => {
        _broadcastMaskingProgress(wsClients, record.id, 35, 'Applying masking algorithms…', 0);
        setTimeout(() => {
          const masked = maskingEngine.maskDataset(record.sourceData, rules);
          _broadcastMaskingProgress(wsClients, record.id, 65, `Masked ${masked.length} rows…`, masked.length);

          setTimeout(() => {
            _broadcastMaskingProgress(wsClients, record.id, 85, 'Generating compliance report…', masked.length);
            const profiled = maskingEngine.profileColumns(record.sourceData);
            const complianceReport = maskingEngine.generateComplianceReport(profiled.sensitiveColumns || [], rules);

            record.maskedData       = masked;
            record.complianceReport = complianceReport;
            record.status           = 'SUCCEEDED';
            record.completedAt      = new Date().toISOString();

            _broadcastMaskingProgress(wsClients, record.id, 100, 'Masking complete!', masked.length);
            wsClients && wsClients.forEach(ws => {
              try {
                ws.send(JSON.stringify({
                  type: 'masking_complete',
                  jobId: record.id,
                  status: 'SUCCEEDED',
                  rowsMasked: masked.length,
                  complianceReport,
                }));
              } catch (_) {}
            });
          }, 800);
        }, 700);
      }, 500);

      return res.json({ jobId: record.id, status: 'RUNNING', message: 'Masking job started' });
    }

    // Use Delphix engine execution (real or simulated)
    const exec = await client.executeMaskingJob(record.maskingJobId, wsClients);
    record.executionId = exec.executionId;
    res.json({ jobId: record.id, executionId: exec.executionId, status: 'RUNNING' });
  } catch (err) {
    console.error('[/masking/jobs/:id/execute]', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── GET /api/masking/jobs/:id/status ────────────────────────────────────────
router.get('/jobs/:id/status', (req, res) => {
  const record = jobs.get(req.params.id);
  if (!record) return res.status(404).json({ error: 'Job not found' });
  res.json({
    id: record.id,
    status: record.status,
    jobName: record.jobName,
    rowsMasked: record.maskedData?.length || 0,
    createdAt: record.createdAt,
    startedAt: record.startedAt,
    completedAt: record.completedAt,
    complianceReport: record.complianceReport,
  });
});

// ─── GET /api/masking/jobs/:id/download ───────────────────────────────────────
router.get('/jobs/:id/download', (req, res) => {
  const record = jobs.get(req.params.id);
  if (!record) return res.status(404).json({ error: 'Job not found' });
  if (!record.maskedData) return res.status(404).json({ error: 'Masked data not yet available' });

  const fmt = req.query.format || 'json';
  if (fmt === 'csv') {
    if (!record.maskedData.length) return res.status(204).send();
    const headers = Object.keys(record.maskedData[0]);
    const csv = [
      headers.join(','),
      ...record.maskedData.map(row => headers.map(h => `"${String(row[h] ?? '').replace(/"/g, '""')}"`).join(',')),
    ].join('\n');
    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', `attachment; filename="masked-data-${record.id}.csv"`);
    return res.send(csv);
  }
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Content-Disposition', `attachment; filename="masked-data-${record.id}.json"`);
  res.json(record.maskedData);
});

// ─── GET /api/masking/compliance/:jobId ───────────────────────────────────────
router.get('/compliance/:jobId', (req, res) => {
  const record = jobs.get(req.params.jobId);
  if (!record) return res.status(404).json({ error: 'Job not found' });
  if (!record.complianceReport) return res.status(404).json({ error: 'Compliance report not yet generated' });
  res.json(record.complianceReport);
});

// ─── POST /api/masking/mask-preview ───────────────────────────────────────────
// Quick in-memory mask of provided rows (no job creation)
router.post('/mask-preview', (req, res) => {
  try {
    const { rows, rules } = req.body;
    if (!rows?.length) return res.status(400).json({ error: 'rows are required' });
    const masked = maskingEngine.maskDataset(rows, rules || {});
    res.json({ masked, rowCount: masked.length });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── POST /api/masking/teams ──────────────────────────────────────────────────
router.post('/teams', (req, res) => {
  try {
    const { teamName, owner, email, complianceFrameworks, description } = req.body;
    if (!teamName) return res.status(400).json({ error: 'teamName is required' });
    const id = uuidv4();
    const apiKey = 'DLX-' + Buffer.from(`${id}:${teamName}`).toString('base64').slice(0, 24);
    const team = {
      id, teamName, owner, email,
      complianceFrameworks: complianceFrameworks || [],
      description: description || '',
      apiKey,
      createdAt: new Date().toISOString(),
      active: true,
      jobsRun: 0,
    };
    teams.set(id, team);
    res.json(team);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── GET /api/masking/teams ───────────────────────────────────────────────────
router.get('/teams', (_req, res) => {
  res.json({ teams: [...teams.values()], total: teams.size });
});

// ─── DELETE /api/masking/teams/:id ───────────────────────────────────────────
router.delete('/teams/:id', (req, res) => {
  if (!teams.has(req.params.id)) return res.status(404).json({ error: 'Team not found' });
  teams.delete(req.params.id);
  res.json({ deleted: true });
});

// ─── GET /api/masking/environments ────────────────────────────────────────────
router.get('/environments', async (req, res) => {
  try {
    const engineConfig = req.query.engineConfig ? JSON.parse(req.query.engineConfig) : {};
    const client = getClient(engineConfig);
    if (!client.token) await client.login();
    res.json(await client.listEnvironments());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── GET /api/masking/connectors ──────────────────────────────────────────────
router.get('/connectors', async (req, res) => {
  try {
    const engineConfig = req.query.engineConfig ? JSON.parse(req.query.engineConfig) : {};
    const client = getClient(engineConfig);
    if (!client.token) await client.login();
    res.json(await client.listConnectors());
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Helpers ──────────────────────────────────────────────────────────────────
function _broadcastMaskingProgress(wsClients, jobId, pct, msg, rows) {
  if (!wsClients) return;
  const data = JSON.stringify({ type: 'masking_progress', jobId, percentage: pct, message: msg, rowsMasked: rows });
  wsClients.forEach(ws => { try { ws.send(data); } catch (_) {} });
}

module.exports = router;
