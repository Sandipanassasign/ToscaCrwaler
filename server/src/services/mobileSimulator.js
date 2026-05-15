// @ts-check
'use strict';

const fs   = require('fs');
const path = require('path');
const { v4: uuidv4 } = require('uuid');

const DATA_DIR   = path.join(__dirname, '../../data');
const INDEX_FILE = path.join(DATA_DIR, 'mobile-executions-index.json');
if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });

// ═══════════════════════════════════════════════════════════════════════════
//  TD BANK USA — PRE-BUILT TEST SUITES (5 suites × 25 tests = 125 scenarios)
// ═══════════════════════════════════════════════════════════════════════════

const TD_BANK_SUITES = [
  {
    id: 'auth',
    name: 'Authentication & Security',
    description: 'Login, biometrics (FaceID/TouchID), MFA, session management, account lockout',
    category: 'Security',
    color: '#ef4444',
    icon: '🔐',
    platforms: ['iOS', 'Android'],
    estimatedDurationSec: 180,
    scenarios: [
      { id: 'AUTH-01', title: 'Login with valid credentials',              priority: 'Critical', type: 'Positive' },
      { id: 'AUTH-02', title: 'Login with invalid password',               priority: 'Critical', type: 'Negative' },
      { id: 'AUTH-03', title: 'Login with invalid username',               priority: 'High',     type: 'Negative' },
      { id: 'AUTH-04', title: 'FaceID biometric authentication (iOS)',     priority: 'Critical', type: 'Positive' },
      { id: 'AUTH-05', title: 'TouchID biometric authentication (iOS)',    priority: 'Critical', type: 'Positive' },
      { id: 'AUTH-06', title: 'Fingerprint authentication (Android)',      priority: 'Critical', type: 'Positive' },
      { id: 'AUTH-07', title: 'Biometric fallback to PIN/Password',        priority: 'High',     type: 'Positive' },
      { id: 'AUTH-08', title: 'Account lockout after 5 failed attempts',   priority: 'Critical', type: 'Security' },
      { id: 'AUTH-09', title: 'Session timeout — auto logout after idle',  priority: 'High',     type: 'Security' },
      { id: 'AUTH-10', title: 'Logout clears session & cached data',       priority: 'Critical', type: 'Security' },
      { id: 'AUTH-11', title: 'Remember device registration prompt',       priority: 'Medium',   type: 'Positive' },
      { id: 'AUTH-12', title: 'SMS two-factor authentication (OTP)',       priority: 'Critical', type: 'Positive' },
      { id: 'AUTH-13', title: 'Email two-factor authentication (OTP)',     priority: 'High',     type: 'Positive' },
      { id: 'AUTH-14', title: 'Invalid OTP code rejection',               priority: 'High',     type: 'Negative' },
      { id: 'AUTH-15', title: 'OTP expiry (5-minute timeout)',             priority: 'High',     type: 'Security' },
      { id: 'AUTH-16', title: 'Password reset via registered email',       priority: 'High',     type: 'Positive' },
      { id: 'AUTH-17', title: 'Password reset with security questions',    priority: 'High',     type: 'Positive' },
      { id: 'AUTH-18', title: 'New password complexity validation',        priority: 'High',     type: 'Validation' },
      { id: 'AUTH-19', title: 'PIN setup and change flow',                priority: 'High',     type: 'Positive' },
      { id: 'AUTH-20', title: 'Biometric enrollment from settings',        priority: 'Medium',   type: 'Positive' },
      { id: 'AUTH-21', title: 'Trusted device management page',           priority: 'Medium',   type: 'Positive' },
      { id: 'AUTH-22', title: 'Force re-authentication for sensitive ops', priority: 'Critical', type: 'Security' },
      { id: 'AUTH-23', title: 'Deep link authentication flow',             priority: 'Medium',   type: 'Positive' },
      { id: 'AUTH-24', title: 'SSO — single sign-on across TD apps',      priority: 'High',     type: 'Positive' },
      { id: 'AUTH-25', title: 'App background — secure screen overlay',    priority: 'Critical', type: 'Security' },
    ],
  },
  {
    id: 'accounts',
    name: 'Account Management & Dashboard',
    description: 'Balance display, transaction history, account details, statements, spending insights',
    category: 'Functional',
    color: '#3b82f6',
    icon: '🏦',
    platforms: ['iOS', 'Android'],
    estimatedDurationSec: 200,
    scenarios: [
      { id: 'ACCT-01', title: 'View checking account balance',            priority: 'Critical', type: 'Positive' },
      { id: 'ACCT-02', title: 'View savings account balance',             priority: 'Critical', type: 'Positive' },
      { id: 'ACCT-03', title: 'View credit card balance & available credit', priority: 'Critical', type: 'Positive' },
      { id: 'ACCT-04', title: 'Multi-account overview dashboard',         priority: 'Critical', type: 'Positive' },
      { id: 'ACCT-05', title: 'Account number masking (last 4 visible)',  priority: 'High',     type: 'Security' },
      { id: 'ACCT-06', title: 'Transaction history — last 30 days',       priority: 'Critical', type: 'Positive' },
      { id: 'ACCT-07', title: 'Transaction history — custom date range',  priority: 'High',     type: 'Positive' },
      { id: 'ACCT-08', title: 'Transaction search by merchant name',      priority: 'High',     type: 'Positive' },
      { id: 'ACCT-09', title: 'Transaction search by amount range',       priority: 'High',     type: 'Positive' },
      { id: 'ACCT-10', title: 'Transaction detail view with merchant info',priority: 'High',    type: 'Positive' },
      { id: 'ACCT-11', title: 'Pending transactions displayed separately', priority: 'High',    type: 'Positive' },
      { id: 'ACCT-12', title: 'Account statements — monthly PDF download', priority: 'High',   type: 'Positive' },
      { id: 'ACCT-13', title: 'E-statements enrollment / paper opt-out',  priority: 'Medium',   type: 'Positive' },
      { id: 'ACCT-14', title: 'Account nickname set and display',         priority: 'Low',      type: 'Positive' },
      { id: 'ACCT-15', title: 'Routing number reveal with biometric auth', priority: 'High',   type: 'Security' },
      { id: 'ACCT-16', title: 'Low balance alert configuration',          priority: 'High',     type: 'Positive' },
      { id: 'ACCT-17', title: 'Large transaction alert setup',            priority: 'High',     type: 'Positive' },
      { id: 'ACCT-18', title: 'Spending category breakdown chart',        priority: 'Medium',   type: 'Positive' },
      { id: 'ACCT-19', title: 'Monthly spending trend chart',             priority: 'Medium',   type: 'Positive' },
      { id: 'ACCT-20', title: 'Year-to-date income vs expenses',          priority: 'Medium',   type: 'Positive' },
      { id: 'ACCT-21', title: 'Scroll performance — 500 transactions',    priority: 'High',     type: 'Performance' },
      { id: 'ACCT-22', title: 'Pull-to-refresh updates balance',          priority: 'High',     type: 'Positive' },
      { id: 'ACCT-23', title: 'Account filter by type (chequing/savings)', priority: 'Medium',  type: 'Positive' },
      { id: 'ACCT-24', title: 'Investment account portfolio view',        priority: 'Medium',   type: 'Positive' },
      { id: 'ACCT-25', title: 'Offline mode — cached balance display',    priority: 'High',     type: 'Resilience' },
    ],
  },
  {
    id: 'transfers',
    name: 'Transfers, Payments & Mobile Deposit',
    description: 'Internal/external transfers, bill pay, mobile deposit, e-transfer, wire transfers',
    category: 'Functional',
    color: '#10b981',
    icon: '💸',
    platforms: ['iOS', 'Android'],
    estimatedDurationSec: 240,
    scenarios: [
      { id: 'TRF-01', title: 'Internal transfer between own accounts',    priority: 'Critical', type: 'Positive' },
      { id: 'TRF-02', title: 'External ACH bank transfer',               priority: 'Critical', type: 'Positive' },
      { id: 'TRF-03', title: 'Domestic wire transfer flow',              priority: 'High',     type: 'Positive' },
      { id: 'TRF-04', title: 'Zelle — send money by email',             priority: 'Critical', type: 'Positive' },
      { id: 'TRF-05', title: 'Zelle — send money by phone number',      priority: 'Critical', type: 'Positive' },
      { id: 'TRF-06', title: 'Transfer with insufficient funds rejected', priority: 'Critical', type: 'Negative' },
      { id: 'TRF-07', title: 'Transfer daily limit enforcement',         priority: 'Critical', type: 'Security' },
      { id: 'TRF-08', title: 'Scheduled future-dated transfer',          priority: 'High',     type: 'Positive' },
      { id: 'TRF-09', title: 'Recurring weekly/monthly transfer setup',  priority: 'High',     type: 'Positive' },
      { id: 'TRF-10', title: 'Cancel pending scheduled transfer',        priority: 'High',     type: 'Positive' },
      { id: 'TRF-11', title: 'Bill pay — add new payee',                priority: 'High',     type: 'Positive' },
      { id: 'TRF-12', title: 'Bill pay — schedule one-time payment',    priority: 'Critical', type: 'Positive' },
      { id: 'TRF-13', title: 'Bill pay — set up autopay (recurring)',    priority: 'High',     type: 'Positive' },
      { id: 'TRF-14', title: 'Bill pay — payment history view',         priority: 'Medium',   type: 'Positive' },
      { id: 'TRF-15', title: 'Bill pay — edit and delete payee',        priority: 'Medium',   type: 'Positive' },
      { id: 'TRF-16', title: 'Mobile deposit — capture cheque front',   priority: 'Critical', type: 'Positive' },
      { id: 'TRF-17', title: 'Mobile deposit — capture cheque back',    priority: 'Critical', type: 'Positive' },
      { id: 'TRF-18', title: 'Mobile deposit — amount entry & confirm',  priority: 'Critical', type: 'Positive' },
      { id: 'TRF-19', title: 'Mobile deposit — duplicate cheque detection', priority: 'High', type: 'Security' },
      { id: 'TRF-20', title: 'Mobile deposit — blurry image rejection',  priority: 'High',    type: 'Negative' },
      { id: 'TRF-21', title: 'Transfer confirmation with biometric sign', priority: 'High',   type: 'Security' },
      { id: 'TRF-22', title: 'Transfer receipt generation & sharing',    priority: 'Medium',   type: 'Positive' },
      { id: 'TRF-23', title: 'International wire — SWIFT/IBAN entry',   priority: 'High',     type: 'Positive' },
      { id: 'TRF-24', title: 'Transfer memo/note field validation',      priority: 'Low',      type: 'Validation' },
      { id: 'TRF-25', title: 'Transfer cut-off time validation (5 PM ET)', priority: 'High',  type: 'Validation' },
    ],
  },
  {
    id: 'cards',
    name: 'Card Management & Controls',
    description: 'Debit/credit card lock/unlock, Apple Pay, Google Pay, travel notifications, rewards',
    category: 'Functional',
    color: '#8b5cf6',
    icon: '💳',
    platforms: ['iOS', 'Android'],
    estimatedDurationSec: 210,
    scenarios: [
      { id: 'CARD-01', title: 'View debit card details & status',         priority: 'High',     type: 'Positive' },
      { id: 'CARD-02', title: 'Lock debit card instantly',               priority: 'Critical', type: 'Positive' },
      { id: 'CARD-03', title: 'Unlock debit card',                       priority: 'Critical', type: 'Positive' },
      { id: 'CARD-04', title: 'Report lost/stolen debit card',           priority: 'Critical', type: 'Positive' },
      { id: 'CARD-05', title: 'Request replacement debit card',          priority: 'High',     type: 'Positive' },
      { id: 'CARD-06', title: 'View credit card details & APR',          priority: 'High',     type: 'Positive' },
      { id: 'CARD-07', title: 'Lock credit card instantly',              priority: 'Critical', type: 'Positive' },
      { id: 'CARD-08', title: 'Unlock credit card',                      priority: 'Critical', type: 'Positive' },
      { id: 'CARD-09', title: 'Report lost/stolen credit card',          priority: 'Critical', type: 'Positive' },
      { id: 'CARD-10', title: 'Set international travel notification',   priority: 'High',     type: 'Positive' },
      { id: 'CARD-11', title: 'Card PIN change via app',                 priority: 'High',     type: 'Positive' },
      { id: 'CARD-12', title: 'Transaction alert toggle on/off',         priority: 'High',     type: 'Positive' },
      { id: 'CARD-13', title: 'Contactless payments enable/disable',     priority: 'High',     type: 'Positive' },
      { id: 'CARD-14', title: 'International transactions enable/disable', priority: 'High',  type: 'Security' },
      { id: 'CARD-15', title: 'Daily ATM withdrawal limit adjustment',   priority: 'High',     type: 'Positive' },
      { id: 'CARD-16', title: 'Merchant category spend controls',        priority: 'Medium',   type: 'Positive' },
      { id: 'CARD-17', title: 'Add debit card to Apple Pay (iOS)',       priority: 'High',     type: 'Positive' },
      { id: 'CARD-18', title: 'Add debit card to Google Pay (Android)',  priority: 'High',     type: 'Positive' },
      { id: 'CARD-19', title: 'Add credit card to Apple Pay (iOS)',      priority: 'High',     type: 'Positive' },
      { id: 'CARD-20', title: 'View credit card rewards balance',        priority: 'Medium',   type: 'Positive' },
      { id: 'CARD-21', title: 'Redeem rewards points for statement credit', priority: 'High', type: 'Positive' },
      { id: 'CARD-22', title: 'Credit card statement — current cycle',   priority: 'High',     type: 'Positive' },
      { id: 'CARD-23', title: 'Autopay setup — minimum vs full payment', priority: 'High',    type: 'Positive' },
      { id: 'CARD-24', title: 'Minimum payment due date display',        priority: 'High',     type: 'Positive' },
      { id: 'CARD-25', title: 'Dispute a transaction flow',              priority: 'Critical', type: 'Positive' },
    ],
  },
  {
    id: 'accessibility',
    name: 'Accessibility, Security & Compliance',
    description: 'ADA/WCAG 2.1 AA, screen reader, GDPR/CCPA, network resilience, security controls',
    category: 'Compliance',
    color: '#f59e0b',
    icon: '♿',
    platforms: ['iOS', 'Android'],
    estimatedDurationSec: 160,
    scenarios: [
      { id: 'A11Y-01', title: 'VoiceOver (iOS) — all screens navigable', priority: 'Critical', type: 'Accessibility' },
      { id: 'A11Y-02', title: 'TalkBack (Android) — all screens navigable', priority: 'Critical', type: 'Accessibility' },
      { id: 'A11Y-03', title: 'Minimum touch target size (44×44 pt)',    priority: 'High',     type: 'Accessibility' },
      { id: 'A11Y-04', title: 'Color contrast ratio ≥ 4.5:1 (WCAG AA)', priority: 'High',     type: 'Accessibility' },
      { id: 'A11Y-05', title: 'Dynamic text size — largest accessibility', priority: 'High',  type: 'Accessibility' },
      { id: 'A11Y-06', title: 'High contrast mode support',              priority: 'High',     type: 'Accessibility' },
      { id: 'A11Y-07', title: 'Switch control navigation (iOS)',         priority: 'Medium',   type: 'Accessibility' },
      { id: 'A11Y-08', title: 'No internet connection — error messaging', priority: 'Critical', type: 'Resilience' },
      { id: 'A11Y-09', title: 'Slow network — graceful degradation',    priority: 'High',     type: 'Resilience' },
      { id: 'A11Y-10', title: 'Server 503 — user-friendly error page',  priority: 'High',     type: 'Resilience' },
      { id: 'A11Y-11', title: 'App crash recovery — state preservation', priority: 'High',    type: 'Resilience' },
      { id: 'A11Y-12', title: 'Screenshot prevention on sensitive screens', priority: 'Critical', type: 'Security' },
      { id: 'A11Y-13', title: 'Secure keyboard for PIN/password fields', priority: 'Critical', type: 'Security' },
      { id: 'A11Y-14', title: 'Jailbreak/root detection (deny access)',  priority: 'Critical', type: 'Security' },
      { id: 'A11Y-15', title: 'SSL certificate pinning validation',      priority: 'Critical', type: 'Security' },
      { id: 'A11Y-16', title: 'Input validation — XSS script injection', priority: 'Critical', type: 'Security' },
      { id: 'A11Y-17', title: 'Input validation — SQL injection attempt', priority: 'Critical', type: 'Security' },
      { id: 'A11Y-18', title: 'Data encryption at rest — PII fields',   priority: 'Critical', type: 'Security' },
      { id: 'A11Y-19', title: 'GDPR — personal data export request',    priority: 'High',     type: 'Compliance' },
      { id: 'A11Y-20', title: 'CCPA — opt out of data sharing',         priority: 'High',     type: 'Compliance' },
      { id: 'A11Y-21', title: 'Cookie consent on first app launch',     priority: 'High',     type: 'Compliance' },
      { id: 'A11Y-22', title: 'Regulatory disclosure acceptance log',   priority: 'High',     type: 'Compliance' },
      { id: 'A11Y-23', title: 'Biometric data not stored on server',    priority: 'Critical', type: 'Privacy' },
      { id: 'A11Y-24', title: 'ATM finder — location permission handling', priority: 'Medium', type: 'Positive' },
      { id: 'A11Y-25', title: 'Push notification permission & delivery', priority: 'Medium',  type: 'Positive' },
    ],
  },
];

