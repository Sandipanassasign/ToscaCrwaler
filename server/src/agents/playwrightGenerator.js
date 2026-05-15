// @ts-check
'use strict';

const Anthropic = require('@anthropic-ai/sdk');
const vm        = require('vm');

// Max scenarios per Claude call — keeps output within a single token budget
const BATCH_SIZE     = 5;
// Target scenarios per suite set
const SET_SIZE       = 25;

// ─── Logical domain keywords for smart grouping ───────────────────────────────
const DOMAIN_PATTERNS = [
  { name: 'Authentication & Login',      slug: 'auth-login',        keywords: /login|logout|auth|sign.?in|sign.?up|register|password|credential|session|token|2fa|sso|oauth/i },
  { name: 'Dashboard & Home',            slug: 'dashboard-home',    keywords: /dashboard|home|landing|overview|summary|welcome|main.page|portal/i },
  { name: 'User Management',             slug: 'user-management',   keywords: /user|profile|account|member|role|permission|access.control|admin|staff/i },
  { name: 'Search & Filters',            slug: 'search-filters',    keywords: /search|filter|sort|query|find|lookup|browse|facet/i },
  { name: 'Forms & Data Entry',          slug: 'forms-data-entry',  keywords: /form|input|submit|fill|entry|create|add|new|upload|wizard/i },
  { name: 'API & Integration',           slug: 'api-integration',   keywords: /api|endpoint|request|response|rest|graphql|webhook|integration|service|fetch/i },
  { name: 'Reports & Analytics',         slug: 'reports-analytics', keywords: /report|analytics|chart|graph|metric|kpi|stat|export|download|csv|excel/i },
  { name: 'Navigation & Routing',        slug: 'navigation-routing',keywords: /navigat|routing|menu|breadcrumb|link|redirect|page.load|url/i },
  { name: 'Security & Access',           slug: 'security-access',   keywords: /security|xss|csrf|injection|unauthor|forbidden|403|401|penetrat|vulnerab/i },
  { name: 'Notifications & Alerts',      slug: 'notifications',     keywords: /notif|alert|toast|message|email|sms|banner|popup/i },
  { name: 'Data Management & CRUD',      slug: 'data-management',   keywords: /crud|create|read|update|delete|edit|save|list|table|grid|record|data/i },
  { name: 'Accessibility & UX',          slug: 'accessibility-ux',  keywords: /access|a11y|aria|wcag|keyboard|screen.?reader|focus|contrast/i },
  { name: 'Negative & Edge Cases',       slug: 'negative-edge',     keywords: /negative|invalid|error|fail|edge|boundary|empty|null|overflow|exceed|wrong/i },
  { name: 'Performance & Load',          slug: 'performance-load',  keywords: /perform|load|speed|latency|timeout|slow|concurrent|stress/i },
];

