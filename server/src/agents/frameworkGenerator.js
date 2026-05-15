// @ts-check
'use strict';

const Anthropic = require('@anthropic-ai/sdk');
const path = require('path');
const fs = require('fs');
const archiver = require('archiver');
const { v4: uuidv4 } = require('uuid');

const SERVER_ROOT = path.join(__dirname, '../..');
const FRAMEWORKS_DIR = path.join(SERVER_ROOT, 'temp', 'frameworks');
if (!fs.existsSync(FRAMEWORKS_DIR)) fs.mkdirSync(FRAMEWORKS_DIR, { recursive: true });

class FrameworkGenerator {
  constructor() {
    this.client = process.env.ANTHROPIC_API_KEY ? new Anthropic() : null;
    /** @type {Map<string, object>} */
    this.store = new Map();
  }

  // ─── Public ───────────────────────────────────────────────────────────────

  async generate({ synthesisResult, crawlResult, schemaResult, baseUrl }) {
    const frameworkId = uuidv4();
    const outDir = path.join(FRAMEWORKS_DIR, frameworkId);
    fs.mkdirSync(outDir, { recursive: true });

    const scenarios = synthesisResult?.scenarios || [];
    const pages = crawlResult?.pages || [];

    /* ── 1. Static files ── */
    const staticFiles = [
      { path: 'package.json',              content: this._packageJson() },
      { path: 'playwright.config.js',      content: this._playwrightConfig(baseUrl) },
      { path: '.env.example',              content: this._envExample(baseUrl) },
      { path: '.gitignore',                content: this._gitignore() },
      { path: 'README.md',                 content: this._readme(baseUrl, scenarios.length, pages.length) },
      { path: 'pages/BasePage.js',         content: this._basePage() },
      { path: 'utils/helpers.js',          content: this._helpers() },
      { path: 'utils/assertions.js',       content: this._assertions() },
      { path: 'fixtures/base-fixture.js',  content: this._baseFixture(baseUrl) },
      { path: 'test-data/data.json',       content: this._testData(scenarios) },
    ];

    /* ── 2. AI-generated page objects ── */
    const pageFiles = this.client
      ? await this._aiPageObjects(pages, baseUrl)
      : this._fallbackPageObjects(pages, baseUrl);

    /* ── 3. AI-generated spec files (one per type) ── */
    const specFiles = this.client
      ? await this._aiSpecFiles(scenarios, pages, baseUrl)
      : this._fallbackSpecFiles(scenarios, baseUrl);

    const allFiles = [...staticFiles, ...pageFiles, ...specFiles];

    /* ── 4. Write to disk ── */
    for (const f of allFiles) {
      const full = path.join(outDir, f.path);
      fs.mkdirSync(path.dirname(full), { recursive: true });
      fs.writeFileSync(full, f.content, 'utf-8');
    }

    /* ── 5. Create ZIP ── */
    const zipPath = path.join(FRAMEWORKS_DIR, `${frameworkId}.zip`);
    await this._zip(outDir, zipPath);

    const record = {
      id: frameworkId,
      outDir,
      zipPath,
      files: allFiles,
      structure: this._tree(allFiles),
      meta: { baseUrl, scenarios: scenarios.length, pages: pages.length, totalFiles: allFiles.length },
    };
    this.store.set(frameworkId, record);
    return record;
  }

  get(id) { return this.store.get(id) || null; }

  // ─── AI page-object generation ─────────────────────────────────────────────