// ═══════════════════════════════════════════════════════════════════════════
//  STEP TEMPLATES — realistic per-test execution steps
// ═══════════════════════════════════════════════════════════════════════════

const STEP_TEMPLATES = {
  Positive:      ['Launch app', 'Wait for home screen', 'Navigate to feature', 'Interact with element', 'Assert expected state', 'Capture screenshot', 'Verify data displayed', 'Return to home'],
  Negative:      ['Launch app', 'Wait for home screen', 'Navigate to feature', 'Enter invalid data', 'Trigger error condition', 'Assert error message shown', 'Verify no data changed', 'Capture screenshot'],
  Security:      ['Launch app', 'Verify security context', 'Attempt restricted action', 'Assert access denied / protection active', 'Verify audit log entry', 'Capture screenshot'],
  Validation:    ['Launch app', 'Navigate to form', 'Enter boundary/invalid value', 'Trigger validation', 'Assert validation message', 'Verify field state', 'Capture screenshot'],
  Accessibility: ['Launch app', 'Enable assistive technology', 'Navigate to screen via accessibility', 'Verify focus order & labels', 'Assert all elements accessible', 'Capture accessibility tree'],
  Resilience:    ['Launch app', 'Simulate failure condition', 'Observe app behavior', 'Assert graceful handling', 'Verify recovery path', 'Capture screenshot'],
  Performance:   ['Launch app', 'Start performance timer', 'Execute operation', 'Stop timer', 'Assert duration < threshold', 'Log metrics'],
  Compliance:    ['Launch app', 'Navigate to compliance feature', 'Trigger compliance action', 'Assert proper handling', 'Verify audit record', 'Capture evidence screenshot'],
  Privacy:       ['Launch app', 'Navigate to privacy settings', 'Verify data handling', 'Assert encryption / masking', 'Verify no sensitive data logged'],
};

