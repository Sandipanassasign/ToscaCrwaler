const Anthropic = require('@anthropic-ai/sdk');
const { v4: uuidv4 } = require('uuid');

class SynthesisAgent {
  constructor(options = {}) {
    this.apiKey = options.apiKey || process.env.ANTHROPIC_API_KEY;
    this.model = options.model || 'claude-sonnet-4-20250514';
    this.onProgress = options.onProgress || (() => {});

    if (this.apiKey) {
      this.client = new Anthropic({ apiKey: this.apiKey });
    }
  }

  async synthesize(crawlResult, schemaResult) {
    if (!this.client) {
      this.onProgress({ type: 'warning', message: '[SynthesisAgent] No API key — using rule-based generation' });
      return this._fallbackGenerate(crawlResult, schemaResult);
    }

    const context = this._buildContext(crawlResult, schemaResult);
    const allScenarios = [];

    // 5 sequential Claude calls
    const phases = [
      { name: 'UI Test Scenarios', fn: () => this._generateUITests(context) },
      { name: 'API Test Scenarios', fn: () => this._generateAPITests(context) },
      { name: 'Negative Test Scenarios', fn: () => this._generateNegativeTests(context) },
      { name: 'Security Test Scenarios', fn: () => this._generateSecurityTests(context) },
      { name: 'Accessibility Test Scenarios', fn: () => this._generateAccessibilityTests(context) },
    ];

    for (let i = 0; i < phases.length; i++) {
      const phase = phases[i];
      this.onProgress({
        type: 'synthesis',
        phase: i + 1,
        totalPhases: 5,
        name: phase.name,
        message: `[SynthesisAgent] Phase ${i + 1}/5: Generating ${phase.name}...`
      });

      try {
        const scenarios = await phase.fn();
        allScenarios.push(...scenarios);
        this.onProgress({
          type: 'phase_done',
          phase: i + 1,
          name: phase.name,
          count: scenarios.length,
          message: `[SynthesisAgent] Phase ${i + 1}/5 complete: ${scenarios.length} ${phase.name}`
        });
      } catch (error) {
        this.onProgress({
          type: 'error',
          phase: i + 1,
          name: phase.name,
          message: `[SynthesisAgent] Error in phase ${i + 1} (${phase.name}): ${error.message}`
        });
      }
    }

    return {
      id: uuidv4(),
      timestamp: new Date().toISOString(),
      source: crawlResult.startUrl,
      generatedBy: 'claude-synthesis',
      summary: {
        total: allScenarios.length,
        byCategory: this._countBy(allScenarios, 'category'),
        byPriority: this._countBy(allScenarios, 'priority'),
        byType: this._countBy(allScenarios, 'type'),
      },
      scenarios: allScenarios,
    };
  }

  _buildContext(crawlResult, schemaResult) {
    // Build a compressed context of the application for prompts
    const pages = (crawlResult.pages || []).map(p => ({
      url: p.url,
      title: p.title,
      pageRole: p.pageRole,
      forms: (p.forms || []).map(f => ({
        id: f.id,
        method: f.method,
        action: f.action,
        selector: f.selector,
        inputs: (f.inputs || []).map(i => ({
          name: i.name, type: i.type, selector: i.selector,
          required: i.required, label: i.label, placeholder: i.placeholder,
          validation: i.validationPattern || undefined,
        })),
        submitButton: f.submitButton,
      })),
      interactiveElements: (p.interactiveElements || []).slice(0, 20).map(e => ({
        type: e.type, text: e.text, selector: e.selector, id: e.id,
      })),
    }));

    const endpoints = (schemaResult?.endpoints || []).map(e => ({
      method: e.method,
      path: e.path,
      status: e.status,
      requestSchema: e.requestSchema,
      responseSchema: e.responseSchema,
      queryParams: e.queryParams,
    }));

    return { pages, endpoints, startUrl: crawlResult.startUrl };
  }

