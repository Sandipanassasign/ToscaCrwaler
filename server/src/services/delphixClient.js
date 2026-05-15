// @ts-check
'use strict';

/**
 * Delphix Continuous Compliance Engine — REST API v5 client
 * Supports real Delphix Masking Engine (6.0+) with full simulation fallback.
 *
 * Real API base: http://<host>/masking/api/v5
 * Docs: https://maskingdocs.delphix.com/
 */

const http  = require('http');
const https = require('https');

// ─── Simulation Data Store ────────────────────────────────────────────────────

const sim = {
  authToken: 'SIM-' + Math.random().toString(36).slice(2).toUpperCase(),
  environments: [
    { environmentId: 1, environmentName: 'Development', purpose: 'MASK', host: 'dev-db.internal', port: 5432, databaseType: 'POSTGRES' },
    { environmentId: 2, environmentName: 'QA Testing',  purpose: 'MASK', host: 'qa-db.internal',  port: 3306, databaseType: 'MYSQL' },
    { environmentId: 3, environmentName: 'Staging',     purpose: 'MASK', host: 'stg-db.internal', port: 1521, databaseType: 'ORACLE' },
  ],
  connectors: [
    { databaseConnectorId: 1, connectorName: 'Dev Postgres',  environmentId: 1, databaseType: 'POSTGRES', databaseName: 'dev_app', schemaName: 'public', host: 'dev-db.internal', port: 5432 },
    { databaseConnectorId: 2, connectorName: 'QA MySQL',      environmentId: 2, databaseType: 'MYSQL',    databaseName: 'qa_app',  schemaName: 'qa',     host: 'qa-db.internal',  port: 3306 },
    { databaseConnectorId: 3, connectorName: 'File Connector', environmentId: 1, databaseType: 'FILE',    databaseName: 'uploads', schemaName: null,     host: 'localhost',       port: 0 },
  ],
  rulesets: new Map(),
  inventories: new Map(),
  profilingJobs: new Map(),
  maskingJobs: new Map(),
  executions: new Map(),
  fileMetadata: new Map(),
  _nextId: { ruleset: 100, job: 200, exec: 300, file: 400 },
};

// ─── HTTP Helper ──────────────────────────────────────────────────────────────

function httpRequest(opts, body) {
  return new Promise((resolve, reject) => {
    const lib = opts.protocol === 'https:' ? https : http;
    const req = lib.request(opts, res => {
      let data = '';
      res.on('data', c => (data += c));
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(data) });
        } catch {
          resolve({ status: res.statusCode, body: data });
        }
      });
    });
    req.on('error', reject);
    if (body) req.write(typeof body === 'string' ? body : JSON.stringify(body));
    req.end();
  });
}

// ─── DelphixClient ────────────────────────────────────────────────────────────

class DelphixClient {
  /**
   * @param {{ host: string, port: number, username: string, password: string, simulationMode?: boolean }} config
   */
  constructor(config = {}) {
    this.host     = config.host     || 'localhost';
    this.port     = config.port     || 80;
    this.username = config.username || 'admin';
    this.password = config.password || 'Admin-12';
    this.simulation = config.simulationMode !== false; // default simulation
    this.token    = null;
    this.apiBase  = `/masking/api/v5`;
    this.protocol = this.port === 443 ? 'https:' : 'http:';
  }

  // ─── Auth ─────────────────────────────────────────────────────────────────

  async login() {
    if (this.simulation) {
      this.token = sim.authToken;
      return { Authorization: this.token, engineVersion: '6.0.0.0-SIMULATED', engineType: 'MASKING' };
    }
    const res = await this._post('/login', { username: this.username, password: this.password }, false);
    this.token = res.Authorization;
    return res;
  }

  async logout() {
    if (this.simulation) return { loggedOut: true };
    return this._post('/logout', {});
  }

  // ─── Environments ──────────────────────────────────────────────────────────

  async listEnvironments() {
    if (this.simulation) return { responseList: sim.environments, total: sim.environments.length };
    return this._get('/environments');
  }

  async createEnvironment(data) {
    if (this.simulation) {
      const env = { ...data, environmentId: ++sim._nextId.ruleset };
      sim.environments.push(env);
      return env;
    }
    return this._post('/environments', data);
  }