// ═══════════════════════════════════════════════════════════════════════════
//  SIMULATOR ENGINE
// ═══════════════════════════════════════════════════════════════════════════

class MobileSimulator {
  constructor() {
    this.executions = new Map();
    this._loadIndex();
  }

  getSuites() { return TD_BANK_SUITES; }
  getSuite(id) { return TD_BANK_SUITES.find(s => s.id === id); }

  // ── Persistence ────────────────────────────────────────────────────────────

  _loadIndex() {
    try {
      if (!fs.existsSync(INDEX_FILE)) return;
      const saved = JSON.parse(fs.readFileSync(INDEX_FILE, 'utf-8'));
      (saved || []).forEach(e => this.executions.set(e.id, { ...e, logs: [] }));
      console.log(`[MobileSimulator] Loaded ${this.executions.size} past executions.`);
    } catch (err) {
      console.warn('[MobileSimulator] Could not load index:', err.message);
    }
  }

  _saveIndex() {
    try {
      const toSave = [...this.executions.values()]
        .filter(e => ['completed', 'completed_with_failures'].includes(e.status))
        .sort((a, b) => b.startTime - a.startTime)
        .slice(0, 200);
      fs.writeFileSync(INDEX_FILE, JSON.stringify(toSave, null, 2), 'utf-8');
    } catch (err) {
      console.warn('[MobileSimulator] Could not save index:', err.message);
    }
  }