  async _callClaude(systemPrompt, userPrompt) {
    const response = await this.client.messages.create({
      model: this.model,
      max_tokens: 4096,
      system: systemPrompt,
      messages: [{ role: 'user', content: userPrompt }],
    });

    const text = response.content[0]?.text || '';

    // Extract JSON from response
    const jsonMatch = text.match(/\[[\s\S]*\]/);
    if (jsonMatch) {
      try {
        return JSON.parse(jsonMatch[0]);
      } catch {
        // Try to fix common JSON issues
        try {
          const cleaned = jsonMatch[0].replace(/,\s*]/g, ']').replace(/,\s*}/g, '}');
          return JSON.parse(cleaned);
        } catch {
          return [];
        }
      }
    }
    return [];
  }

  async _generateUITests(context) {
    const system = `You are a senior QA engineer specializing in UI test automation for OLBB (Online/Digital Banking) applications. 
You generate detailed, structured test scenarios in JSON format.
Your output must be ONLY a valid JSON array of TestScenario objects with NO other text.
Each TestScenario must have:
- id: string (UUID-like)
- category: string (e.g., "UI - Page Load", "UI - Form", "UI - Navigation", "UI - Interaction")
- type: "UI"
- priority: "High" | "Medium" | "Low"
- title: string
- description: string
- preconditions: string[]
- steps: { step: number, action: string, expected: string, selector?: string }[]
- testData: object (sample data for the test)
- tags: string[]
- automationHint: string (Playwright code hint)

Focus on banking-specific scenarios: account views, transaction forms, payment flows, dashboard widgets, session timeouts, etc.`;

    const user = `Given this web application structure, generate comprehensive UI test scenarios:

Application URL: ${context.startUrl}

Pages discovered:
${JSON.stringify(context.pages, null, 2)}

Generate 8-15 detailed UI test scenarios covering:
1. Page load verification for each discovered page
2. Form submission flows (both happy path and validation)
3. Navigation between pages
4. Interactive element functionality (buttons, tabs, modals)
5. Responsive layout verification
6. Session/state management

Return ONLY a JSON array of TestScenario objects.`;

    const scenarios = await this._callClaude(system, user);
    return scenarios.map(s => ({ ...s, id: s.id || uuidv4(), type: 'UI' }));
  }

  async _generateAPITests(context) {
    const system = `You are a senior API test engineer specializing in banking/financial application APIs.
You generate detailed, structured API test scenarios in JSON format.
Your output must be ONLY a valid JSON array of TestScenario objects with NO other text.
Each TestScenario must have:
- id: string
- category: string (e.g., "API - CRUD", "API - Authentication", "API - Data Validation", "API - Error Handling")
- type: "API"
- priority: "High" | "Medium" | "Low"
- title: string
- description: string
- preconditions: string[]
- steps: { step: number, action: string, expected: string }[]
- testData: { endpoint: string, method: string, requestBody?: object, expectedStatus: number, expectedResponseSchema?: object }
- tags: string[]
- automationHint: string (curl or fetch code hint)

Focus on banking API patterns: authentication tokens, account operations, transaction validation, rate limiting, idempotency.`;

    const user = `Given these API endpoints discovered from the application, generate comprehensive API test scenarios:

Application URL: ${context.startUrl}

Discovered API Endpoints:
${JSON.stringify(context.endpoints, null, 2)}

Generate 8-15 detailed API test scenarios covering:
1. Happy path for each endpoint
2. Request/response schema validation
3. Authentication and authorization
4. Input validation and error responses
5. Pagination and filtering
6. Rate limiting / throttling behavior

Return ONLY a JSON array of TestScenario objects.`;

    const scenarios = await this._callClaude(system, user);
    return scenarios.map(s => ({ ...s, id: s.id || uuidv4(), type: 'API' }));
  }

  async _generateNegativeTests(context) {
    const system = `You are a QA engineer specializing in negative testing and edge cases for banking applications.
You generate detailed, structured negative test scenarios in JSON format.
Your output must be ONLY a valid JSON array of TestScenario objects with NO other text.
Each TestScenario must have:
- id: string
- category: string (e.g., "Negative - Boundary", "Negative - Error Handling", "Negative - Concurrency", "Negative - Data Integrity")
- type: "Negative"
- priority: "High" | "Medium" | "Low"
- title: string
- description: string
- preconditions: string[]
- steps: { step: number, action: string, expected: string }[]
- testData: object
- tags: string[]
- automationHint: string

Focus on banking-specific negative scenarios: invalid account numbers, overdraft attempts, concurrent transactions, expired sessions, malformed currency values, timezone edge cases.`;

    const user = `Given this application structure, generate comprehensive negative/edge-case test scenarios:

Application URL: ${context.startUrl}

Pages & Forms:
${JSON.stringify(context.pages.map(p => ({ url: p.url, role: p.pageRole, forms: p.forms })), null, 2)}

API Endpoints:
${JSON.stringify(context.endpoints.slice(0, 15), null, 2)}

Generate 8-12 detailed negative test scenarios covering:
1. Boundary value testing for all form fields
2. Invalid/malformed input handling
3. Error page and error state handling
4. Session timeout and expiry behavior
5. Concurrent operation conflicts
6. Network failure recovery
7. Empty state handling

Return ONLY a JSON array of TestScenario objects.`;

    const scenarios = await this._callClaude(system, user);
    return scenarios.map(s => ({ ...s, id: s.id || uuidv4(), type: 'Negative' }));
  }

  async _generateSecurityTests(context) {
    const system = `You are a security test engineer specializing in web application security testing for banking/financial platforms.
You generate detailed, structured security test scenarios in JSON format.
Your output must be ONLY a valid JSON array of TestScenario objects with NO other text.
Each TestScenario must have:
- id: string
- category: string (e.g., "Security - XSS", "Security - CSRF", "Security - Auth", "Security - Injection", "Security - Data Exposure")
- type: "Security"
- priority: "High" | "Medium" | "Low"
- title: string
- description: string
- preconditions: string[]
- steps: { step: number, action: string, expected: string }[]
- testData: object (include payloads where applicable)
- tags: string[]
- automationHint: string
- owaspCategory: string (e.g., "A01:2021 - Broken Access Control")

Focus on OWASP Top 10 and banking-specific security: PII protection, transaction signing, 2FA, secure headers, token management.`;

    const user = `Given this application structure, generate comprehensive security test scenarios:

Application URL: ${context.startUrl}

Pages with Forms (potential injection points):
${JSON.stringify(context.pages.filter(p => p.forms.length > 0).map(p => ({ url: p.url, role: p.pageRole, forms: p.forms })), null, 2)}

API Endpoints (potential attack surface):
${JSON.stringify(context.endpoints.slice(0, 15), null, 2)}

Generate 8-12 detailed security test scenarios covering:
1. XSS (reflected, stored, DOM-based) on all input fields
2. CSRF protection verification
3. Authentication bypass attempts
4. Authorization/privilege escalation
5. SQL/NoSQL injection
6. Sensitive data exposure (PII, tokens in logs/URL)
7. Security headers verification (CSP, HSTS, X-Frame-Options)
8. Session management security

Return ONLY a JSON array of TestScenario objects.`;

    const scenarios = await this._callClaude(system, user);
    return scenarios.map(s => ({ ...s, id: s.id || uuidv4(), type: 'Security' }));
  }

  async _generateAccessibilityTests(context) {
    const system = `You are an accessibility testing specialist for banking web applications.
You generate detailed, structured accessibility test scenarios following WCAG 2.1 AA guidelines in JSON format.
Your output must be ONLY a valid JSON array of TestScenario objects with NO other text.
Each TestScenario must have:
- id: string
- category: string (e.g., "A11y - Keyboard", "A11y - Screen Reader", "A11y - Visual", "A11y - Forms", "A11y - Structure")
- type: "Accessibility"
- priority: "High" | "Medium" | "Low"
- title: string
- description: string
- preconditions: string[]
- steps: { step: number, action: string, expected: string }[]
- testData: object
- tags: string[]
- automationHint: string (axe-core or Playwright accessibility API hint)
- wcagCriteria: string (e.g., "1.1.1 Non-text Content", "2.1.1 Keyboard")

Focus on banking app accessibility: form labels for financial inputs, error announcements, table navigation, focus management in modals.`;

    const user = `Given this application structure, generate comprehensive accessibility test scenarios:

Application URL: ${context.startUrl}

Pages & Structure:
${JSON.stringify(context.pages.map(p => ({
  url: p.url, role: p.pageRole, title: p.title,
  forms: p.forms.map(f => ({ id: f.id, inputs: f.inputs.map(i => ({ name: i.name, type: i.type, label: i.label, ariaLabel: i.ariaLabel })) })),
  interactiveElements: p.interactiveElements.slice(0, 10),
})), null, 2)}

Generate 8-12 detailed accessibility test scenarios covering:
1. Keyboard navigation through all interactive elements
2. Screen reader compatibility (ARIA labels, roles, live regions)
3. Form accessibility (labels, error messages, field grouping)
4. Color contrast and visual indicators
5. Focus management (modals, dynamic content, page navigation)
6. Data table accessibility (headers, captions, navigation)
7. Document structure (headings, landmarks, page title)
8. Error identification and suggestion

Return ONLY a JSON array of TestScenario objects.`;

    const scenarios = await this._callClaude(system, user);
    return scenarios.map(s => ({ ...s, id: s.id || uuidv4(), type: 'Accessibility' }));
  }

  _fallbackGenerate(crawlResult, schemaResult) {
    // Rule-based fallback when no API key is available
    const RequirementsExtractor = require('../services/requirementsExtractor');
    const TestCaseGenerator = require('../services/testCaseGenerator');

    const extractor = new RequirementsExtractor();
    const generator = new TestCaseGenerator();

    // Transform crawlResult to old format for backward compatibility
    const oldFormat = {
      startUrl: crawlResult.startUrl,
      summary: crawlResult.summary,
      pages: crawlResult.pages,
      apis: (schemaResult?.endpoints || []).map(e => ({
        id: e.id,
        url: e.fullUrl,
        method: e.method,
        discoveredOnPage: crawlResult.startUrl,
        response: { status: e.status, contentType: e.contentType, bodyPreview: JSON.stringify(e.responseExample || {}).substring(0, 500) },
      })),
      forms: crawlResult.pages.flatMap(p => (p.forms || []).map(f => ({ ...f, pageUrl: p.url }))),
      elements: crawlResult.pages.flatMap(p => (p.interactiveElements || [])),
      errors: crawlResult.pages.filter(p => p.error).map(p => ({ url: p.url, error: p.error })),
    };

    const requirements = extractor.extract(oldFormat);
    const testResult = generator.generate(oldFormat, requirements);

    return {
      id: uuidv4(),
      timestamp: new Date().toISOString(),
      source: crawlResult.startUrl,
      generatedBy: 'rule-based-fallback',
      summary: testResult.summary,
      scenarios: testResult.testCases.map(tc => ({
        ...tc,
        automationHint: tc.automationNotes,
      })),
    };
  }

  _countBy(arr, key) {
    const counts = {};
    arr.forEach(item => {
      const val = item[key] || 'Unknown';
      counts[val] = (counts[val] || 0) + 1;
    });
    return counts;
  }
}

module.exports = SynthesisAgent;
