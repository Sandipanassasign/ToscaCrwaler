const API_BASE = import.meta.env.VITE_API_URL || '/api';

async function request(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...options.headers },
    ...options,
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: response.statusText }));
    throw new Error(error.error || error.message || 'Request failed');
  }

  const contentType = response.headers.get('content-type');
  if (contentType && contentType.includes('application/json')) {
    return response.json();
  }
  return response.text();
}

async function requestBlob(path, options = {}) {
  const response = await fetch(`${API_BASE}${path}`, {
    headers: { 'Content-Type': 'application/json', ...options.headers },
    ...options,
  });

  if (!response.ok) {
    const error = await response.json().catch(() => ({ error: response.statusText }));
    throw new Error(error.error || error.message || 'Request failed');
  }

  return response.blob();
}

export const api = {
  // Crawler endpoints (CrawlerAgent + NetworkAgent)
  startCrawl: (url, options) =>
    request('/crawler/start', { method: 'POST', body: JSON.stringify({ url, options }) }),

  getCrawlStatus: (sessionId) =>
    request(`/crawler/status/${sessionId}`),

  getCrawlSessions: () =>
    request('/crawler/sessions'),

  // Analysis endpoints (SchemaAgent)
  analyzeSchema: (networkResult, harFile, openapiFile) => {
    const formData = new FormData();
    if (networkResult) formData.append('networkResult', JSON.stringify(networkResult));
    if (harFile) formData.append('har', harFile);
    if (openapiFile) formData.append('openapi', openapiFile);

    return fetch(`${API_BASE}/analysis/schema`, {
      method: 'POST',
      body: formData,
    }).then(r => {
      if (!r.ok) return r.json().then(e => { throw new Error(e.error || 'Schema analysis failed'); });
      return r.json();
    });
  },

  // Quick network capture from a single URL
  captureNetwork: (url) =>
    request('/analysis/capture', { method: 'POST', body: JSON.stringify({ url }) }),

  extractRequirements: (crawlResult) =>
    request('/analysis/requirements', { method: 'POST', body: JSON.stringify({ crawlResult }) }),

  // Test generation endpoints (SynthesisAgent)
  generateTestCases: (crawlResult, schemaResult, requirements) =>
    request('/testgen/generate', { method: 'POST', body: JSON.stringify({ crawlResult, schemaResult, requirements }) }),

  // Export (FormatterAgent)
  exportTestCases: (synthesisResult, format) => {
    if (format === 'xlsx') {
      return requestBlob('/testgen/export', {
        method: 'POST',
        body: JSON.stringify({ synthesisResult, format }),
      });
    }
    return request('/testgen/export', { method: 'POST', body: JSON.stringify({ synthesisResult, format }) });
  },

  getExportFormats: () => request('/testgen/formats'),

  // Health check
  healthCheck: () => request('/health'),

  // ── Playwright Automation ──────────────────────────────────────────────────

  /** Generate executable .spec.js from synthesisResult + crawlResult */
  generatePlaywrightScript: (synthesisResult, crawlResult, baseUrl) =>
    request('/playwright/generate', {
      method: 'POST',
      body: JSON.stringify({ synthesisResult, crawlResult, baseUrl }),
    }),

  /** Start async test execution; streams progress via WebSocket */
  executePlaywright: (scriptContent, baseUrl, options) =>
    request('/playwright/execute', {
      method: 'POST',
      body: JSON.stringify({ scriptContent, baseUrl, options }),
    }),

  /** Poll execution status + results */
  getPlaywrightStatus: (executionId) =>
    request(`/playwright/status/${executionId}`),

  /** List all past executions (persistent — survives server restarts) */
  listPlaywrightExecutions: () =>
    request('/playwright/executions'),

  /**
   * Generate N automation suite sets of ~25 logically-grouped tests.
   * Returns { suites, totalScenarios, totalSets, typeBreakdown }
   */
  generatePlaywrightSuites: (synthesisResult, crawlResult, baseUrl) =>
    request('/playwright/generate-suites', {
      method: 'POST',
      body: JSON.stringify({ synthesisResult, crawlResult, baseUrl }),
    }),

  /** Execute a specific suite by scriptContent */
  executePlaywrightSuite: (scriptContent, baseUrl, options, suiteName) =>
    request('/playwright/execute-suite', {
      method: 'POST',
      body: JSON.stringify({ scriptContent, baseUrl, options, suiteName }),
    }),

  /**
   * Generate a complete Playwright framework (POMs, specs, config, utils, ZIP).
   * Returns { frameworkId, structure, files, meta }
   */
  generateFramework: (synthesisResult, crawlResult, schemaResult, baseUrl) =>
    request('/playwright/generate-framework', {
      method: 'POST',
      body: JSON.stringify({ synthesisResult, crawlResult, schemaResult, baseUrl }),
    }),

  /** Get framework file tree + all file contents by id */
  getFramework: (frameworkId) =>
    request(`/playwright/framework/${frameworkId}`),

  /** Returns a URL to trigger a ZIP download for the framework */
  frameworkDownloadUrl: (frameworkId) =>
    `${API_BASE}/playwright/framework/${frameworkId}/download`,

  // ── Data Masking (Delphix) ────────────────────────────────────────────────

  /** Connect to Delphix Masking Engine (or simulation mode) */
  maskingConnect: (engineConfig) =>
    request('/masking/connect', { method: 'POST', body: JSON.stringify({ engineConfig }) }),

  /** Upload CSV/JSON file and profile for PII/PCI/PHI */
  maskingProfile: (formData) =>
    fetch(`${API_BASE}/masking/profile`, { method: 'POST', body: formData })
      .then(r => { if (!r.ok) return r.json().then(e => { throw new Error(e.error || 'Profile failed'); }); return r.json(); }),

  /** Profile rows provided directly (no file upload) */
  maskingProfileRows: (rows) =>
    request('/masking/profile', { method: 'POST', body: JSON.stringify({ rows }) }),

  /** List all masking algorithms */
  maskingGetAlgorithms: () =>
    request('/masking/algorithms'),

  /** Create a masking ruleset with column configurations */
  maskingCreateRuleset: (data) =>
    request('/masking/rulesets', { method: 'POST', body: JSON.stringify(data) }),

  /** List all rulesets */
  maskingListRulesets: () =>
    request('/masking/rulesets'),

  /** Update a ruleset */
  maskingUpdateRuleset: (id, data) =>
    request(`/masking/rulesets/${id}`, { method: 'PUT', body: JSON.stringify(data) }),

  /** Delete a ruleset */
  maskingDeleteRuleset: (id) =>
    request(`/masking/rulesets/${id}`, { method: 'DELETE' }),

  /** Create a masking job */
  maskingCreateJob: (data) =>
    request('/masking/jobs', { method: 'POST', body: JSON.stringify(data) }),

  /** List masking jobs */
  maskingListJobs: () =>
    request('/masking/jobs'),

  /** Execute a masking job (starts async; streams via WebSocket) */
  maskingExecuteJob: (jobId, engineConfig) =>
    request(`/masking/jobs/${jobId}/execute`, { method: 'POST', body: JSON.stringify({ engineConfig }) }),

  /** Get masking job status */
  maskingGetJobStatus: (jobId) =>
    request(`/masking/jobs/${jobId}/status`),

  /** URL to download masked data */
  maskingDownloadUrl: (jobId, format = 'json') =>
    `${API_BASE}/masking/jobs/${jobId}/download?format=${format}`,

  /** Get compliance report for a job */
  maskingGetCompliance: (jobId) =>
    request(`/masking/compliance/${jobId}`),

  /** Quick in-memory mask preview (no job) */
  maskingPreview: (rows, rules) =>
    request('/masking/mask-preview', { method: 'POST', body: JSON.stringify({ rows, rules }) }),

  /** Register a team */
  maskingCreateTeam: (data) =>
    request('/masking/teams', { method: 'POST', body: JSON.stringify(data) }),

  /** List all teams */
  maskingListTeams: () =>
    request('/masking/teams'),

  /** Delete a team */
  maskingDeleteTeam: (id) =>
    request(`/masking/teams/${id}`, { method: 'DELETE' }),

  // ── GitHub Integration ────────────────────────────────────────────────────

  /** Validate a GitHub PAT against the target repo */
  githubValidate: (token) =>
    request('/github/validate', { method: 'POST', body: JSON.stringify({ token }) }),

  /** Push generated script (+ optional framework) to GitHub */
  githubPush: (data) =>
    request('/github/push', { method: 'POST', body: JSON.stringify(data) }),

  /** List previously pushed folders in the repo */
  githubHistory: (token) =>
    request(`/github/history?token=${encodeURIComponent(token)}`),

  /** List Delphix environments */
  maskingListEnvironments: () =>
    request('/masking/environments'),

  /** List Delphix connectors */
  maskingListConnectors: () =>
    request('/masking/connectors'),
};

export function connectWebSocket(onMessage) {
  const wsUrl = import.meta.env.VITE_WS_URL || `${window.location.protocol === 'https:' ? 'wss:' : 'ws:'}//${window.location.host}/ws`;
  const ws = new WebSocket(wsUrl);

  ws.onmessage = (event) => {
    try {
      const data = JSON.parse(event.data);
      onMessage(data);
    } catch (e) {
      console.error('WebSocket parse error:', e);
    }
  };

  ws.onerror = (error) => {
    console.error('WebSocket error:', error);
  };

  return ws;
}

export function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function downloadText(text, filename, mimeType = 'text/plain') {
  const blob = new Blob([text], { type: mimeType });
  downloadBlob(blob, filename);
}