  // ── Public API ─────────────────────────────────────────────────────────────

  getExecution(id) { return this.executions.get(id) || null; }
  listExecutions() {
    return [...this.executions.values()]
      .sort((a, b) => b.startTime - a.startTime)
      .map(e => this._summary(e));
  }

  /**
   * Start a simulation run.
   * @param {{ suiteIds: string[], platform: string, deviceName: string, osVersion: string, appVersion: string, passRate?: number }} opts
   */
  async runSimulation({ suiteIds, platform, deviceName, osVersion, appVersion, passRate = 88 }, wsClients) {
    const execId   = uuidv4();
    const suites   = (suiteIds || []).map(id => TD_BANK_SUITES.find(s => s.id === id)).filter(Boolean);
    if (suites.length === 0) throw new Error('No valid suites selected');

    const execution = {
      id:          execId,
      platform,
      deviceName,
      osVersion,
      appVersion:  appVersion || '15.3.2',
      suiteIds,
      suiteNames:  suites.map(s => s.name),
      status:      'running',
      startTime:   Date.now(),
      endTime:     null,
      duration:    null,
      logs:        [],
      suiteResults: [],
      summary:     { total: 0, passed: 0, failed: 0, skipped: 0, blocked: 0 },
    };

    this.executions.set(execId, execution);
    this._broadcast(wsClients, { type: 'mobile_started', executionId: execId, suiteCount: suites.length });

    // Run pipeline asynchronously
    this._runPipeline(execution, suites, passRate, wsClients).catch(err => {
      execution.status = 'error';
      execution.error  = err.message;
      this._broadcast(wsClients, { type: 'mobile_error', executionId: execId, error: err.message });
    });

    return { executionId: execId, status: 'started', totalTests: suites.reduce((s, suite) => s + suite.scenarios.length, 0) };
  }