  async _aiPageObjects(pages, baseUrl) {
    if (!pages.length) return [{ path: 'pages/AppPage.js', content: this._genericPage('App', baseUrl) }];

    // Pick top 8 pages; group by role
    const top = pages.slice(0, 8);
    const prompt = `Generate Playwright Page Object Model (POM) classes for these ${top.length} pages.

Base URL: ${baseUrl || 'https://example.com'}

Pages data:
${JSON.stringify(top.map(p => ({
  url: p.url, role: p.pageRole, title: p.title,
  forms: (p.forms || []).map(f => ({
    selector: f.selector,
    inputs: (f.inputs || []).map(i => ({ name: i.name, type: i.type, selector: i.selector, required: i.required })),
    submit: f.submitButton,
  })),
  elements: (p.interactiveElements || []).slice(0, 8),
})), null, 2)}

For EACH page output:
=== FILE: pages/{ClassName}Page.js ===
<full file content using require('./BasePage')>

Rules:
- Extend BasePage
- Constructor: define ALL locators as this.xyz = page.locator('selector')
- One method per form/interaction (e.g. login(), search(), fillContactForm())
- goto() method using relative path
- module.exports = {ClassName}Page
- No imports other than BasePage`;

    const r = await this.client.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 4000,
      messages: [{ role: 'user', content: prompt }],
    });

    return this._parseFileBlocks(r.content[0]?.text || '', 'pages/');
  }

  // ─── AI spec-file generation ───────────────────────────────────────────────

  async _aiSpecFiles(scenarios, pages, baseUrl) {
    const byType = {};
    scenarios.forEach(s => {
      const t = s.type || 'General';
      if (!byType[t]) byType[t] = [];
      byType[t].push(s);
    });

    const results = [];

    for (const [type, items] of Object.entries(byType)) {
      try {
        const folder = type.toLowerCase().replace(/\s+/g, '-');
        const fileName = `tests/${folder}/${folder}-tests.spec.js`;
        const content = await this._aiOneSpec(type, items, pages, baseUrl);
        results.push({ path: fileName, content });
      } catch (err) {
        console.error(`[FrameworkGen] spec ${type}:`, err.message);
        const folder = type.toLowerCase().replace(/\s+/g, '-');
        results.push({
          path: `tests/${folder}/${folder}-tests.spec.js`,
          content: this._fallbackOneSpec(type, items, baseUrl),
        });
      }
    }
    return results;
  }

  async _aiOneSpec(type, scenarios, pages, baseUrl) {
    // Derive available page object class names
    const pageClasses = pages.slice(0, 6).map(p => {
      const role = p.pageRole || 'page';
      return `${role.charAt(0).toUpperCase() + role.slice(1)}Page`;
    });

    const prompt = `Generate a complete Playwright @playwright/test spec file for "${type}" test scenarios.

Base URL: ${baseUrl || 'https://example.com'}
Available Page Objects: ${pageClasses.join(', ')} (import from '../../pages/')

Scenarios (${scenarios.length}):
${JSON.stringify(scenarios.slice(0, 12), null, 2)}

RULES:
- Use const { test, expect } = require('@playwright/test');
- Import and use the Page Object classes
- Wrap each test step with await allure.step('description', async () => { ... })
- Use scenario testData for fill() values
- Use step.selector when available
- Group all tests in test.describe('${type} Tests', () => { ... })
- Include test.beforeEach for common setup
- Export nothing (this is a spec file)
- Use allure from 'allure-playwright' (with try/catch fallback)

Output the FULL file content, starting with the requires.`;

    const r = await this.client.messages.create({
      model: 'claude-sonnet-4-6',
      max_tokens: 4000,
      messages: [{ role: 'user', content: prompt }],
    });

    let text = r.content[0]?.text || '';
    const m = text.match(/```(?:js|javascript|ts)?\n([\s\S]+?)```/);
    if (m) text = m[1];
    return text.trim();
  }

  // ─── Fallback (no Claude) ─────────────────────────────────────────────────

  _fallbackPageObjects(pages, baseUrl) {
    if (!pages.length) return [{ path: 'pages/AppPage.js', content: this._genericPage('App', baseUrl) }];
    return pages.slice(0, 8).map(p => {
      const name = this._className(p.pageRole || p.title || 'Page');
      return { path: `pages/${name}Page.js`, content: this._buildPageObject(name, p) };
    });
  }

  _fallbackSpecFiles(scenarios, baseUrl) {
    const byType = {};
    scenarios.forEach(s => {
      const t = s.type || 'General';
      if (!byType[t]) byType[t] = [];
      byType[t].push(s);
    });
    return Object.entries(byType).map(([type, items]) => {
      const folder = type.toLowerCase().replace(/\s+/g, '-');
      return {
        path: `tests/${folder}/${folder}-tests.spec.js`,
        content: this._fallbackOneSpec(type, items, baseUrl),
      };
    });
  }

  _fallbackOneSpec(type, scenarios, baseUrl) {
    const lines = [
      `// @ts-check`,
      `const { test, expect } = require('@playwright/test');`,
      ``,
      `let allure;`,
      `try { allure = require('allure-playwright').allure; } catch (_) {`,
      `  allure = { step: (n, f) => f(), label: () => {}, severity: () => {}, feature: () => {}, description: () => {} };`,
      `}`,
      ``,
      `test.describe('${type} Tests', () => {`,
      `  test.beforeEach(async ({ page }) => {`,
      `    await page.goto('${baseUrl || '/'}');`,
      `  });`,
      ``,
    ];

    scenarios.forEach(s => {
      lines.push(`  test(${JSON.stringify(`${s.id} - ${s.title}`)}, async ({ page }) => {`);
      lines.push(`    allure.severity('${this._mapPriority(s.priority)}');`);
      lines.push(`    allure.feature(${JSON.stringify(s.category || type)});`);
      if (s.description) lines.push(`    allure.description(${JSON.stringify(s.description)});`);
      lines.push('');

      (s.steps || []).forEach(step => {
        lines.push(`    await allure.step('Step ${step.step}: ${(step.action || '').replace(/'/g, "\\'")}', async () => {`);
        if (step.selector) lines.push(`      ${this._selectorAction(step.action, step.selector)}`);
        else lines.push(`      // ${step.action || 'action'}`);
        if (step.expected) lines.push(`      // Expected: ${step.expected}`);
        lines.push(`    });`);
      });

      lines.push(`  });`);
      lines.push('');
    });

    lines.push('});');
    return lines.join('\n');
  }

  _buildPageObject(name, page) {
    const lines = [
      `// @ts-check`,
      `const BasePage = require('./BasePage');`,
      ``,
      `class ${name}Page extends BasePage {`,
      `  constructor(page) {`,
      `    super(page);`,
    ];

    // Add locators from forms
    const allInputs = (page.forms || []).flatMap(f => f.inputs || []);
    allInputs.forEach(inp => {
      const varName = this._camel(inp.name || inp.type || 'field');
      if (inp.selector) lines.push(`    this.${varName} = page.locator(${JSON.stringify(inp.selector)});`);
    });

    // Submit buttons
    (page.forms || []).forEach((f, i) => {
      if (f.submitButton?.selector) {
        lines.push(`    this.submitBtn${i > 0 ? i : ''} = page.locator(${JSON.stringify(f.submitButton.selector)});`);
      }
    });

    // Interactive elements
    (page.interactiveElements || []).slice(0, 6).forEach(el => {
      if (el.selector) {
        const varName = this._camel(el.text || el.type || 'element');
        lines.push(`    this.${varName} = page.locator(${JSON.stringify(el.selector)});`);
      }
    });

    lines.push(`  }`);
    lines.push('');

    // goto
    const rel = page.url ? new URL(page.url).pathname : '/';
    lines.push(`  async goto() {`);
    lines.push(`    await this.page.goto(${JSON.stringify(rel)});`);
    lines.push(`    await this.waitForLoad();`);
    lines.push(`  }`);

    // form methods
    (page.forms || []).forEach((f, i) => {
      const methodName = `fillForm${i > 0 ? i : ''}`;
      const params = (f.inputs || []).filter(inp => inp.name).map(inp => this._camel(inp.name)).join(', ');
      lines.push('');
      lines.push(`  async ${methodName}({ ${params} } = {}) {`);
      (f.inputs || []).forEach(inp => {
        if (inp.selector && inp.name) {
          lines.push(`    if (${this._camel(inp.name)} !== undefined) await this.page.fill(${JSON.stringify(inp.selector)}, String(${this._camel(inp.name)}));`);
        }
      });
      if (f.submitButton?.selector) {
        lines.push(`    await this.page.click(${JSON.stringify(f.submitButton.selector)});`);
      }
      lines.push(`  }`);
    });

    lines.push(`}`);
    lines.push('');
    lines.push(`module.exports = ${name}Page;`);
    return lines.join('\n');
  }

  _genericPage(name, baseUrl) {
    return `// @ts-check
const BasePage = require('./BasePage');

class ${name}Page extends BasePage {
  constructor(page) {
    super(page);
    // Add your locators here
    // this.myButton = page.locator('#my-button');
  }

  async goto() {
    await this.page.goto('/');
    await this.waitForLoad();
  }
}

module.exports = ${name}Page;
`;
  }

  // ─── Static file templates ────────────────────────────────────────────────

  _packageJson() {
    return JSON.stringify({
      name: 'playwright-automation-framework',
      version: '1.0.0',
      description: 'Playwright Test Automation Framework — generated by RE Agent',
      private: true,
      scripts: {
        test: 'playwright test',
        'test:ui': 'playwright test tests/ui/',
        'test:api': 'playwright test tests/api/',
        'test:security': 'playwright test tests/security/',
        'test:negative': 'playwright test tests/negative/',
        'test:accessibility': 'playwright test tests/accessibility/',
        'test:headed': 'playwright test --headed',
        'test:debug': 'playwright test --debug',
        'allure:generate': 'allure generate allure-results -o allure-report --clean',
        'allure:open': 'allure open allure-report',
        report: 'npm run allure:generate && npm run allure:open',
        install: 'npm install && npx playwright install chromium',
      },
      devDependencies: {
        '@playwright/test': '^1.59.1',
        'allure-playwright': '^3.x',
        'allure-commandline': '^2.x',
        dotenv: '^16.x',
      },
    }, null, 2);
  }

  _playwrightConfig(baseUrl) {
    return `// @ts-check
const { defineConfig, devices } = require('@playwright/test');
require('dotenv').config();

module.exports = defineConfig({
  testDir: './tests',
  timeout: 30_000,
  retries: process.env.CI ? 2 : 1,
  workers: process.env.CI ? 1 : 2,

  reporter: [
    ['allure-playwright', {
      resultsDir: './allure-results',
      suiteTitle: true,
      environmentInfo: {
        framework: 'Playwright ${require('@playwright/test/package.json').version || ''}',
        baseUrl: process.env.BASE_URL || '${baseUrl || ''}',
        generatedBy: 'RE Agent',
      },
    }],
    ['html', { outputFolder: './playwright-report', open: 'never' }],
    ['json', { outputFile: './test-results.json' }],
    ['list'],
  ],

  use: {
    baseURL: process.env.BASE_URL || '${baseUrl || ''}',
    headless: true,
    screenshot: 'only-on-failure',
    video: 'retain-on-failure',
    trace: 'on-first-retry',
    actionTimeout: 10_000,
    navigationTimeout: 30_000,
  },

  projects: [
    {
      name: 'chromium',
      use: { ...devices['Desktop Chrome'] },
    },
    // Uncomment to run on more browsers:
    // { name: 'firefox', use: { ...devices['Desktop Firefox'] } },
    // { name: 'webkit', use: { ...devices['Desktop Safari'] } },
  ],
});
`;
  }

  _envExample(baseUrl) {
    return `# Application Base URL
BASE_URL=${baseUrl || 'https://your-app.com'}

# Test user credentials (update for your environment)
TEST_USERNAME=testuser@example.com
TEST_PASSWORD=TestPassword123!

# Optional: Anthropic API Key for AI-assisted generation
ANTHROPIC_API_KEY=sk-ant-...

# Allure results directory (default: ./allure-results)
ALLURE_RESULTS_DIR=./allure-results
`;
  }

  _gitignore() {
    return `node_modules/
allure-results/
allure-report/
playwright-report/
test-results/
test-results.json
.env
*.zip
`;
  }

  _readme(baseUrl, scenarioCount, pageCount) {
    return `# Playwright Automation Framework

> Auto-generated by **Reverse Engineering Agent** — ${new Date().toLocaleDateString()}

## Overview
- **Base URL:** ${baseUrl || 'https://your-app.com'}
- **Test Scenarios:** ${scenarioCount}
- **Page Objects:** ${pageCount}

## Setup

\`\`\`bash
npm install
npx playwright install chromium
cp .env.example .env   # update with real credentials
\`\`\`

## Running Tests

\`\`\`bash
# Run all tests
npm test

# Run by category
npm run test:ui
npm run test:api
npm run test:security
npm run test:negative
npm run test:accessibility

# Debug mode (headed browser + pause on failure)
npm run test:debug
\`\`\`

## Allure Report

\`\`\`bash
npm run report       # generate + open in browser
npm run allure:generate
npm run allure:open
\`\`\`

## Framework Structure

\`\`\`
├── pages/           Page Object Models (one per app page)
├── tests/           Test spec files (organized by type)
│   ├── ui/
│   ├── api/
│   ├── security/
│   ├── negative/
│   └── accessibility/
├── utils/           Helpers & custom assertions
├── fixtures/        Playwright test fixtures
├── test-data/       Test data (JSON)
├── playwright.config.js
└── .env.example
\`\`\`

## Page Objects

Each page has a class extending \`BasePage\`. Use like:
\`\`\`js
const LoginPage = require('../../pages/LoginPage');

test('login test', async ({ page }) => {
  const lp = new LoginPage(page);
  await lp.goto();
  await lp.fillForm({ username: 'user', password: 'pass' });
});
\`\`\`
`;
  }

  _basePage() {
    return `// @ts-check
'use strict';

/**
 * BasePage — base class for all Page Object Models.
 * All page classes extend this.
 */
class BasePage {
  /** @param {import('@playwright/test').Page} page */
  constructor(page) {
    this.page = page;
  }

  /** Navigate to the given path (relative to baseURL). */
  async goto(path = '/') {
    await this.page.goto(path);
    await this.waitForLoad();
  }

  /** Wait until the page has fully loaded. */
  async waitForLoad() {
    await this.page.waitForLoadState('networkidle');
  }

  /** Take a screenshot with an optional name. */
  async screenshot(name = 'screenshot') {
    return this.page.screenshot({ path: \`screenshots/\${name}-\${Date.now()}.png\` });
  }

  /**
   * Fill a form field by selector.
   * @param {string} selector
   * @param {string} value
   */
  async fill(selector, value) {
    await this.page.fill(selector, String(value));
  }

  /**
   * Click an element.
   * @param {string} selector
   */
  async click(selector) {
    await this.page.click(selector);
  }

  /**
   * Get the text of an element.
   * @param {string} selector
   */
  async getText(selector) {
    return this.page.locator(selector).innerText();
  }

  /**
   * Wait for a URL pattern.
   * @param {string|RegExp} pattern
   */
  async waitForURL(pattern) {
    await this.page.waitForURL(pattern, { timeout: 15_000 });
  }

  /**
   * Check if an element is visible.
   * @param {string} selector
   */
  async isVisible(selector) {
    return this.page.locator(selector).isVisible();
  }
}

module.exports = BasePage;
`;
  }

  _helpers() {
    return `// @ts-check
'use strict';

/**
 * Utility helpers for Playwright tests.
 */

/** Generate a random email address. */
function randomEmail() {
  return \`test_\${Date.now()}_\${Math.random().toString(36).slice(2, 7)}@example.com\`;
}

/** Generate a random string of given length. */
function randomString(length = 8) {
  return Math.random().toString(36).slice(2, 2 + length);
}

/** Pause for a given number of milliseconds (use sparingly). */
function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/**
 * Retry an async function up to \`attempts\` times.
 * @template T
 * @param {() => Promise<T>} fn
 * @param {number} attempts
 * @returns {Promise<T>}
 */
async function retry(fn, attempts = 3) {
  let lastErr;
  for (let i = 0; i < attempts; i++) {
    try { return await fn(); }
    catch (e) { lastErr = e; await sleep(500 * (i + 1)); }
  }
  throw lastErr;
}

/**
 * Wait for a network response matching a URL pattern.
 * @param {import('@playwright/test').Page} page
 * @param {string|RegExp} urlPattern
 * @param {() => Promise<void>} action
 */
async function waitForResponse(page, urlPattern, action) {
  const [response] = await Promise.all([
    page.waitForResponse(r => {
      const url = r.url();
      return typeof urlPattern === 'string' ? url.includes(urlPattern) : urlPattern.test(url);
    }),
    action(),
  ]);
  return response;
}

module.exports = { randomEmail, randomString, sleep, retry, waitForResponse };
`;
  }

  _assertions() {
    return `// @ts-check
'use strict';

const { expect } = require('@playwright/test');

/**
 * Custom assertion helpers that wrap Playwright expect().
 */

/** Assert page URL matches pattern. */
async function assertURL(page, pattern) {
  await expect(page).toHaveURL(pattern);
}

/** Assert element is visible. */
async function assertVisible(locator, message) {
  await expect(locator, message).toBeVisible();
}

/** Assert element contains text. */
async function assertText(locator, text) {
  await expect(locator).toContainText(text);
}

/** Assert API response status. */
async function assertStatus(response, expectedStatus) {
  expect(response.status(), \`Expected status \${expectedStatus}\`).toBe(expectedStatus);
}

/** Assert JSON response has required keys. */
function assertJsonKeys(json, keys) {
  for (const key of keys) {
    expect(json, \`Missing key: \${key}\`).toHaveProperty(key);
  }
}

module.exports = { assertURL, assertVisible, assertText, assertStatus, assertJsonKeys };
`;
  }

  _baseFixture(baseUrl) {
    return `// @ts-check
const { test: base, expect } = require('@playwright/test');

/**
 * Extended test fixture with common setup.
 * Import \`test\` from this file instead of @playwright/test for auto setup.
 *
 * @example
 * const { test, expect } = require('../../fixtures/base-fixture');
 */
const test = base.extend({
  // Automatically navigate to base URL before each test
  page: async ({ page }, use) => {
    // You can add global setup here, e.g. login
    await use(page);
    // Teardown after test
  },

  // Example: authenticated page fixture
  // authenticatedPage: async ({ page }, use) => {
  //   await page.goto('/login');
  //   await page.fill('#username', process.env.TEST_USERNAME || 'admin');
  //   await page.fill('#password', process.env.TEST_PASSWORD || 'admin');
  //   await page.click('button[type="submit"]');
  //   await page.waitForURL(/dashboard/);
  //   await use(page);
  // },
});

module.exports = { test, expect };
`;
  }

  _testData(scenarios) {
    const data = {
      _generated: new Date().toISOString(),
      _scenarios: scenarios.length,
      users: {
        admin: { username: 'admin', password: 'Admin@123', role: 'admin' },
        standard: { username: 'user@example.com', password: 'User@123', role: 'user' },
        invalid: { username: 'invalid@example.com', password: 'wrong', role: 'none' },
      },
      scenarios: {},
    };

    // Collect test data from each scenario
    scenarios.forEach(s => {
      if (s.testData && Object.keys(s.testData).length > 0) {
        data.scenarios[s.id] = s.testData;
      }
    });

    return JSON.stringify(data, null, 2);
  }

  // ─── File parsing ─────────────────────────────────────────────────────────

  /** Parse Claude output containing === FILE: path === blocks */
  _parseFileBlocks(text, defaultFolder = '') {
    const files = [];
    const regex = /===\s*FILE:\s*([^\s=]+)\s*===\n([\s\S]*?)(?====\s*FILE:|$)/g;
    let match;
    while ((match = regex.exec(text)) !== null) {
      let filePath = match[1].trim();
      let content = match[2].trim();
      // Strip markdown code fences
      content = content.replace(/^```(?:js|javascript|ts)?\n/, '').replace(/\n?```$/, '');
      files.push({ path: filePath, content });
    }
    // If no blocks found, treat entire text as one file
    if (files.length === 0 && text.trim()) {
      const stripped = text.replace(/^```(?:js|javascript)?\n/, '').replace(/\n?```$/, '').trim();
      if (stripped) files.push({ path: `${defaultFolder}AppPage.js`, content: stripped });
    }
    return files;
  }

  // ─── ZIP builder ──────────────────────────────────────────────────────────

  _zip(sourceDir, outputPath) {
    return new Promise((resolve, reject) => {
      const output = fs.createWriteStream(outputPath);
      const archive = archiver('zip', { zlib: { level: 6 } });

      output.on('close', resolve);
      archive.on('error', reject);
      archive.pipe(output);
      archive.directory(sourceDir, 'playwright-framework');
      archive.finalize();
    });
  }

  // ─── Tree builder ─────────────────────────────────────────────────────────

  _tree(files) {
    const root = {};
    files.forEach(f => {
      const parts = f.path.split('/');
      let node = root;
      parts.forEach((part, i) => {
        if (i === parts.length - 1) {
          node[part] = { _file: true, path: f.path };
        } else {
          node[part] = node[part] || {};
          node = node[part];
        }
      });
    });
    return root;
  }

  // ─── Utilities ────────────────────────────────────────────────────────────

  _className(str) {
    return (str || 'Page').replace(/[^a-zA-Z0-9]/g, '_')
      .replace(/_+/g, '_')
      .split('_')
      .map(w => w.charAt(0).toUpperCase() + w.slice(1).toLowerCase())
      .join('');
  }

  _camel(str) {
    return (str || 'field').replace(/[^a-zA-Z0-9]/g, '_')
      .split('_')
      .filter(Boolean)
      .map((w, i) => i === 0 ? w.toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1))
      .join('');
  }

  _mapPriority(p) {
    return { High: 'critical', Medium: 'normal', Low: 'minor', Critical: 'blocker' }[p] || 'normal';
  }

  _selectorAction(action, selector) {
    const a = (action || '').toLowerCase();
    if (a.includes('click')) return `await page.click(${JSON.stringify(selector)});`;
    if (a.includes('fill') || a.includes('type') || a.includes('enter')) return `await page.fill(${JSON.stringify(selector)}, 'test-value');`;
    if (a.includes('select')) return `await page.selectOption(${JSON.stringify(selector)}, { index: 0 });`;
    if (a.includes('check')) return `await page.check(${JSON.stringify(selector)});`;
    if (a.includes('visible') || a.includes('verify') || a.includes('assert')) return `await expect(page.locator(${JSON.stringify(selector)})).toBeVisible();`;
    return `await page.locator(${JSON.stringify(selector)}).waitFor({ state: 'visible' });`;
  }
}

module.exports = new FrameworkGenerator();