  // ─── Connectors ────────────────────────────────────────────────────────────

  async listConnectors() {
    if (this.simulation) return { responseList: sim.connectors, total: sim.connectors.length };
    return this._get('/database-connectors');
  }

  async testConnector(connectorId) {
    if (this.simulation) return { response: 'Connection Successful', connectorId };
    return this._get(`/database-connectors/${connectorId}/test`);
  }

  async createConnector(data) {
    if (this.simulation) {
      const c = { ...data, databaseConnectorId: ++sim._nextId.ruleset };
      sim.connectors.push(c);
      return c;
    }
    return this._post('/database-connectors', data);
  }

  // ─── Rulesets ──────────────────────────────────────────────────────────────

  async listRulesets() {
    if (this.simulation) {
      const list = [...sim.rulesets.values()];
      return { responseList: list, total: list.length };
    }
    return this._get('/database-rulesets');
  }

  async getRuleset(id) {
    if (this.simulation) return sim.rulesets.get(id) || null;
    return this._get(`/database-rulesets/${id}`);
  }

  async createRuleset(data) {
    if (this.simulation) {
      const id = ++sim._nextId.ruleset;
      const rs = {
        databaseRulesetId: id,
        rulesetName: data.rulesetName || `Ruleset-${id}`,
        databaseConnectorId: data.databaseConnectorId || 3,
        refreshDropsTables: false,
        createdAt: new Date().toISOString(),
        tables: data.tables || [],
      };
      sim.rulesets.set(id, rs);
      return rs;
    }
    return this._post('/database-rulesets', data);
  }

  async updateRuleset(id, data) {
    if (this.simulation) {
      const existing = sim.rulesets.get(id) || { databaseRulesetId: id };
      const updated = { ...existing, ...data };
      sim.rulesets.set(id, updated);
      return updated;
    }
    return this._put(`/database-rulesets/${id}`, data);
  }

  async deleteRuleset(id) {
    if (this.simulation) { sim.rulesets.delete(id); return { success: true }; }
    return this._delete(`/database-rulesets/${id}`);
  }

  // ─── Inventory (column masking config) ────────────────────────────────────

  async getInventory(rulesetId) {
    if (this.simulation) return sim.inventories.get(rulesetId) || { responseList: [], total: 0 };
    return this._get(`/column-metadatas?rulesetId=${rulesetId}`);
  }

  async updateInventoryColumn(columnMetadataId, data) {
    if (this.simulation) return { columnMetadataId, ...data, updated: true };
    return this._put(`/column-metadatas/${columnMetadataId}`, data);
  }

  async bulkUpdateInventory(rulesetId, columns) {
    if (this.simulation) {
      sim.inventories.set(rulesetId, {
        responseList: columns.map((c, i) => ({ columnMetadataId: i + 1, rulesetId, ...c })),
        total: columns.length,
      });
      return { updated: columns.length };
    }
    // Real Delphix: PUT each column individually
    const results = await Promise.all(
      columns.map(col => this._put(`/column-metadatas/${col.columnMetadataId}`, col))
    );
    return { updated: results.length };
  }

  // ─── Algorithms ────────────────────────────────────────────────────────────

  async listAlgorithms() {
    if (this.simulation) {
      return {
        responseList: BUILTIN_ALGORITHMS,
        total: BUILTIN_ALGORITHMS.length,
      };
    }
    return this._get('/algorithms');
  }

  async getAlgorithm(name) {
    if (this.simulation) return BUILTIN_ALGORITHMS.find(a => a.algorithmName === name) || null;
    return this._get(`/algorithms/${name}`);
  }

  async createAlgorithm(data) {
    if (this.simulation) {
      const a = { ...data, algorithmType: data.algorithmType || 'CUSTOM' };
      BUILTIN_ALGORITHMS.push(a);
      return a;
    }
    return this._post('/algorithms', data);
  }

  // ─── Profiling Jobs ────────────────────────────────────────────────────────