  // ── Pipeline ───────────────────────────────────────────────────────────────

  async _runPipeline(execution, suites, passRate, wsClients) {
    const { id: execId, platform, deviceName, osVersion, appVersion } = execution;

    this._log(execution, wsClients, `📱 TD Bank Mobile Test Simulation`, 'info');
    this._log(execution, wsClients, `   Platform : ${platform} ${osVersion}`, 'info');
    this._log(execution, wsClients, `   Device   : ${deviceName}`, 'info');
    this._log(execution, wsClients, `   App      : TD Bank USA v${appVersion}`, 'info');
    this._log(execution, wsClients, `   Suites   : ${suites.length} selected`, 'info');
    this._log(execution, wsClients, `   Total    : ${suites.reduce((s, x) => s + x.scenarios.length, 0)} test cases`, 'info');
    this._log(execution, wsClients, `─────────────────────────────────────────`, 'info');

    await this._delay(800);
    this._log(execution, wsClients, `🚀 Appium server connected — ${platform} WebDriver session active`, 'success');
    this._log(execution, wsClients, `📲 Launching TD Bank app on ${deviceName}…`, 'info');
    await this._delay(1200);
    this._log(execution, wsClients, `✅ App launched — Home screen displayed`, 'success');
    await this._delay(400);

    let globalPassed = 0, globalFailed = 0, globalSkipped = 0, globalBlocked = 0;
    const suiteResults = [];

    for (let si = 0; si < suites.length; si++) {
      const suite = suites[si];
      this._log(execution, wsClients, `\n📋 Suite ${si + 1}/${suites.length}: ${suite.name}`, 'info');
      this._log(execution, wsClients, `   ${suite.description}`, 'info');

      const suiteResult = {
        suiteId:   suite.id,
        suiteName: suite.name,
        color:     suite.color,
        icon:      suite.icon,
        tests:     [],
        passed:    0, failed: 0, skipped: 0,
        startTime: Date.now(),
      };

      for (let ti = 0; ti < suite.scenarios.length; ti++) {
        const scenario = suite.scenarios[ti];
        const steps    = STEP_TEMPLATES[scenario.type] || STEP_TEMPLATES.Positive;

        this._log(execution, wsClients, `\n  ▶ [${ti + 1}/${suite.scenarios.length}] ${scenario.id}: ${scenario.title}`, 'info');

        // Broadcast progress update
        this._broadcast(wsClients, {
          type:        'mobile_progress',
          executionId: execId,
          suiteIndex:  si,
          testIndex:   ti,
          testId:      scenario.id,
          testTitle:   scenario.title,
          totalTests:  suite.scenarios.length,
        });

        const testResult = await this._runTest(scenario, steps, passRate, execution, wsClients);
        suiteResult.tests.push(testResult);

        if (testResult.status === 'passed')  { suiteResult.passed++;  globalPassed++;  }
        if (testResult.status === 'failed')  { suiteResult.failed++;  globalFailed++;  }
        if (testResult.status === 'skipped') { suiteResult.skipped++; globalSkipped++; }

        // Update running totals
        execution.summary = {
          total:   globalPassed + globalFailed + globalSkipped + globalBlocked,
          passed:  globalPassed, failed: globalFailed,
          skipped: globalSkipped, blocked: globalBlocked,
        };
      }

      suiteResult.endTime  = Date.now();
      suiteResult.duration = suiteResult.endTime - suiteResult.startTime;
      suiteResults.push(suiteResult);

      const rate = Math.round((suiteResult.passed / suite.scenarios.length) * 100);
      this._log(execution, wsClients,
        `  ✅ Suite done — ${suiteResult.passed}/${suite.scenarios.length} passed (${rate}%)`,
        suiteResult.failed === 0 ? 'success' : 'warn'
      );
    }

    // Finalize
    execution.suiteResults = suiteResults;
    execution.summary      = { total: globalPassed + globalFailed + globalSkipped + globalBlocked, passed: globalPassed, failed: globalFailed, skipped: globalSkipped, blocked: globalBlocked };
    execution.status       = globalFailed === 0 ? 'completed' : 'completed_with_failures';
    execution.endTime      = Date.now();
    execution.duration     = execution.endTime - execution.startTime;

    const overallRate = Math.round((globalPassed / (execution.summary.total || 1)) * 100);
    this._log(execution, wsClients, `\n════════════════════════════════════════`, 'info');
    this._log(execution, wsClients, `📊 FINAL RESULTS — TD Bank Mobile Tests`, 'info');
    this._log(execution, wsClients, `   Total   : ${execution.summary.total}`, 'info');
    this._log(execution, wsClients, `   Passed  : ${globalPassed} ✅`, 'success');
    this._log(execution, wsClients, `   Failed  : ${globalFailed} ❌`, globalFailed > 0 ? 'error' : 'info');
    this._log(execution, wsClients, `   Skipped : ${globalSkipped} ⏭`, 'info');
    this._log(execution, wsClients, `   Pass Rate: ${overallRate}%`, overallRate >= 90 ? 'success' : 'warn');
    this._log(execution, wsClients, `   Duration : ${((execution.duration) / 1000).toFixed(1)}s`, 'info');

    this._saveIndex();

    this._broadcast(wsClients, {
      type:        'mobile_complete',
      executionId: execId,
      summary:     execution.summary,
      suiteResults,
      duration:    execution.duration,
      status:      execution.status,
      passRate:    overallRate,
    });
  }

