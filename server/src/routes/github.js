// @ts-check
'use strict';

const express = require('express');
const { pushToGitHub, validateToken, listPushedFolders, REPO_OWNER, REPO_NAME } = require('../services/githubService');

const router = express.Router();

// ─── POST /api/github/validate ───────────────────────────────────────────────
// Check that a PAT has read/write access to the target repo.
router.post('/validate', async (req, res) => {
  try {
    const { token } = req.body;
    if (!token?.trim()) return res.status(400).json({ error: 'token is required' });
    const info = await validateToken(token);
    res.json({ ...info, repo: `${REPO_OWNER}/${REPO_NAME}` });
  } catch (err) {
    res.status(401).json({ valid: false, error: err.message });
  }
});

// ─── POST /api/github/push ────────────────────────────────────────────────────
// Push generated script (+ optional framework) to the GitHub repo.
router.post('/push', async (req, res) => {
  try {
    const {
      token, scriptContent, frameworkFiles,
      baseUrl, scenarioCount, typeBreakdown, pushFramework,
    } = req.body;

    if (!token?.trim())        return res.status(400).json({ error: 'GitHub token is required' });
    if (!scriptContent?.trim()) return res.status(400).json({ error: 'scriptContent is required' });

    const result = await pushToGitHub({
      token, scriptContent, frameworkFiles, baseUrl,
      scenarioCount, typeBreakdown, pushFramework,
    });

    res.json(result);
  } catch (err) {
    console.error('[/github/push]', err.message);
    res.status(500).json({ error: err.message });
  }
});

// ─── GET /api/github/history ──────────────────────────────────────────────────
// List previously pushed playwright-scripts folders.
router.get('/history', async (req, res) => {
  try {
    const { token } = req.query;
    if (!token) return res.status(400).json({ error: 'token query param required' });
    const folders = await listPushedFolders(token);
    res.json({ folders, repo: `${REPO_OWNER}/${REPO_NAME}` });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