  async createProfilingJob(data) {
    if (this.simulation) {
      const id = ++sim._nextId.job;
      const job = {
        profilingJobId: id,
        jobName: data.jobName || `Profile-Job-${id}`,
        rulesetId: data.rulesetId,
        multiTenant: false,
        createdAt: new Date().toISOString(),
        status: 'CREATED',
      };
      sim.profilingJobs.set(id, job);
      return job;
    }
    return this._post('/profiling-jobs', data);
  }

  async executeProfilingJob(jobId) {
    if (this.simulation) {
      const id = ++sim._nextId.exec;
      const exec = {
        executionId: id,
        jobId,
        jobType: 'PROFILING',
        status: 'RUNNING',
        startTime: new Date().toISOString(),
      };
      sim.executions.set(id, exec);
      // Simulate completion after 1.5s
      setTimeout(() => {
        exec.status = 'SUCCEEDED';
        exec.endTime = new Date().toISOString();
      }, 1500);
      return exec;
    }
    return this._post(`/executions`, { jobId, jobType: 'PROFILING' });
  }

  // ─── Masking Jobs ──────────────────────────────────────────────────────────

  async listMaskingJobs() {
    if (this.simulation) {
      const list = [...sim.maskingJobs.values()];
      return { responseList: list, total: list.length };
    }
    return this._get('/masking-jobs');
  }

  async getMaskingJob(id) {
    if (this.simulation) return sim.maskingJobs.get(id) || null;
    return this._get(`/masking-jobs/${id}`);
  }

  async createMaskingJob(data) {
    if (this.simulation) {
      const id = ++sim._nextId.job;
      const job = {
        maskingJobId: id,
        jobName: data.jobName || `Masking-Job-${id}`,
        rulesetId: data.rulesetId,
        feedbackSize: data.feedbackSize || 50000,
        onTheFlyMasking: data.onTheFlyMasking || false,
        multiTenant: false,
        numInputStreams: data.numInputStreams || 1,
        createdAt: new Date().toISOString(),
        status: 'CREATED',
      };
      sim.maskingJobs.set(id, job);
      return job;
    }
    return this._post('/masking-jobs', data);
  }

  async executeMaskingJob(jobId, wsClients) {
    if (this.simulation) {
      const execId = ++sim._nextId.exec;
      const exec = {
        executionId: execId,
        jobId,
        jobType: 'MASKING',
        status: 'RUNNING',
        startTime: new Date().toISOString(),
        rowsMasked: 0,
        rowsTotal: 0,
      };
      sim.executions.set(execId, exec);

      // Simulate step-by-step progress
      this._simulateMaskingProgress(exec, wsClients);

      return exec;
    }
    return this._post(`/executions`, { jobId, jobType: 'MASKING' });
  }

  _simulateMaskingProgress(exec, wsClients) {
    const steps = [
      { pct: 10, msg: 'Connecting to data source…',      rows: 0 },
      { pct: 20, msg: 'Reading schema metadata…',         rows: 0 },
      { pct: 35, msg: 'Loading masking algorithms…',      rows: 0 },
      { pct: 50, msg: 'Masking batch 1/3 (rows 1–5000)…', rows: 5000 },
      { pct: 65, msg: 'Masking batch 2/3 (rows 5001–10000)…', rows: 10000 },
      { pct: 80, msg: 'Masking batch 3/3 (rows 10001–15000)…', rows: 15000 },
      { pct: 90, msg: 'Writing masked output…',           rows: 15000 },
      { pct: 100, msg: 'Generating compliance report…',   rows: 15000 },
    ];

    let i = 0;
    const tick = () => {
      if (i >= steps.length) {
        exec.status    = 'SUCCEEDED';
        exec.endTime   = new Date().toISOString();
        exec.rowsMasked = 15000;
        exec.rowsTotal  = 15000;
        this._broadcast(wsClients, { type: 'masking_complete', executionId: exec.executionId, status: 'SUCCEEDED', rowsMasked: 15000 });
        return;
      }
      const step = steps[i++];
      exec.rowsMasked = step.rows;
      this._broadcast(wsClients, {
        type: 'masking_progress',
        executionId: exec.executionId,
        percentage: step.pct,
        message: step.msg,
        rowsMasked: step.rows,
      });
      setTimeout(tick, 600 + Math.random() * 400);
    };
    setTimeout(tick, 400);
  }

