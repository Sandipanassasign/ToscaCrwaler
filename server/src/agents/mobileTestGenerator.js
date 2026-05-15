'use strict';

const Anthropic = require('@anthropic-ai/sdk');

const client = new Anthropic({ apiKey: process.env.ANTHROPIC_API_KEY });

// ─── TD Bank USA App capability presets ───────────────────────────────────────
const CAPABILITY_PRESETS = {
  ios: {
    platformName: 'iOS',
    automationName: 'XCUITest',
    bundleId: 'com.tdbank.ios.mobile',
    appPackage: null,
    appActivity: null,
  },
  android: {
    platformName: 'Android',
    automationName: 'UiAutomator2',
    bundleId: null,
    appPackage: 'com.tdbank.android.mobile',
    appActivity: '.MainActivity',
  },
};

// ─── Locator strategies per platform ──────────────────────────────────────────
const LOCATOR_GUIDE = {
  ios: `
  // iOS XCUITest locator hierarchy (prefer in this order):
  // 1. driver.$('~accessibilityId')              — most stable
  // 2. driver.$('XCUIElementTypeButton[label="..."]')
  // 3. driver.$('-ios predicate string:name CONTAINS "..."')
  // 4. driver.$('-ios class chain:**/XCUIElementTypeTextField')
`,
  android: `
  // Android UiAutomator2 locator hierarchy (prefer in this order):
  // 1. driver.$('~accessibilityId')              — most stable
  // 2. driver.$('id=com.tdbank.android.mobile:id/elementId')
  // 3. driver.$('android=new UiSelector().text("...")')
  // 4. driver.$('android=new UiSelector().className("android.widget.EditText")')
`,
};

// ─── Common Appium helper snippets ────────────────────────────────────────────
const HELPERS = `
// ─── Helpers ──────────────────────────────────────────────────────────────────
async function waitForElement(driver, selector, timeout = 10000) {
  const el = await driver.$(selector);
  await el.waitForDisplayed({ timeout });
  return el;
}

async function tapElement(driver, selector, timeout = 10000) {
  const el = await waitForElement(driver, selector, timeout);
  await el.click();
}

async function typeText(driver, selector, text, clear = true) {
  const el = await waitForElement(driver, selector);
  if (clear) await el.clearValue();
  await el.setValue(text);
}

async function hideKeyboard(driver) {
  try { await driver.hideKeyboard(); } catch (_) { /* keyboard already hidden */ }
}

async function scrollToElement(driver, selector) {
  const el = await driver.$(selector);
  await driver.execute('mobile: scroll', { element: el.elementId, toVisible: true });
  return el;
}

async function takeScreenshot(driver, name) {
  await driver.saveScreenshot(\`./screenshots/\${name}_\${Date.now()}.png\`);
}

async function assertText(driver, selector, expected) {
  const el = await waitForElement(driver, selector);
  const text = await el.getText();
  expect(text).toContain(expected);
}

async function isElementDisplayed(driver, selector) {
  try {
    const el = await driver.$(selector);
    return await el.isDisplayed();
  } catch (_) { return false; }
}
`;

// ─── Suite system-prompt template ─────────────────────────────────────────────
function buildSystemPrompt(platform) {
  return `You are a senior TD Bank mobile test automation engineer specializing in Appium WebdriverIO with ${platform === 'ios' ? 'XCUITest' : 'UiAutomator2'} for the TD Bank USA native mobile application.

Generate production-quality WebdriverIO Appium test scripts following these STRICT rules:

FRAMEWORK REQUIREMENTS:
- Use WebdriverIO v9 with Appium 2.x driver
- Use async/await throughout — NO callbacks
- Every test in its own \`it()\` block inside a \`describe()\`
- Use \`before()\` hook to initialize driver, \`after()\` to quit
- Import: const { remote } = require('webdriverio');

LOCATOR STRATEGY (use in priority order):
${platform === 'ios' ? `1. Accessibility ID: driver.$('~accessibilityId')
2. Predicate: driver.$('-ios predicate string:name == "element"')
3. Class chain: driver.$('-ios class chain:**/XCUIElementTypeButton')` : `1. Accessibility ID: driver.$('~accessibilityId')
2. Resource ID: driver.$('id=com.tdbank.android.mobile:id/elementId')
3. UiSelector: driver.$('android=new UiSelector().text("Login")')`}

ASSERTION PATTERNS:
- Use built-in WebdriverIO expect() matchers
- expect(element).toBeDisplayed()
- expect(element).toHaveText('...')
- expect(element).toBeEnabled()
- Always assert AFTER action, never assume success

TD BANK APP SPECIFICS:
- Login: username='testuser@td.com', password='TDBank@2024'
- App flows: Login → Dashboard → Account Details → Transactions
- Biometric: TouchID/FaceID available via driver.execute('mobile: biometricMatch')
- Session timeout: 5 minutes inactivity
- OTP field: 6-digit numeric
- Account numbers always masked (last 4 visible): ****1234

QUALITY RULES:
- Each test must be INDEPENDENT (no state sharing between tests)
- Include explicit waits — NO implicit sleeps unless absolutely necessary
- Use waitForDisplayed({ timeout: 10000 }) before interacting
- Add descriptive comments for complex interactions
- Include error recovery where appropriate
- Generate EXACTLY the number of tests requested — no more, no less`;
}