  async _runTest(scenario, steps, passRate, execution, wsClients) {
    const startTime = Date.now();

    // Determine status
    const rand   = Math.random() * 100;
    const status = rand < passRate
      ? 'passed'
      : rand < passRate + 6 ? 'skipped' : 'failed';

    // Simulate step execution
    for (const step of steps) {
      this._log(execution, wsClients, `     → ${step}`, 'info');
      await this._delay(80 + Math.random() * 180);
    }

    const duration = Date.now() - startTime;

    if (status === 'passed') {
      this._log(execution, wsClients, `     ✅ PASSED (${duration}ms)`, 'success');
    } else if (status === 'failed') {
      const err = this._randomError(scenario.type);
      this._log(execution, wsClients, `     ❌ FAILED — ${err} (${duration}ms)`, 'error');
      return { id: scenario.id, title: scenario.title, priority: scenario.priority, type: scenario.type, status, duration, error: err };
    } else {
      this._log(execution, wsClients, `     ⏭  SKIPPED — dependency not met (${duration}ms)`, 'warn');
    }

    return { id: scenario.id, title: scenario.title, priority: scenario.priority, type: scenario.type, status, duration, error: null };
  }

  _randomError(type) {
    const errors = {
      Positive:      ['Element not found within timeout', 'Assertion failed: expected text not visible', 'App crashed during interaction', 'Network timeout waiting for response'],
      Negative:      ['Error message not displayed as expected', 'Form submitted despite invalid input', 'Missing validation message'],
      Security:      ['Security control bypassed', 'Sensitive data exposed in screenshot', 'Session not invalidated on logout'],
      Accessibility: ['Element missing accessibility label', 'Focus order incorrect', 'Color contrast ratio below 4.5:1'],
      Resilience:    ['App froze on network error', 'No error message displayed', 'App did not recover from crash'],
      Performance:   ['Operation exceeded 3s threshold', 'Memory leak detected', 'Frame drop below 60fps'],
      Compliance:    ['Consent not recorded', 'Audit log missing entry', 'Regulatory disclosure not shown'],
    };
    const pool = errors[type] || errors.Positive;
    return pool[Math.floor(Math.random() * pool.length)];
  }