  async getExecution(execId) {
    if (this.simulation) return sim.executions.get(execId) || null;
    return this._get(`/executions/${execId}`);
  }

  async cancelExecution(execId) {
    if (this.simulation) {
      const exec = sim.executions.get(execId);
      if (exec) exec.status = 'CANCELLED';
      return { cancelled: true };
    }
    return this._put(`/executions/${execId}/cancel`, {});
  }

  // ─── File Upload (for local CSV/JSON data) ─────────────────────────────────

  registerFileUpload(filename, columns) {
    const id = ++sim._nextId.file;
    sim.fileMetadata.set(id, { fileMetadataId: id, filename, columns, createdAt: new Date().toISOString() });
    return sim.fileMetadata.get(id);
  }

  // ─── Sensitive Data Findings (profiling results) ──────────────────────────

  async getSensitiveDataFindings(rulesetId) {
    if (this.simulation) {
      const inv = sim.inventories.get(rulesetId);
      return inv || { responseList: [], total: 0 };
    }
    return this._get(`/sensitive-data-findings?rulesetId=${rulesetId}`);
  }

  // ─── Application Settings ─────────────────────────────────────────────────

  async getSystemInfo() {
    if (this.simulation) {
      return {
        version: '6.0.0.0',
        buildTimestamp: '2024-01-15T10:00:00Z',
        platformVersion: '18.0',
        type: 'MASKING',
        masking: true,
        simulationMode: true,
        engineStatus: 'RUNNING',
        uptime: Math.floor(process.uptime()),
      };
    }
    return this._get('/application-settings');
  }

  // ─── HTTP Primitives ──────────────────────────────────────────────────────

  _headers(includeAuth = true) {
    const h = { 'Content-Type': 'application/json', Accept: 'application/json' };
    if (includeAuth && this.token) h['Authorization'] = this.token;
    return h;
  }

  async _get(path) {
    const { body } = await httpRequest({
      hostname: this.host, port: this.port, path: this.apiBase + path,
      method: 'GET', headers: this._headers(), protocol: this.protocol,
    });
    return body;
  }

  async _post(path, data, auth = true) {
    const body = JSON.stringify(data);
    const { body: resp } = await httpRequest({
      hostname: this.host, port: this.port, path: this.apiBase + path,
      method: 'POST', headers: { ...this._headers(auth), 'Content-Length': Buffer.byteLength(body) },
      protocol: this.protocol,
    }, body);
    return resp;
  }

  async _put(path, data) {
    const body = JSON.stringify(data);
    const { body: resp } = await httpRequest({
      hostname: this.host, port: this.port, path: this.apiBase + path,
      method: 'PUT', headers: { ...this._headers(), 'Content-Length': Buffer.byteLength(body) },
      protocol: this.protocol,
    }, body);
    return resp;
  }

  async _delete(path) {
    const { body } = await httpRequest({
      hostname: this.host, port: this.port, path: this.apiBase + path,
      method: 'DELETE', headers: this._headers(), protocol: this.protocol,
    });
    return body;
  }

  _broadcast(wsClients, data) {
    if (!wsClients) return;
    const msg = JSON.stringify(data);
    wsClients.forEach(ws => { try { ws.send(msg); } catch (_) {} });
  }
}

// ─── Built-in Delphix Algorithms ──────────────────────────────────────────────