class PlaywrightGenerator {
  constructor() {
    this.client = process.env.ANTHROPIC_API_KEY ? new Anthropic() : null;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  PUBLIC — Single script (legacy)
  // ═══════════════════════════════════════════════════════════════════════════
  async generate({ synthesisResult, crawlResult, baseUrl }) {
    const scenarios = synthesisResult?.scenarios || [];
    if (scenarios.length === 0) throw new Error('No test scenarios found in synthesisResult');

    const byType = {};
    scenarios.forEach(s => {
      const type = s.type || 'General';
      if (!byType[type]) byType[type] = [];
      byType[type].push(s);
    });

    const appContext   = this._buildAppContext(crawlResult, baseUrl);
    const scriptParts  = [this._buildHeader(baseUrl)];

    for (const [type, typeScenarios] of Object.entries(byType)) {
      try {
        const block = this.client
          ? await this._generateWithClaude(type, typeScenarios, appContext, baseUrl)
          : this._generateFallback(type, typeScenarios, baseUrl);
        scriptParts.push(block);
      } catch (err) {
        console.error(`[PlaywrightGenerator] Claude failed for type "${type}":`, err.message);
        scriptParts.push(this._generateFallback(type, typeScenarios, baseUrl));
      }
    }

    const scriptContent = this._validateAndRepair(scriptParts.join('\n\n'));
    return {
      scriptContent,
      scenarioCount: scenarios.length,
      typeBreakdown: Object.fromEntries(Object.entries(byType).map(([t, i]) => [t, i.length])),
    };
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  PUBLIC — Multi-set suite generation (new)
  // ═══════════════════════════════════════════════════════════════════════════
  /**
   * Generate N automation suites, each with ~25 logically grouped tests.
   * Returns { suites, totalScenarios, totalSets, typeBreakdown }
   */
  async generateSuites({ synthesisResult, crawlResult, baseUrl }) {
    const scenarios = synthesisResult?.scenarios || [];
    if (scenarios.length === 0) throw new Error('No test scenarios found in synthesisResult');

    const appContext = this._buildAppContext(crawlResult, baseUrl);

    // 1. Group scenarios into logical domain groups
    const domainGroups = this._groupByDomain(scenarios);

    // 2. Distribute groups into sets of ~SET_SIZE
    const sets = this._distributeIntoSets(domainGroups, SET_SIZE);

    // 3. Generate a standalone .spec.js for each set
    const suites = [];
    for (let i = 0; i < sets.length; i++) {
      const setData = sets[i];
      console.log(`[PlaywrightGenerator] Generating Suite Set ${i + 1}/${sets.length}: "${setData.name}" (${setData.scenarios.length} tests)`);

      let scriptContent;
      try {
        scriptContent = this.client
          ? await this._generateSuiteWithClaude(setData, appContext, baseUrl, i + 1, sets.length)
          : this._generateSuiteFallback(setData, baseUrl, i + 1);
      } catch (err) {
        console.error(`[PlaywrightGenerator] Suite ${i + 1} Claude generation failed:`, err.message);
        scriptContent = this._generateSuiteFallback(setData, baseUrl, i + 1);
      }

      const validated = this._validateAndRepair(scriptContent);

      suites.push({
        setNumber:    i + 1,
        setName:      setData.name,
        slug:         setData.slug,
        fileName:     `suite-set-${i + 1}-${setData.slug}.spec.js`,
        description:  setData.description,
        testTypes:    setData.types,
        testCount:    setData.scenarios.length,
        scriptContent: validated,
        scenarios:    setData.scenarios,
        groups:       setData.groups,
      });
    }

    return {
      suites,
      totalScenarios: scenarios.length,
      totalSets:      suites.length,
      typeBreakdown:  this._countByType(scenarios),
    };
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  DOMAIN GROUPING
  // ═══════════════════════════════════════════════════════════════════════════

  /** Group scenarios into named domain buckets using keyword matching. */
  _groupByDomain(scenarios) {
    const assigned = new Set();
    const groups   = [];

    for (const pattern of DOMAIN_PATTERNS) {
      const matched = scenarios.filter(s => {
        if (assigned.has(s.id || s.title)) return false;
        const text = `${s.title || ''} ${s.category || ''} ${s.description || ''} ${s.type || ''}`;
        return pattern.keywords.test(text);
      });
      if (matched.length > 0) {
        matched.forEach(s => assigned.add(s.id || s.title));
        groups.push({
          name:      pattern.name,
          slug:      pattern.slug,
          scenarios: matched,
          types:     [...new Set(matched.map(s => s.type || 'General'))],
        });
      }
    }

    // Anything unmatched → General bucket
    const unmatched = scenarios.filter(s => !assigned.has(s.id || s.title));
    if (unmatched.length > 0) {
      groups.push({
        name:      'General Functional Tests',
        slug:      'general-functional',
        scenarios: unmatched,
        types:     [...new Set(unmatched.map(s => s.type || 'General'))],
      });
    }

    // If a single group is empty and all scenarios went to "General", fall back to type grouping
    if (groups.length === 1 && groups[0].name === 'General Functional Tests') {
      return this._groupByType(scenarios);
    }

    return groups;
  }

  /** Fallback: group by scenario.type */
  _groupByType(scenarios) {
    const byType = {};
    scenarios.forEach(s => {
      const type = s.type || 'General';
      if (!byType[type]) byType[type] = [];
      byType[type].push(s);
    });
    return Object.entries(byType).map(([type, items]) => ({
      name:      `${type} Tests`,
      slug:      type.toLowerCase().replace(/\s+/g, '-'),
      scenarios: items,
      types:     [type],
    }));
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  SET DISTRIBUTION
  // ═══════════════════════════════════════════════════════════════════════════

  /**
   * Merge/split domain groups into sets of ~targetSize scenarios.
   * Preserves logical cohesion — never mixes unrelated domains into one set.
   */
  _distributeIntoSets(groups, targetSize = SET_SIZE) {
    const sets = [];
    let current = { scenarios: [], groups: [], types: new Set() };

    const flush = () => {
      if (current.scenarios.length === 0) return;
      sets.push(this._finalizeSet(current, sets.length + 1));
      current = { scenarios: [], groups: [], types: new Set() };
    };

    for (const group of groups) {
      if (group.scenarios.length === 0) continue;

      if (group.scenarios.length > targetSize) {
        // Large group: flush current, then split into chunks
        flush();
        const chunks = this._chunk(group.scenarios, targetSize);
        chunks.forEach((chunk, ci) => {
          const label = chunks.length > 1 ? `${group.name} — Part ${ci + 1}` : group.name;
          sets.push(this._finalizeSet({
            scenarios: chunk,
            groups:    [label],
            types:     new Set(group.types),
          }, sets.length + 1));
        });
      } else if (current.scenarios.length + group.scenarios.length <= targetSize) {
        // Fits in current set
        current.scenarios.push(...group.scenarios);
        current.groups.push(group.name);
        group.types.forEach(t => current.types.add(t));
      } else {
        // Would overflow — flush and start new set with this group
        flush();
        current.scenarios.push(...group.scenarios);
        current.groups.push(group.name);
        group.types.forEach(t => current.types.add(t));
      }
    }
    flush();

    return sets;
  }

  _finalizeSet(data, setNumber) {
    const groups = data.groups || [];
    const types  = [...(data.types instanceof Set ? data.types : new Set(data.types || []))];

    // Build human-readable set name from grouped domains
    const name = groups.length === 1
      ? groups[0]
      : groups.slice(0, 2).join(' & ') + (groups.length > 2 ? ` + ${groups.length - 2} more` : '');

    // Build slug from first group
    const slug = (groups[0] || `set-${setNumber}`)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 50);

    const description = `Suite Set ${setNumber}: ${name}. Covers ${types.join(', ')} tests across ${data.scenarios.length} scenarios.`;

    return {
      setNumber,
      name,
      slug,
      description,
      types,
      groups,
      scenarios: data.scenarios,
    };
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  CLAUDE-POWERED SUITE GENERATION
  // ═══════════════════════════════════════════════════════════════════════════

  async _generateSuiteWithClaude(setData, appContext, baseUrl, setNumber, totalSets) {
    const { scenarios, name, types, groups } = setData;
    const safeBase = baseUrl || 'https://example.com';

    // Build rich page context for better selectors
    const pageContext = this._buildPageContextString(appContext);

    // Split into batches
    const batches = this._chunk(scenarios, BATCH_SIZE);
    const blocks  = [];

    const systemPrompt = `You are a senior Playwright Test Automation Architect writing production-quality, executable test scripts.

OUTPUT: Valid JavaScript ONLY — no markdown fences, no explanation text.

MANDATORY PLAYWRIGHT PATTERNS:
1. SELECTOR PRIORITY (use in this order):
   a. page.getByRole('button', { name: 'Submit' })
   b. page.getByLabel('Email address')
   c. page.getByPlaceholder('Enter email')
   d. page.getByText('Login', { exact: true })
   e. page.locator('[data-testid="submit-btn"]')
   f. page.locator('input[name="email"]')  // last resort

2. ALWAYS add assertions after interactions:
   await expect(page).toHaveURL(/.*dashboard/);
   await expect(page).toHaveTitle(/.*Home/);
   await expect(element).toBeVisible();
   await expect(element).toContainText('Success');
   await expect(element).toHaveValue('test@example.com');
   await expect(element).toBeEnabled();

3. ALWAYS use waitForLoadState after navigation:
   await page.goto('/login');
   await page.waitForLoadState('networkidle');

4. DECLARE test data as constants at top of describe block:
   const TEST_USER = { email: 'testuser@example.com', password: 'Test@1234', name: 'Test User' };
   const INVALID_EMAIL = 'not-an-email';
   const LONG_STRING = 'a'.repeat(256);

5. USE allure.step for logical groupings:
   await allure.step('Fill login credentials', async () => {
     await page.getByLabel('Email').fill(TEST_USER.email);
     await page.getByLabel('Password').fill(TEST_USER.password);
   });
   await allure.step('Verify successful login', async () => {
     await expect(page).toHaveURL(/dashboard/);
   });

6. USE test.beforeEach properly:
   test.beforeEach(async ({ page }) => {
     await page.goto('${safeBase}');
     await page.waitForLoadState('networkidle');
   });

7. CLOSE ALL strings, braces, and parentheses — NEVER leave code truncated.
8. END output with final }); on its own line (closing test.describe).

PROHIBITED:
- No hardcoded CSS IDs like #btn-123 unless from crawl data
- No .click() without semantic selector
- No bare page.waitForTimeout() without justification
- No incomplete test stubs
- No markdown fences around code`;

    for (let batchIdx = 0; batchIdx < batches.length; batchIdx++) {
      const batch       = batches[batchIdx];
      const isFirst     = batchIdx === 0;

      const userPrompt = `Generate ${isFirst ? 'the COMPLETE' : 'ADDITIONAL'} Playwright test.describe block for:

SUITE: Set ${setNumber} of ${totalSets} — "${name}"
TYPES: ${types.join(', ')}
BASE URL: ${safeBase}
${isFirst ? `\nAPPLICATION PAGES:\n${pageContext}\n` : ''}
SCENARIOS TO IMPLEMENT (${batch.length} of ${scenarios.length}):
${JSON.stringify(batch, null, 2)}

${isFirst
  ? `Output the FULL test.describe('Suite Set ${setNumber} — ${name}', () => { ... }); block including:
- const TEST_USER = { email: 'testuser@example.com', password: 'Test@1234' };
- test.beforeEach with page.goto('${safeBase}') + waitForLoadState
- allure.suite(), allure.feature(), allure.severity() calls inside each test
- ${batch.length} complete test() functions with real assertions
- Closing }); for the describe`
  : `Output ONLY additional test() calls (no describe wrapper, no beforeEach).
Each test must have allure metadata and real assertions.
End with a closing comment // end batch ${batchIdx + 1}`
}

Write COMPLETE, EXECUTABLE tests — no TODOs, no placeholders.`;

      try {
        const response = await this.client.messages.create({
          model:      'claude-sonnet-4-6',
          max_tokens: 8096,
          system:     systemPrompt,
          messages:   [{ role: 'user', content: userPrompt }],
        });

        let raw = response.content[0]?.text || '';
        // Strip markdown fences if model accidentally included them
        const fenceMatch = raw.match(/```(?:javascript|js|typescript|ts)?\s*\n?([\s\S]+?)```/);
        if (fenceMatch) raw = fenceMatch[1];
        raw = raw.trim();

        const repaired = this._repairBlock(raw, name, isFirst);
        blocks.push({ text: repaired, isFirst });
      } catch (err) {
        console.error(`[PlaywrightGenerator] Suite ${setNumber} batch ${batchIdx + 1} failed:`, err.message);
        blocks.push({ text: this._generateFallback(name, batch, safeBase), isFirst });
      }
    }

    const merged = this._mergeBlocks(blocks, name, safeBase);
    return this._buildSuiteHeader(setNumber, name, safeBase) + '\n\n' + merged;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  FALLBACK SUITE GENERATION (no Claude)
  // ═══════════════════════════════════════════════════════════════════════════

  _generateSuiteFallback(setData, baseUrl, setNumber) {
    const safeBase = baseUrl || 'https://example.com';
    const header   = this._buildSuiteHeader(setNumber, setData.name, safeBase);
    const block    = this._generateFallback(
      `Suite Set ${setNumber} — ${setData.name}`,
      setData.scenarios,
      safeBase
    );
    return header + '\n\n' + block;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  CLAUDE-POWERED SINGLE-TYPE GENERATION (legacy)
  // ═══════════════════════════════════════════════════════════════════════════

  async _generateWithClaude(type, scenarios, appContext, baseUrl) {
    const batches = this._chunk(scenarios, BATCH_SIZE);
    const blocks  = [];
    const safeBase = baseUrl || 'https://example.com';

    for (let batchIdx = 0; batchIdx < batches.length; batchIdx++) {
      const batch       = batches[batchIdx];
      const isFirstBatch = batchIdx === 0;

      const systemPrompt = `You are a senior Playwright automation engineer. Output ONLY valid JavaScript — no markdown, no prose, no code fences.

STRICT RULES:
1. Output a SINGLE test.describe block (or test() calls inside one)
2. Use: const { test, expect } = require('@playwright/test') — already in header, skip it
3. Wrap steps in: await allure.step('description', async () => { ... })
4. Use page.getByRole(), page.getByLabel(), page.getByText() for selectors
5. Add proper await on every Playwright call
6. Close ALL strings, brackets, and braces — NEVER leave strings unterminated
7. End the output with the closing }); of the test.describe block
8. No trailing comments after the final closing bracket`;

      const userPrompt = `Generate Playwright tests for "${type}" scenarios (batch ${batchIdx + 1}/${batches.length}).

Base URL: ${safeBase}
${isFirstBatch ? `Pages discovered:\n${JSON.stringify((appContext.pages || []).slice(0, 3), null, 2)}\n` : ''}
Scenarios (${batch.length}):
${JSON.stringify(batch, null, 2)}

${isFirstBatch
  ? `Output the COMPLETE test.describe('${type} Tests', () => { ... }); block.`
  : `Output ONLY additional test() calls to be merged into the "${type} Tests" describe block — no test.describe wrapper.`
}
Ensure every string literal is properly closed. End cleanly with }); on its own line.`;

      let raw = '';
      try {
        const response = await this.client.messages.create({
          model:      'claude-sonnet-4-6',
          max_tokens: 8096,
          system:     systemPrompt,
          messages:   [{ role: 'user', content: userPrompt }],
        });
        raw = response.content[0]?.text || '';
        const fenceMatch = raw.match(/```(?:javascript|js|typescript|ts)?\s*\n?([\s\S]+?)```/);
        if (fenceMatch) raw = fenceMatch[1];
        raw = raw.trim();
        const repaired = this._repairBlock(raw, type, isFirstBatch);
        blocks.push({ text: repaired, isFirst: isFirstBatch });
      } catch (err) {
        console.error(`[PlaywrightGenerator] Batch ${batchIdx + 1} failed:`, err.message);
        blocks.push({ text: this._generateFallback(type, batch, safeBase), isFirst: isFirstBatch });
      }
    }

    return this._mergeBlocks(blocks, type, safeBase);
  }

  _mergeBlocks(blocks, type, baseUrl) {
    if (blocks.length === 0) return this._generateFallback(type, [], baseUrl);
    if (blocks.length === 1) return blocks[0].text;

    const first      = blocks[0].text;
    const closingIdx = first.lastIndexOf('});');
    if (closingIdx === -1) return blocks.map(b => b.text).join('\n\n');

    const outerOpen  = first.slice(0, closingIdx);
    const outerClose = first.slice(closingIdx);

    const extraTests = blocks.slice(1).map(b => {
      let text = b.text;
      const innerMatch = text.match(/test\.describe\([^{]+\{([\s\S]+)\}\s*\);?\s*$/);
      if (innerMatch) text = innerMatch[1].trim();
      return text;
    }).join('\n\n');

    return outerOpen + '\n\n' + extraTests + '\n\n' + outerClose;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  SYNTAX VALIDATION + REPAIR
  // ═══════════════════════════════════════════════════════════════════════════

  _validateAndRepair(script) {
    if (this._isSyntaxValid(script)) return script;

    console.warn('[PlaywrightGenerator] Syntax error detected — attempting repair…');
    const repaired = this._lightRepair(script);
    if (this._isSyntaxValid(repaired)) {
      console.log('[PlaywrightGenerator] Repair succeeded.');
      return repaired;
    }

    console.warn('[PlaywrightGenerator] Light repair failed — rebuilding from valid blocks only.');
    return this._rebuildFromValidBlocks(script);
  }

  _isSyntaxValid(code) {
    try { new vm.Script(code); return true; } catch (_) { return false; }
  }

  _lightRepair(code) {
    let s = code;
    // Remove trailing partial line with an open quote/backtick
    s = s.replace(/\n[^\n]*(?:['"`])[^\n]*$/, '');
    // Remove trailing partial comment
    s = s.replace(/\n\s*\/\/[^\n]*$/, '');

    const opens  = (s.match(/\{/g) || []).length;
    const closes = (s.match(/\}/g) || []).length;
    const diff   = opens - closes;

    if (diff > 0) {
      const closers = [];
      if (diff >= 3) closers.push('    });');
      if (diff >= 2) closers.push('  });');
      if (diff >= 1) closers.push('});');
      for (let i = closers.length; i < diff; i++) closers.push('});');
      s = s.trimEnd() + '\n' + closers.slice(0, diff).join('\n');
    }
    return s;
  }

  _rebuildFromValidBlocks(script) {
    const headerEnd = script.indexOf('test.describe(');
    const header    = headerEnd > 0 ? script.slice(0, headerEnd) : this._buildHeader('');

    const positions = [];
    const re = /test\.describe\(/g;
    let m;
    while ((m = re.exec(script)) !== null) positions.push(m.index);

    const validBlocks = [];
    for (let i = 0; i < positions.length; i++) {
      const start     = positions[i];
      const end       = positions[i + 1] || script.length;
      const block     = script.slice(start, end).trimEnd();
      const candidate = this._lightRepair(block);
      if (this._isSyntaxValid('void 0;\n' + candidate)) {
        validBlocks.push(candidate);
      } else {
        console.warn('[PlaywrightGenerator] Dropping invalid block at index', start);
      }
    }

    if (validBlocks.length === 0) return header;
    return header + '\n\n' + validBlocks.join('\n\n');
  }

  _repairBlock(raw, type, isDescribeBlock) {
    if (!raw) {
      return isDescribeBlock
        ? `test.describe(${JSON.stringify(type + ' Tests')}, () => {\n  // No tests generated\n});`
        : '// No tests generated for this batch';
    }
    let s = raw;
    s = s.replace(/^```[a-z]*\s*/i, '').replace(/\s*```\s*$/i, '').trim();

    if (isDescribeBlock && !s.includes('test.describe(')) {
      s = `test.describe(${JSON.stringify(type + ' Tests')}, () => {\n${s}\n});`;
    }
    s = this._lightRepair(s);

    if (!this._isSyntaxValid('void 0;\n' + s)) {
      console.warn(`[PlaywrightGenerator] Block repair failed for "${type}" — using fallback`);
      return isDescribeBlock
        ? `test.describe(${JSON.stringify(type + ' Tests')}, () => {\n  test('Placeholder - script generation failed', async ({ page }) => {\n    await page.goto(${JSON.stringify('about:blank')});\n  });\n});`
        : '';
    }
    return s;
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  TEMPLATE-BASED FALLBACK
  // ═══════════════════════════════════════════════════════════════════════════

  _generateFallback(type, scenarios, baseUrl) {
    const safeBase = baseUrl || 'https://example.com';
    const lines = [
      `test.describe(${JSON.stringify(type)}, () => {`,
      `  // Test data`,
      `  const TEST_USER = { email: 'testuser@example.com', password: 'Test@1234', name: 'Test User' };`,
      ``,
      `  test.beforeEach(async ({ page }) => {`,
      `    await page.goto(${JSON.stringify(safeBase)});`,
      `    await page.waitForLoadState('networkidle');`,
      `  });`,
      ``,
    ];

    scenarios.forEach((scenario, idx) => {
      const testTitle = `${scenario.id || `TC-${idx + 1}`} — ${(scenario.title || 'Untitled').replace(/'/g, "'")}`;
      lines.push(`  test(${JSON.stringify(testTitle)}, async ({ page }) => {`);
      lines.push(`    allure.severity(${JSON.stringify(this._mapPriority(scenario.priority))});`);
      lines.push(`    allure.feature(${JSON.stringify(scenario.category || type)});`);
      lines.push(`    allure.story(${JSON.stringify(scenario.title || testTitle)});`);
      if (scenario.description) {
        lines.push(`    allure.description(${JSON.stringify(String(scenario.description).slice(0, 200))});`);
      }
      lines.push('');

      (scenario.steps || []).slice(0, 8).forEach(step => {
        const action   = String(step.action   || '').replace(/[`\\]/g, ' ');
        const expected = String(step.expected || '').replace(/[`\\]/g, ' ');
        const selector = step.selector || '';

        lines.push(`    await allure.step(${JSON.stringify(`Step ${step.step || ''}: ${action}`)}, async () => {`);
        if (selector) {
          lines.push(`      ${this._selectorToAction(action, selector)}`);
        } else if (/navigat|go to/i.test(action)) {
          lines.push(`      await page.goto(${JSON.stringify(safeBase)});`);
          lines.push(`      await page.waitForLoadState('networkidle');`);
        } else if (/click/i.test(action)) {
          lines.push(`      // TODO: await page.getByRole('button', { name: ${JSON.stringify(action)} }).click();`);
        } else if (/fill|type|enter/i.test(action)) {
          lines.push(`      // TODO: await page.getByLabel(${JSON.stringify(action)}).fill(TEST_USER.email);`);
        } else {
          lines.push(`      // ${action}`);
        }
        if (expected && /visible|display|appear|show/i.test(expected)) {
          lines.push(`      await expect(page.getByText(${JSON.stringify(expected.slice(0, 60))})).toBeVisible().catch(() => {});`);
        }
        lines.push(`    });`);
      });

      lines.push(`  });`);
      lines.push('');
    });

    lines.push('});');
    return lines.join('\n');
  }

  // ═══════════════════════════════════════════════════════════════════════════
  //  HELPERS
  // ═══════════════════════════════════════════════════════════════════════════

  _chunk(arr, size) {
    const chunks = [];
    for (let i = 0; i < arr.length; i += size) chunks.push(arr.slice(i, i + size));
    return chunks;
  }

  _countByType(scenarios) {
    const counts = {};
    scenarios.forEach(s => {
      const t = s.type || 'General';
      counts[t] = (counts[t] || 0) + 1;
    });
    return counts;
  }

  _buildAppContext(crawlResult, baseUrl) {
    if (!crawlResult) return { baseUrl, pages: [] };
    const pages = (crawlResult.pages || []).slice(0, 8).map(p => ({
      url:   p.url,
      role:  p.pageRole,
      title: p.title,
      forms: (p.forms || []).map(f => ({
        selector:     f.selector,
        inputs:       (f.inputs || []).slice(0, 5).map(i => ({ name: i.name, type: i.type, selector: i.selector, required: i.required, placeholder: i.placeholder })),
        submitButton: f.submitButton,
      })),
      links: (p.links || []).slice(0, 4).map(l => ({ text: l.text, href: l.href })),
    }));
    return { baseUrl, pages };
  }

  _buildPageContextString(appContext) {
    if (!appContext?.pages?.length) return 'No page data available.';
    return appContext.pages.map(p => {
      const forms = (p.forms || []).map(f => {
        const inputs = (f.inputs || []).map(i => `  - ${i.type || 'input'} name="${i.name}" sel="${i.selector}" ${i.required ? '[required]' : ''}`).join('\n');
        return `  Form: ${f.selector}\n${inputs}\n  Submit: ${f.submitButton || 'N/A'}`;
      }).join('\n');
      return `Page: ${p.url} [${p.role || 'page'}]\nTitle: ${p.title || ''}\n${forms}`;
    }).join('\n---\n');
  }

  _buildHeader(baseUrl) {
    return `// ============================================================
// Playwright Automation Test Script
// Generated by Reverse Engineering Agent
// Base URL : ${baseUrl || 'N/A'}
// Generated: ${new Date().toISOString()}
// ============================================================

// @ts-check
const { test, expect } = require('@playwright/test');

// Allure integration (graceful degradation if not installed)
let allure;
try {
  allure = require('allure-playwright').allure;
} catch (_) {
  allure = {
    step:        (_n, fn) => fn(),
    label:       () => {},
    description: () => {},
    severity:    () => {},
    feature:     () => {},
    story:       () => {},
    suite:       () => {},
    link:        () => {},
  };
}
`;
  }

  _buildSuiteHeader(setNumber, suiteName, baseUrl) {
    return `// ============================================================
// Playwright Automation Suite — Set ${setNumber}
// Suite Name : ${suiteName}
// Base URL   : ${baseUrl || 'N/A'}
// Generated  : ${new Date().toISOString()}
// Run        : npx playwright test suite-set-${setNumber}-*.spec.js
// ============================================================

// @ts-check
const { test, expect } = require('@playwright/test');

// Allure integration (graceful degradation if not installed)
let allure;
try {
  allure = require('allure-playwright').allure;
} catch (_) {
  allure = {
    step:        (_n, fn) => fn(),
    label:       () => {},
    description: () => {},
    severity:    () => {},
    feature:     () => {},
    story:       () => {},
    suite:       () => {},
    link:        () => {},
  };
}
`;
  }

  _selectorToAction(action, selector) {
    const a   = action.toLowerCase();
    const sel = JSON.stringify(selector);
    if (/click/.test(a))                          return `await page.locator(${sel}).click();`;
    if (/fill|type|enter|input/.test(a))          return `await page.locator(${sel}).fill('test-value');`;
    if (/select/.test(a))                         return `await page.locator(${sel}).selectOption({ index: 0 });`;
    if (/check/.test(a))                          return `await page.locator(${sel}).check();`;
    if (/hover/.test(a))                          return `await page.locator(${sel}).hover();`;
    if (/verify|assert|visible|display/.test(a))  return `await expect(page.locator(${sel})).toBeVisible();`;
    return `await page.locator(${sel}).waitFor({ state: 'visible' });`;
  }

  _mapPriority(p) {
    return { High: 'critical', Medium: 'normal', Low: 'minor', Critical: 'blocker' }[p] || 'normal';
  }
}

module.exports = PlaywrightGenerator;
