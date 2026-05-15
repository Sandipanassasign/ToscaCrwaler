// @ts-check
'use strict';

const { spawn } = require('child_process');
const fs   = require('fs');
const path = require('path');
const vm   = require('vm');
const { v4: uuidv4 } = require('uuid');

const SERVER_ROOT  = path.join(__dirname, '../..');
const TEMP_BASE    = path.join(SERVER_ROOT, 'temp', 'executions');
const DATA_DIR     = path.join(SERVER_ROOT, 'data');
const INDEX_FILE   = path.join(DATA_DIR, 'executions-index.json');
const NODE_MODULES = path.join(SERVER_ROOT, 'node_modules');

// Playwright CLI — run via node (avoids Windows shell path-with-spaces issue)
const PLAYWRIGHT_CLI = path.join(NODE_MODULES, '@playwright', 'test', 'cli.js');

// Ensure directories exist at startup
[TEMP_BASE, DATA_DIR].forEach(d => { if (!fs.existsSync(d)) fs.mkdirSync(d, { recursive: true }); });

class PlaywrightExecutor {
  constructor() {
    /** @type {Map<string, object>} In-memory cache of current/active executions */
    this.executions = new Map();
    // Load persisted history from disk on startup
    this._loadIndex();
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  DISK PERSISTENCE — index file keeps execution metadata forever
  // ═══════════════════════════════════════════════════════════════════════════

  _loadIndex() {
    try {
      if (!fs.existsSync(INDEX_FILE)) return;
      const raw   = fs.readFileSync(INDEX_FILE, 'utf-8');
      const saved = JSON.parse(raw);
      (saved || []).forEach(entry => {
        // Only restore if the report directory still exists on disk
        const alive = entry.execDir && fs.existsSync(entry.execDir);
        this.executions.set(entry.id, {
          ...entry,
          logs: [],          // don't reload logs — too large
          _persisted: true,  // mark so we can distinguish from live runs
          _dirAlive: alive,
        });
      });
      console.log(`[Executor] Loaded ${this.executions.size} executions from history index.`);
    } catch (err) {
      console.warn('[Executor] Could not load executions index:', err.message);
    }
  }

  _saveIndex() {
    try {
      // Serialize completed executions only (skip running/error states)
      const toSave = [...this.executions.values()]
        .filter(e => ['passed', 'completed_with_failures'].includes(e.status))
        .map(e => ({
          id:              e.id,
          suiteName:       e.suiteName       || 'Playwright Run',
          startTime:       e.startTime,
          endTime:         e.endTime,
          duration:        e.duration,
          status:          e.status,
          results:         e.results,
          allureAvailable: e.allureAvailable,
          execDir:         e.execDir,
          allureReportDir: e.allureReportDir,
          pwReportDir:     e.pwReportDir,
          reportUrl:       e.reportUrl,
          usedFramework:   e.usedFramework || false,
        }))
        // Newest first, keep up to 200 entries
        .sort((a, b) => b.startTime - a.startTime)
        .slice(0, 200);

      fs.writeFileSync(INDEX_FILE, JSON.stringify(toSave, null, 2), 'utf-8');
    } catch (err) {
      console.warn('[Executor] Could not save executions index:', err.message);
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  PUBLIC API
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Start an async test execution.
   * @param {{
   *   scriptContent: string,
   *   baseUrl?: string,
   *   options?: object,
   *   wsClients?: Map<string,any>,
   *   frameworkDir?: string,
   *   suiteName?: string,
   * }} opts
   */
  async execute({ scriptContent, baseUrl, options = {}, wsClients, frameworkDir, suiteName }) {
    const executionId = uuidv4();

    // Syntax-check the script before writing to disk
    scriptContent = this._validateScript(scriptContent);

    // Decide working directory
    let execDir, allureResultsDir, allureReportDir, pwReportDir, configPath;
    const useFramework = frameworkDir && fs.existsSync(frameworkDir);

    if (useFramework) {
      execDir          = frameworkDir;
      allureResultsDir = path.join(execDir, 'allure-results');
      allureReportDir  = path.join(execDir, 'allure-report', executionId);
      pwReportDir      = path.join(execDir, 'playwright-report', executionId);

      const testsDir = path.join(execDir, 'tests', 'execution');
      fs.mkdirSync(testsDir, { recursive: true });
      fs.writeFileSync(path.join(testsDir, 'run.spec.js'), scriptContent, 'utf-8');

      const executionConfig = this._buildConfig({ baseUrl, allureResultsDir, pwReportDir, options, testDir: './tests' });
      configPath = path.join(execDir, `playwright.exec.${executionId}.js`);
      fs.writeFileSync(configPath, executionConfig, 'utf-8');
    } else {
      execDir          = path.join(TEMP_BASE, executionId);
      allureResultsDir = path.join(execDir, 'allure-results');
      allureReportDir  = path.join(execDir, 'allure-report');
      pwReportDir      = path.join(execDir, 'playwright-report');
      configPath       = path.join(execDir, 'playwright.config.js');

      fs.mkdirSync(path.join(execDir, 'tests'), { recursive: true });
      fs.mkdirSync(allureResultsDir, { recursive: true });
      fs.writeFileSync(path.join(execDir, 'tests', 'generated.spec.js'), scriptContent, 'utf-8');
      fs.writeFileSync(configPath, this._buildConfig({ baseUrl, allureResultsDir, pwReportDir, options }), 'utf-8');
    }

    fs.mkdirSync(allureResultsDir, { recursive: true });

    const execution = {
      id:              executionId,
      suiteName:       suiteName || 'Playwright Run',
      status:          'running',
      startTime:       Date.now(),
      endTime:         null,
      duration:        null,
      logs:            [],
      results:         null,
      allureReportDir,
      pwReportDir,
      execDir,
      configPath,
      allureAvailable: false,
      error:           null,
      usedFramework:   useFramework,
      reportUrl:       null,
      _persisted:      false,
      _dirAlive:       true,
    };

    this.executions.set(executionId, execution);

    this._runPipeline(execution, wsClients).catch(err => {
      execution.status = 'error';
      execution.error  = err.message;
      this._broadcast(wsClients, { type: 'playwright_error', executionId, error: err.message });
    });

    return { executionId, status: 'started' };
  }

  getExecution(id) { return this.executions.get(id) || null; }

  /**
   * Return full execution history sorted newest-first.
   * Each entry includes reportUrl for direct browser access.
   */
  listExecutions() {
    return [...this.executions.values()]
      .sort((a, b) => (b.startTime || 0) - (a.startTime || 0))
      .map(e => this._summary(e));
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  PIPELINE
  // ═══════════════════════════════════════════════════════════════════════════

  async _runPipeline(execution, wsClients) {
    const { id: executionId, execDir, configPath } = execution;

    this._log(execution, wsClients, `🚀 Starting — "${execution.suiteName}"`, 'info');
    this._log(execution, wsClients, `📁 Working directory: ${execDir}`, 'info');

    if (!fs.existsSync(PLAYWRIGHT_CLI)) {
      this._log(execution, wsClients, '❌ Playwright CLI not found. Run: npm install @playwright/test', 'error');
      execution.status  = 'error';
      execution.results = { total: 0, passed: 0, failed: 0, skipped: 0, suites: [] };
      return;
    }

    const exitCode = await this._runPlaywright(execution, execDir, configPath, wsClients);
    execution.exitCode = exitCode;

    // Parse JSON results
    const resultsFile = path.join(execDir, 'test-results.json');
    if (fs.existsSync(resultsFile)) {
      try {
        execution.results = this._parsePlaywrightJson(JSON.parse(fs.readFileSync(resultsFile, 'utf-8')));
      } catch (_) {
        execution.results = { total: 0, passed: 0, failed: 0, skipped: 0, suites: [] };
      }
    } else {
      execution.results = { total: 0, passed: 0, failed: 0, skipped: 0, suites: [] };
    }

    // Generate Allure HTML report
    const allureOk           = await this._generateAllureReport(execution, wsClients);
    execution.allureAvailable = allureOk;
    execution.status          = exitCode === 0 ? 'passed' : 'completed_with_failures';
    execution.endTime         = Date.now();
    execution.duration        = execution.endTime - execution.startTime;

    const reportUrl = allureOk
      ? `/api/playwright/report/${executionId}/index.html`
      : `/api/playwright/pw-report/${executionId}/index.html`;

    execution.reportUrl = reportUrl;

    this._log(execution, wsClients,
      `✅ Done — ${execution.results.passed} passed, ${execution.results.failed} failed (${((execution.duration || 0) / 1000).toFixed(1)}s)`,
      'success'
    );

    // ── Persist to disk ────────────────────────────────────────────────────
    this._saveIndex();

    this._broadcast(wsClients, {
      type:            'playwright_complete',
      executionId,
      results:         execution.results,
      reportUrl,
      allureAvailable: allureOk,
      duration:        execution.duration,
      status:          execution.status,
      suiteName:       execution.suiteName,
    });
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  PLAYWRIGHT RUNNER
  // ═══════════════════════════════════════════════════════════════════════════

  _runPlaywright(execution, execDir, configPath, wsClients) {
    return new Promise(resolve => {
      this._log(execution, wsClients, `▶  node "${PLAYWRIGHT_CLI}" test --config "${configPath}"`, 'info');

      const child = spawn(
        process.execPath,
        [PLAYWRIGHT_CLI, 'test', '--config', configPath, '--output', path.join(execDir, 'test-artifacts')],
        {
          cwd:   execDir,
          shell: false,
          env: {
            ...process.env,
            NODE_PATH:    NODE_MODULES,
            FORCE_COLOR:  '0',
            NODE_OPTIONS: '--require module --experimental-vm-modules',
          },
        }
      );

      child.stdout.on('data', data => {
        data.toString().split('\n').filter(l => l.trim()).forEach(line => {
          this._log(execution, wsClients, line, 'info');
        });
      });

      child.stderr.on('data', data => {
        data.toString().split('\n').filter(l => l.trim()).forEach(line => {
          this._log(execution, wsClients, line, 'warn');
        });
      });

      child.on('close',  code => { resolve(code ?? 1); });
      child.on('error',  err  => { this._log(execution, wsClients, `❌ ${err.message}`, 'error'); resolve(1); });
    });
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  ALLURE REPORT GENERATION
  // ═══════════════════════════════════════════════════════════════════════════

  async _generateAllureReport(execution, wsClients) {
    const { allureResultsDir, allureReportDir } = execution;

    if (!fs.existsSync(allureResultsDir)) return false;
    const resultFiles = fs.readdirSync(allureResultsDir)
      .filter(f => f.endsWith('-result.json') || f.endsWith('.xml'));

    if (resultFiles.length === 0) {
      this._log(execution, wsClients, '⚠️  No Allure result files — using Playwright HTML report', 'warn');
      return false;
    }

    this._log(execution, wsClients, `📊 Generating Allure report (${resultFiles.length} result files)…`, 'info');

    try {
      const allure = require('allure-commandline');
      fs.mkdirSync(allureReportDir, { recursive: true });

      await new Promise((resolve, reject) => {
        const proc  = allure(['generate', allureResultsDir, '--output', allureReportDir, '--clean']);
        const timer = setTimeout(() => { proc.kill?.(); reject(new Error('allure generate timed out')); }, 60000);
        proc.on('close', code => { clearTimeout(timer); code === 0 ? resolve() : reject(new Error(`exit ${code}`)); });
        proc.on('error', reject);
      });

      const ok = fs.existsSync(path.join(allureReportDir, 'index.html'));
      this._log(execution, wsClients, ok ? '✅ Allure report ready' : '⚠️  Allure index.html missing', ok ? 'success' : 'warn');
      return ok;
    } catch (err) {
      this._log(execution, wsClients, `⚠️  Allure skipped (${err.message}) — Playwright HTML report available`, 'warn');
      return false;
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  SYNTAX VALIDATION
  // ═══════════════════════════════════════════════════════════════════════════

  _validateScript(scriptContent) {
    try {
      new vm.Script(scriptContent);
      return scriptContent;
    } catch (syntaxErr) {
      let s = scriptContent.trimEnd();
      s = s.replace(/\n[^\n]*['"`][^\n]*$/, '');
      const opens  = (s.match(/\{/g) || []).length;
      const closes = (s.match(/\}/g) || []).length;
      const diff   = opens - closes;
      if (diff > 0) s += '\n' + Array(diff).fill('});').join('\n');
      try {
        new vm.Script(s);
        console.warn('[Executor] Script auto-repaired.');
        return s;
      } catch (_) {
        throw new Error(
          `Script syntax error (could not auto-repair): ${syntaxErr.message}. Please regenerate.`
        );
      }
    }
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  CONFIG BUILDER
  // ═══════════════════════════════════════════════════════════════════════════

  _buildConfig({ baseUrl, allureResultsDir, pwReportDir, options = {}, testDir = './tests' }) {
    const jstr        = v => JSON.stringify(String(v).replace(/\\/g, '/'));
    const workerCount = options.workers || 1;
    const isParallel  = workerCount > 1;

    // Pick device profile based on browser choice
    const deviceMap = {
      chromium: 'Desktop Chrome',
      firefox:  'Desktop Firefox',
      webkit:   'Desktop Safari',
    };
    const deviceName = deviceMap[options.browser] || 'Desktop Chrome';

    return `// @ts-check
// Auto-generated by RE Agent — Playwright Execution Config
// Workers: ${workerCount} | Parallel: ${isParallel} | Browser: ${options.browser || 'chromium'}
const { defineConfig, devices } = require(${JSON.stringify(path.join(NODE_MODULES, '@playwright', 'test'))});

module.exports = defineConfig({
  testDir: ${JSON.stringify(testDir)},

  // ── Parallelism ─────────────────────────────────────────────────────────
  // fullyParallel: true  → tests inside a single file run concurrently
  // workers: N           → N browser processes run simultaneously
  fullyParallel: ${isParallel},
  workers: ${workerCount},

  // ── Reliability ─────────────────────────────────────────────────────────
  timeout: ${options.timeout || 30000},
  retries: ${options.retries ?? (isParallel ? 0 : 1)},
  // forbidOnly ensures CI fails if test.only accidentally committed
  forbidOnly: !!process.env.CI,

  reporter: [
    ['allure-playwright', {
      resultsDir: ${jstr(allureResultsDir)},
      suiteTitle: true,
      environmentInfo: {
        framework:   'Playwright',
        baseUrl:     ${JSON.stringify(baseUrl || '')},
        workers:     '${workerCount}',
        parallel:    '${isParallel}',
        generatedBy: 'RE Agent',
        nodeVersion: ${JSON.stringify(process.version)},
      },
    }],
    ['html', { outputFolder: ${jstr(pwReportDir)}, open: 'never' }],
    ['json', { outputFile: './test-results.json' }],
    ['line'],
  ],

  use: {
    baseURL: ${JSON.stringify(baseUrl || '')},
    headless: ${options.headless !== false},

    // Artifacts — capture only on failure to keep parallel runs fast
    screenshot: 'only-on-failure',
    video:      'retain-on-failure',
    trace:      ${isParallel ? "'off'" : "'on-first-retry'"},

    // Timeouts
    actionTimeout:     ${options.actionTimeout     || 10000},
    navigationTimeout: ${options.navigationTimeout || 30000},

    // Each parallel worker gets its own isolated browser context
    // so there is no shared state between concurrent tests
    contextOptions: {
      ignoreHTTPSErrors: true,
    },
  },

  projects: [
    {
      name: ${JSON.stringify(options.browser || 'chromium')},
      use: {
        ...devices[${JSON.stringify(deviceName)}],
        // Viewport for consistent screenshots across workers
        viewport: { width: 1280, height: 720 },
      },
    },
  ],
});
`;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  RESULT PARSING
  // ═══════════════════════════════════════════════════════════════════════════

  _parsePlaywrightJson(raw) {
    const stats = raw?.stats || {};
    return {
      total:    (stats.expected || 0) + (stats.unexpected || 0) + (stats.skipped || 0),
      passed:   stats.expected   || 0,
      failed:   stats.unexpected || 0,
      skipped:  stats.skipped    || 0,
      flaky:    stats.flaky      || 0,
      duration: stats.duration   || 0,
      suites: (raw?.suites || []).map(suite => ({
        title: suite.title || suite.file || 'Suite',
        tests: this._flattenSpecs(suite.specs || []),
      })),
    };
  }

  _flattenSpecs(specs) {
    return (specs || []).map(spec => {
      const r = spec.tests?.[0]?.results?.[0] || {};
      return {
        title:    spec.title,
        status:   spec.ok ? 'passed' : (r.status || 'failed'),
        duration: r.duration || 0,
        error:    r.error?.message || null,
        retry:    r.retry || 0,
      };
    });
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  UTILITIES
  // ═══════════════════════════════════════════════════════════════════════════

  _log(execution, wsClients, message, level = 'info') {
    const entry = { time: Date.now(), message, level };
    execution.logs.push(entry);
    this._broadcast(wsClients, { type: 'playwright_log', executionId: execution.id, message, level });
  }

  _broadcast(wsClients, data) {
    if (!wsClients) return;
    const msg = JSON.stringify(data);
    wsClients.forEach(ws => { try { ws.send(msg); } catch (_) {} });
  }

  _summary(e) {
    return {
      id:              e.id,
      suiteName:       e.suiteName       || 'Playwright Run',
      status:          e.status,
      startTime:       e.startTime,
      endTime:         e.endTime,
      duration:        e.duration,
      results:         e.results,
      allureAvailable: e.allureAvailable,
      reportUrl:       e.reportUrl,
      usedFramework:   e.usedFramework   || false,
    };
  }
}

module.exports = new PlaywrightExecutor();
