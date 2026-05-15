'use strict';

const express        = require('express');
const path           = require('path');
const fs             = require('fs');
const https          = require('https');
const mobileSimulator   = require('../services/mobileSimulator');
const mobileTestGenerator = require('../agents/mobileTestGenerator');

const router = express.Router();

// Corporate SSL bypass agent
const HTTPS_AGENT = new https.Agent({ rejectUnauthorized: false });

// ─── Raw GitHub API helper (same approach as githubService.js) ───────────────
function ghRequest(method, apiPath, token, body = null) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const req = https.request({
      hostname: 'api.github.com',
      path:     apiPath,
      method,
      agent:    HTTPS_AGENT,
      headers: {
        Authorization:  `token ${token}`,
        Accept:         'application/vnd.github.v3+json',
        'User-Agent':   'TD-Bank-Mobile-Automation/1.0',
        'Content-Type': 'application/json',
        ...(payload ? { 'Content-Length': Buffer.byteLength(payload) } : {}),
      },
    }, (res) => {
      let data = '';
      res.on('data', chunk => { data += chunk; });
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(data) });
        } catch (_) {
          resolve({ status: res.statusCode, body: data });
        }
      });
    });
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function ghGetFile(owner, repo, filePath, token) {
  const r = await ghRequest('GET', `/repos/${owner}/${repo}/contents/${filePath}`, token);
  return r.status === 200 ? r.body : null;
}