  // ── Utilities ──────────────────────────────────────────────────────────────

  _delay(ms) { return new Promise(r => setTimeout(r, ms)); }

  _log(execution, wsClients, message, level = 'info') {
    const entry = { time: Date.now(), message, level };
    execution.logs.push(entry);
    this._broadcast(wsClients, { type: 'mobile_log', executionId: execution.id, message, level });
  }

  _broadcast(wsClients, data) {
    if (!wsClients) return;
    const msg = JSON.stringify(data);
    wsClients.forEach(ws => { try { ws.send(msg); } catch (_) {} });
  }

  _summary(e) {
    return {
      id:          e.id,
      platform:    e.platform,
      deviceName:  e.deviceName,
      osVersion:   e.osVersion,
      appVersion:  e.appVersion,
      suiteIds:    e.suiteIds,
      suiteNames:  e.suiteNames,
      status:      e.status,
      startTime:   e.startTime,
      endTime:     e.endTime,
      duration:    e.duration,
      summary:     e.summary,
      suiteResults: (e.suiteResults || []).map(sr => ({
        suiteId:   sr.suiteId,
        suiteName: sr.suiteName,
        color:     sr.color,
        icon:      sr.icon,
        passed:    sr.passed,
        failed:    sr.failed,
        skipped:   sr.skipped,
        duration:  sr.duration,
        tests:     sr.tests || [],
      })),
    };
  }
}

module.exports = new MobileSimulator();