const BUILTIN_ALGORITHMS = [
  { algorithmName: 'FirstNameLookup',    algorithmType: 'LOOKUP',   category: 'PII',  domain: 'FIRST_NAME',   description: 'Replaces first names from a lookup table' },
  { algorithmName: 'LastNameLookup',     algorithmType: 'LOOKUP',   category: 'PII',  domain: 'LAST_NAME',    description: 'Replaces last names from a lookup table' },
  { algorithmName: 'FullNMLookup',       algorithmType: 'LOOKUP',   category: 'PII',  domain: 'FULL_NAME',    description: 'Replaces full names preserving format' },
  { algorithmName: 'EmailLookup',        algorithmType: 'LOOKUP',   category: 'PII',  domain: 'EMAIL',        description: 'Generates realistic masked email addresses' },
  { algorithmName: 'USstateCodesLookup', algorithmType: 'LOOKUP',   category: 'PII',  domain: 'ADDRESS',      description: 'Replaces US state codes' },
  { algorithmName: 'PhoneUS',            algorithmType: 'PATTERN',  category: 'PII',  domain: 'PHONE',        description: 'Format-preserving US phone number masking' },
  { algorithmName: 'DrivingLicenseUS',   algorithmType: 'PATTERN',  category: 'PII',  domain: 'GOVT_ID',      description: 'Masks US driving license numbers' },
  { algorithmName: 'SSNMask',            algorithmType: 'PATTERN',  category: 'PII',  domain: 'SSN',          description: 'Format-preserving SSN masking (XXX-XX-XXXX)' },
  { algorithmName: 'CCNMask',            algorithmType: 'PATTERN',  category: 'PCI',  domain: 'CREDIT_CARD',  description: 'Luhn-valid credit card number masking' },
  { algorithmName: 'AccountTruncation',  algorithmType: 'TRUNCATE', category: 'PCI',  domain: 'BANK_ACCOUNT', description: 'Keeps last 4 digits of account numbers' },
  { algorithmName: 'SL_HIPAA_ADDRESS',   algorithmType: 'LOOKUP',   category: 'HIPAA', domain: 'ADDRESS',     description: 'HIPAA-compliant address masking' },
  { algorithmName: 'DateShiftFixed',     algorithmType: 'DATESHIFT', category: 'HIPAA', domain: 'DATE',       description: 'Shifts dates by a fixed offset' },
  { algorithmName: 'DateShiftVariable',  algorithmType: 'DATESHIFT', category: 'HIPAA', domain: 'DATE',       description: 'Shifts dates by a random variable offset' },
  { algorithmName: 'IPAnonymize',        algorithmType: 'PATTERN',  category: 'GDPR', domain: 'IP_ADDRESS',   description: 'Zeroes last two octets of IPv4 addresses' },
  { algorithmName: 'SecureHash',         algorithmType: 'HASH',     category: 'GDPR', domain: 'IDENTIFIER',   description: 'SHA-256 hash (first 16 chars)' },
  { algorithmName: 'NullValueLookup',    algorithmType: 'NULLIFY',  category: 'ALL',  domain: 'ANY',          description: 'Replaces values with NULL' },
  { algorithmName: 'RepeatLookup',       algorithmType: 'CONSTANT', category: 'ALL',  domain: 'ANY',          description: 'Replaces all values with a constant' },
  { algorithmName: 'RandomStringLookup', algorithmType: 'RANDOM',   category: 'ALL',  domain: 'ANY',          description: 'Replaces with a random alphanumeric string' },
  { algorithmName: 'RedactionLookup',    algorithmType: 'REDACT',   category: 'ALL',  domain: 'ANY',          description: 'Replaces with REDACTED placeholder' },
  { algorithmName: 'MaskingAlgorithmEx', algorithmType: 'CUSTOM',   category: 'PII',  domain: 'CUSTOM',       description: 'Custom extensible masking algorithm' },
  { algorithmName: 'MultiColumnLookup',  algorithmType: 'LOOKUP',   category: 'PII',  domain: 'MULTI',        description: 'Cross-column consistent masking' },
  { algorithmName: 'SegmentMapping',     algorithmType: 'SEGMENT',  category: 'PII',  domain: 'IDENTIFIER',   description: 'Preserves format while randomizing segments' },
  { algorithmName: 'TokenizationLookup', algorithmType: 'TOKEN',    category: 'PCI',  domain: 'CREDIT_CARD',  description: 'Format-preserving tokenization' },
  { algorithmName: 'MinMaxMasking',      algorithmType: 'RANGE',    category: 'ALL',  domain: 'NUMERIC',      description: 'Keeps value within a specified numeric range' },
  { algorithmName: 'ProceduralName',     algorithmType: 'PROC',     category: 'PII',  domain: 'FULL_NAME',    description: 'Procedurally generated realistic names' },
  { algorithmName: 'FreeTextRedact',     algorithmType: 'NLP',      category: 'PII',  domain: 'FREE_TEXT',    description: 'NLP-based PII detection and redaction in free text' },
];

module.exports = { DelphixClient, BUILTIN_ALGORITHMS };