async function ghUpsertFile(owner, repo, filePath, content, message, token) {
  const existing = await ghGetFile(owner, repo, filePath, token);
  const encoded  = Buffer.from(content, 'utf-8').toString('base64');
  const body     = { message, content: encoded, ...(existing?.sha ? { sha: existing.sha } : {}) };
  return ghRequest('PUT', `/repos/${owner}/${repo}/contents/${filePath}`, token, body);
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
function getWsClients(req) {
  // wsClients is attached to app by server/src/index.js
  return req.app.get('wsClients') || new Set();
}

// ─── GET /api/mobile/suites ───────────────────────────────────────────────────
// Return all 5 TD Bank test suite definitions (no script generation yet)
router.get('/suites', (req, res) => {
  try {
    const suites = mobileSimulator.getSuites();
    res.json({ suites, totalSuites: suites.length, totalScenarios: suites.reduce((s, x) => s + x.scenarios.length, 0) });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── POST /api/mobile/generate-script ────────────────────────────────────────
// Generate Claude-powered Appium WebdriverIO script for one suite
router.post('/generate-script', async (req, res) => {
  const { suiteId, platform = 'android' } = req.body;
  if (!suiteId) return res.status(400).json({ error: 'suiteId is required' });

  const suites = mobileSimulator.getSuites();
  const suite = suites.find(s => s.id === suiteId);
  if (!suite) return res.status(404).json({ error: `Suite '${suiteId}' not found` });

  try {
    const result = await mobileTestGenerator.generateSuiteScript(suite, platform);
    res.json({
      suiteId,
      suiteName: suite.name,
      platform,
      fileName: `${suiteId}-${platform}.spec.js`,
      ...result,
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── POST /api/mobile/generate-all-scripts ───────────────────────────────────
// Generate scripts for all (or selected) suites
router.post('/generate-all-scripts', async (req, res) => {
  const { suiteIds, platform = 'android' } = req.body;
  const allSuites = mobileSimulator.getSuites();
  const targeted = suiteIds && suiteIds.length
    ? allSuites.filter(s => suiteIds.includes(s.id))
    : allSuites;

  if (!targeted.length) return res.status(400).json({ error: 'No matching suites found' });

  try {
    const results = await mobileTestGenerator.generateMultipleSuites(targeted, platform);
    res.json({
      platform,
      generatedCount: results.length,
      scripts: results,
      totalScenarios: results.reduce((s, r) => s + r.scenarioCount, 0),
    });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── POST /api/mobile/run-simulation ─────────────────────────────────────────
// Start a mobile test simulation (non-blocking — streams via WebSocket)
router.post('/run-simulation', async (req, res) => {
  const { suiteIds, platform, deviceName, osVersion, appVersion, passRate } = req.body;

  if (!suiteIds || !suiteIds.length) {
    return res.status(400).json({ error: 'suiteIds array is required' });
  }

  const wsClients = getWsClients(req);

  try {
    const result = await mobileSimulator.runSimulation(
      { suiteIds, platform, deviceName, osVersion, appVersion, passRate },
      wsClients,
    );
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── GET /api/mobile/status/:executionId ─────────────────────────────────────
router.get('/status/:executionId', (req, res) => {
  const execution = mobileSimulator.getExecution(req.params.executionId);
  if (!execution) return res.status(404).json({ error: 'Execution not found' });
  res.json(execution);
});

// ─── GET /api/mobile/executions ──────────────────────────────────────────────
router.get('/executions', (req, res) => {
  res.json(mobileSimulator.listExecutions());
});

// ─── POST /api/mobile/push-github ────────────────────────────────────────────
// Push generated Appium scripts to GitHub
router.post('/push-github', async (req, res) => {
  const { token, owner, repo, scripts, executionId, platform = 'android' } = req.body;

  if (!token)   return res.status(400).json({ error: 'GitHub token is required' });
  if (!scripts || !scripts.length) return res.status(400).json({ error: 'scripts array is required' });

  // ── Step 1: Resolve authenticated user ──────────────────────────────────────
  let repoOwner = owner ? owner.trim() : null;
  let repoName  = repo  ? repo.trim()  : null;

  try {
    const userResp = await ghRequest('GET', '/user', token);
    if (userResp.status !== 200) {
      return res.status(401).json({ error: `GitHub auth failed: ${userResp.body?.message || `HTTP ${userResp.status}`}` });
    }
    if (!repoOwner) repoOwner = userResp.body.login;
  } catch (err) {
    return res.status(401).json({ error: `GitHub auth failed: ${err.message}` });
  }

  // ── Step 2: Resolve repo name (use /user/repos to include private repos) ────
  if (!repoName) {
    try {
      // /user/repos returns ALL repos the token owner can access (public + private)
      const r = await ghRequest('GET', '/user/repos?per_page=100&sort=updated&affiliation=owner', token);
      const repos = Array.isArray(r.body) ? r.body : [];
      const target = repos.find(rp => /playwright|automation|test|mobile/i.test(rp.name));
      repoName = target?.name || repos[0]?.name;
    } catch (err) {
      return res.status(500).json({ error: `Failed to list repositories: ${err.message}` });
    }
    if (!repoName) {
      return res.status(400).json({
        error: 'Could not auto-detect a repository. Please enter the Repository name in the form above.',
      });
    }
  }

  // ── Step 3: Verify the repo exists and token has write access ────────────────
  try {
    const repoResp = await ghRequest('GET', `/repos/${repoOwner}/${repoName}`, token);
    if (repoResp.status === 404) {
      return res.status(404).json({
        error: `Repository "${repoOwner}/${repoName}" not found. Check the owner/repo name and make sure the token has access.`,
      });
    }
    if (repoResp.status === 401 || repoResp.status === 403) {
      return res.status(403).json({
        error: `Token does not have permission to access "${repoOwner}/${repoName}". Grant repo scope.`,
      });
    }
    if (repoResp.status !== 200) {
      return res.status(repoResp.status).json({
        error: `GitHub API error ${repoResp.status}: ${repoResp.body?.message || 'unknown error'}`,
      });
    }
    // Use the actual default branch from the repo metadata
    var defaultBranch = repoResp.body.default_branch || 'main';
  } catch (err) {
    return res.status(500).json({ error: `Repo validation failed: ${err.message}` });
  }

  // ── Step 4: Push files ───────────────────────────────────────────────────────
  const timestamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
  const folder    = `mobile-automation/${platform}/${timestamp}`;
  const pushedFiles = [];
  const errors      = [];

  async function pushFile(filePath, content) {
    try {
      const r = await ghUpsertFile(
        repoOwner, repoName, filePath, content,
        `feat(mobile): add TD Bank Appium tests — ${path.basename(filePath)}`,
        token,
      );
      if (r.status === 200 || r.status === 201) {
        pushedFiles.push(filePath);
      } else {
        errors.push(`${filePath}: HTTP ${r.status} — ${r.body?.message || 'unknown error'}`);
      }
    } catch (err) {
      errors.push(`${filePath}: ${err.message}`);
    }
  }

  // Push each script
  for (const script of scripts) {
    const filePath = `${folder}/${script.fileName || `${script.suiteId}-${platform}.spec.js`}`;
    await pushFile(filePath, script.scriptContent);
  }

  // Push README
  const readmeLines = [
    `# TD Bank Mobile Automation — ${platform.toUpperCase()}`,
    ``,
    `Generated: ${new Date().toISOString()}`,
    `Platform: ${platform}`,
    `Suites: ${scripts.length}`,
    `Total Scenarios: ${scripts.reduce((s, r) => s + (r.scenarioCount || 0), 0)}`,
    ``,
    `## Suites`,
    ...scripts.map(s => `- **${s.suiteName}** (\`${s.fileName}\`) — ${s.scenarioCount} scenarios`),
    ``,
    `## Setup`,
    '```bash',
    `npm install webdriverio @wdio/appium-service appium`,
    `npx appium driver install ${platform === 'ios' ? 'xcuitest' : 'uiautomator2'}`,
    `npx wdio run wdio.conf.js`,
    '```',
    ``,
    `## Requirements`,
    `- Appium 2.x server running on localhost:4723`,
    platform === 'ios'
      ? `- iOS device or simulator with TD Bank app installed`
      : `- Android device or emulator with TD Bank app installed`,
  ];
  await pushFile(`${folder}/README.md`, readmeLines.join('\n'));

  // Push execution report if available
  if (executionId) {
    const execution = mobileSimulator.getExecution(executionId);
    if (execution) {
      await pushFile(`${folder}/execution-report.json`, JSON.stringify(execution, null, 2));
    }
  }

  const success = pushedFiles.length > 0;
  res.json({
    success,
    owner: repoOwner,
    repo:  repoName,
    folder,
    githubUrl: `https://github.com/${repoOwner}/${repoName}/tree/${defaultBranch}/${folder}`,
    pushedFiles,
    errors,
    message: success
      ? `Successfully pushed ${pushedFiles.length} file(s) to ${repoOwner}/${repoName}`
      : `Push failed: ${errors.join('; ')}`,
  });
});

module.exports = router;