// Step templates per test type (mirrors mobileSimulator.js STEP_TEMPLATES)
const STEP_TEMPLATES = {
  Positive:      ['Launch app', 'Wait for home screen', 'Navigate to feature', 'Interact with element', 'Assert expected state', 'Capture screenshot', 'Verify data displayed'],
  Negative:      ['Launch app', 'Wait for home screen', 'Navigate to feature', 'Enter invalid data', 'Trigger error condition', 'Assert error message shown', 'Verify no data changed'],
  Security:      ['Launch app', 'Verify security context', 'Attempt restricted action', 'Assert access denied / protection active', 'Verify audit log entry', 'Capture screenshot'],
  Validation:    ['Launch app', 'Navigate to form', 'Enter boundary/invalid value', 'Trigger validation', 'Assert validation message', 'Verify field state'],
  Accessibility: ['Launch app', 'Enable assistive technology', 'Navigate to screen via accessibility', 'Verify focus order & labels', 'Assert all elements accessible'],
  Resilience:    ['Launch app', 'Simulate failure condition', 'Observe app behavior', 'Assert graceful handling', 'Verify recovery path'],
  Performance:   ['Launch app', 'Start performance timer', 'Execute operation', 'Stop timer', 'Assert duration < threshold', 'Log metrics'],
  Compliance:    ['Launch app', 'Navigate to compliance feature', 'Trigger compliance action', 'Assert proper handling', 'Verify audit record'],
  Privacy:       ['Launch app', 'Navigate to privacy settings', 'Verify data handling', 'Assert encryption / masking'],
};

// ─── Per-suite user prompt ─────────────────────────────────────────────────────
function buildUserPrompt(suite, platform, scenarios) {
  const caps = CAPABILITY_PRESETS[platform];
  const locGuide = LOCATOR_GUIDE[platform];

  return `Generate a complete WebdriverIO Appium test file for the following TD Bank USA mobile test suite.

SUITE: ${suite.name}
PLATFORM: ${caps.platformName}
AUTOMATION ENGINE: ${caps.automationName}
SCENARIO COUNT: ${scenarios.length}

CAPABILITY CONFIGURATION:
\`\`\`javascript
const capabilities = {
  platformName: '${caps.platformName}',
  'appium:automationName': '${caps.automationName}',
  ${platform === 'ios'
    ? `'appium:bundleId': '${caps.bundleId}',
  'appium:deviceName': 'iPhone 15 Pro',
  'appium:platformVersion': '17.0',`
    : `'appium:appPackage': '${caps.appPackage}',
  'appium:appActivity': '${caps.appActivity}',
  'appium:deviceName': 'Pixel 7',
  'appium:platformVersion': '14',`}
  'appium:noReset': true,
  'appium:fullReset': false,
  'appium:newCommandTimeout': 120,
};
\`\`\`

${locGuide}

TEST SCENARIOS TO IMPLEMENT:
${scenarios.map((s, i) => `${i + 1}. [${s.id}] ${s.title || s.name} (Type: ${s.type})`).join('\n')}

DETAILED SCENARIO DESCRIPTIONS:
${scenarios.map(s => {
  const steps = STEP_TEMPLATES[s.type] || STEP_TEMPLATES.Positive;
  const title = s.title || s.name;
  return `
### ${s.id}: ${title}
- Priority: ${s.priority}
- Type: ${s.type}
- Steps: ${steps.join(' → ')}
- Expected: Verify ${title.toLowerCase()} completes successfully`;
}).join('\n')}

OUTPUT FORMAT:
Generate a complete, runnable .js file including:
1. Require statements
2. Capabilities constant
3. Helper functions (inline — no external imports)
4. describe('${suite.name}', () => { ... }) with all ${scenarios.length} it() blocks
5. Each test: driver init in before(), quit in after(), full action sequence, assertions

Start directly with the code — no markdown fences, no explanations.`;
}

// ─── Main generator class ─────────────────────────────────────────────────────
class MobileTestGenerator {
  /**
   * Generate Appium WebdriverIO script for a single TD Bank test suite.
   * @param {object} suite   — from TD_BANK_SUITES in mobileSimulator.js
   * @param {string} platform — 'ios' | 'android'
   * @returns {Promise<{ scriptContent: string, scenarioCount: number, linesOfCode: number }>}
   */
  async generateSuiteScript(suite, platform = 'android') {
    const scenarios = suite.scenarios;

    const systemPrompt = buildSystemPrompt(platform);
    const userPrompt = buildUserPrompt(suite, platform, scenarios);

    let scriptContent;

    try {
      const response = await client.messages.create({
        model: 'claude-sonnet-4-6',
        max_tokens: 8096,
        system: systemPrompt,
        messages: [{ role: 'user', content: userPrompt }],
      });

      scriptContent = response.content[0]?.text || '';

      // Strip any accidental markdown fences
      scriptContent = scriptContent
        .replace(/^```(?:javascript|js)?\n?/m, '')
        .replace(/\n?```\s*$/m, '')
        .trim();
    } catch (err) {
      console.error('[MobileTestGenerator] Claude API error:', err.message);
      // Fallback: generate a skeletal script from templates
      scriptContent = this._buildFallbackScript(suite, platform, scenarios);
    }

    // Inject shared helpers if not already present
    if (!scriptContent.includes('async function waitForElement')) {
      const insertAt = scriptContent.indexOf('\ndescribe(');
      if (insertAt !== -1) {
        scriptContent = scriptContent.slice(0, insertAt) + '\n' + HELPERS + scriptContent.slice(insertAt);
      }
    }

    const linesOfCode = scriptContent.split('\n').length;
    return { scriptContent, scenarioCount: scenarios.length, linesOfCode };
  }

  /**
   * Generate scripts for multiple suites (parallel via Promise.allSettled).
   * @param {object[]} suites    — array of suite objects
   * @param {string}   platform  — 'ios' | 'android'
   * @returns {Promise<object[]>} — array of { suiteId, suiteName, scriptContent, ... }
   */
  async generateMultipleSuites(suites, platform = 'android') {
    const results = await Promise.allSettled(
      suites.map(suite => this.generateSuiteScript(suite, platform))
    );

    return results.map((result, idx) => {
      const suite = suites[idx];
      if (result.status === 'fulfilled') {
        return {
          suiteId: suite.id,
          suiteName: suite.name,
          fileName: `${suite.id}-${platform}.spec.js`,
          ...result.value,
        };
      } else {
        console.error(`[MobileTestGenerator] Failed to generate ${suite.name}:`, result.reason?.message);
        const fallback = this._buildFallbackScript(suite, platform, suite.scenarios);
        return {
          suiteId: suite.id,
          suiteName: suite.name,
          fileName: `${suite.id}-${platform}.spec.js`,
          scriptContent: fallback,
          scenarioCount: suite.scenarios.length,
          linesOfCode: fallback.split('\n').length,
          error: result.reason?.message,
        };
      }
    });
  }

  // ── Private: fallback skeleton when Claude is unavailable ─────────────────
  _buildFallbackScript(suite, platform, scenarios) {
    const caps = CAPABILITY_PRESETS[platform];
    const testsCode = scenarios.map(s => {
      const title = (s.title || s.name || s.id).replace(/'/g, "\\'");
      const steps = STEP_TEMPLATES[s.type] || STEP_TEMPLATES.Positive;
      return `
  it('${s.id}: ${title}', async () => {
    // Type: ${s.type}
    // Steps: ${steps.join(' → ')}
    await driver.activateApp(${platform === 'ios' ? `'${caps.bundleId}'` : `'${caps.appPackage}'`});
    await driver.waitUntil(async () => {
      return await isElementDisplayed(driver, '~appLoaded');
    }, { timeout: 15000, timeoutMsg: 'App did not load in time' });

    // TODO: implement test steps
    ${steps.map((step, i) => `// Step ${i + 1}: ${step}`).join('\n    ')}

    // Assert
    const statusEl = await driver.$('~testStatus');
    await expect(statusEl).toBeDisplayed();
  });`;
    }).join('\n');

    return `'use strict';
const { remote } = require('webdriverio');

// ─── TD Bank USA — ${suite.name} ────────────────────────────────────────────────
// Platform: ${caps.platformName} | Automation: ${caps.automationName}
// Generated: ${new Date().toISOString()}

const CAPABILITIES = {
  platformName: '${caps.platformName}',
  'appium:automationName': '${caps.automationName}',
  ${platform === 'ios'
    ? `'appium:bundleId': '${caps.bundleId}',
  'appium:deviceName': 'iPhone 15 Pro',
  'appium:platformVersion': '17.0',`
    : `'appium:appPackage': '${caps.appPackage}',
  'appium:appActivity': '${caps.appActivity}',
  'appium:deviceName': 'Pixel 7',
  'appium:platformVersion': '14',`}
  'appium:noReset': true,
  'appium:newCommandTimeout': 120,
};

const WDIO_OPTIONS = {
  hostname: process.env.APPIUM_HOST || '127.0.0.1',
  port: parseInt(process.env.APPIUM_PORT || '4723'),
  path: '/wd/hub',
  capabilities: CAPABILITIES,
  logLevel: 'warn',
};

const TEST_USER = {
  username: 'testuser@td.com',
  password: 'TDBank@2024',
  accountLast4: '1234',
};

${HELPERS}

describe('${suite.name}', () => {
  let driver;

  before(async () => {
    driver = await remote(WDIO_OPTIONS);
    await driver.setImplicitTimeout(0); // use explicit waits only
  });

  after(async () => {
    if (driver) await driver.deleteSession();
  });

  afterEach(async function () {
    if (this.currentTest.state === 'failed') {
      await takeScreenshot(driver, this.currentTest.title.replace(/\\s+/g, '_'));
    }
  });
${testsCode}
});
`;
  }
}

module.exports = new MobileTestGenerator();
