const { v4: uuidv4 } = require('uuid');

class TestCaseGenerator {
  generate(crawlResult, requirements) {
    const testCases = [];

    // Generate UI test cases
    this._generatePageLoadTests(crawlResult, testCases);
    this._generateFormTests(crawlResult, testCases);
    this._generateNavigationTests(crawlResult, testCases);
    this._generateUIInteractionTests(crawlResult, testCases);
    this._generateResponsiveTests(crawlResult, testCases);

    // Generate API test cases
    this._generateApiTests(crawlResult, testCases);

    // Generate integration tests
    this._generateIntegrationTests(crawlResult, testCases);

    // Generate negative/edge-case tests
    this._generateNegativeTests(crawlResult, testCases);

    // Generate performance test scenarios
    this._generatePerformanceTests(crawlResult, testCases);

    return {
      id: uuidv4(),
      sourceUrl: crawlResult.startUrl,
      timestamp: new Date().toISOString(),
      totalTestCases: testCases.length,
      summary: this._summarize(testCases),
      testCases
    };
  }

  _generatePageLoadTests(crawlResult, testCases) {
    crawlResult.pages.forEach(page => {
      testCases.push({
        id: uuidv4(),
        category: 'UI - Page Load',
        type: 'UI',
        priority: 'High',
        title: `Verify page loads: ${page.title || page.url}`,
        description: `Validate that the page at ${page.url} loads successfully with all expected elements`,
        preconditions: ['Application is accessible', 'User has appropriate access permissions'],
        steps: [
          { step: 1, action: `Navigate to ${page.url}`, expected: 'Page begins loading' },
          { step: 2, action: 'Wait for page to fully load', expected: 'Page loads within 5 seconds without errors' },
          { step: 3, action: 'Verify page title', expected: `Page title is "${page.title || 'present'}"` },
          ...(page.h1 || []).map((h, i) => ({
            step: 4 + i,
            action: `Verify heading "${h}" is displayed`,
            expected: `Heading "${h}" is visible on the page`
          })),
          {
            step: 4 + (page.h1?.length || 0),
            action: 'Check browser console for errors',
            expected: 'No JavaScript errors in console'
          }
        ],
        testData: { url: page.url, expectedTitle: page.title },
        tags: ['smoke', 'page-load', 'ui'],
        automationNotes: `Use Selenium/Cypress to navigate to URL and assert page title. Check for console errors using browser log API.`
      });
    });
  }

  _generateFormTests(crawlResult, testCases) {
    crawlResult.forms.forEach(form => {
      const formName = form.name || form.id || 'form';
      const requiredFields = form.inputs.filter(i => i.required);
      const allFields = form.inputs;

      // Positive test - valid form submission
      testCases.push({
        id: uuidv4(),
        category: 'UI - Form Submission',
        type: 'UI',
        priority: 'High',
        title: `Submit ${formName} with valid data`,
        description: `Validate successful form submission with all valid data for ${formName}`,
        preconditions: [`Navigate to ${form.pageUrl}`, `Form "${formName}" is visible`],
        steps: [
          ...allFields.map((field, i) => ({
            step: i + 1,
            action: `Enter valid data in "${field.label || field.name || field.id}" (${field.type})`,
            expected: `Field accepts input without validation errors`,
            testData: this._generateSampleData(field)
          })),
          {
            step: allFields.length + 1,
            action: `Click "${form.submitButton?.text || 'Submit'}" button`,
            expected: 'Form is submitted successfully'
          },
          {
            step: allFields.length + 2,
            action: 'Verify success response',
            expected: 'Success message displayed or redirect to expected page'
          }
        ],
        testData: {
          formAction: form.action,
          formMethod: form.method,
          fields: allFields.map(f => ({ name: f.name || f.id, type: f.type, sampleData: this._generateSampleData(f) }))
        },
        tags: ['form', 'positive', 'ui'],
        automationNotes: `Fill each form field with valid test data and submit. Assert success message or redirect.`
      });

      // Negative test - empty required fields
      if (requiredFields.length > 0) {
        testCases.push({
          id: uuidv4(),
          category: 'UI - Form Validation',
          type: 'UI',
          priority: 'High',
          title: `Validate required fields in ${formName}`,
          description: `Verify validation errors appear when required fields are left empty in ${formName}`,
          preconditions: [`Navigate to ${form.pageUrl}`, `Form "${formName}" is visible`],
          steps: [
            {
              step: 1,
              action: `Click "${form.submitButton?.text || 'Submit'}" without filling any fields`,
              expected: 'Form is not submitted'
            },
            ...requiredFields.map((field, i) => ({
              step: i + 2,
              action: `Check validation for "${field.label || field.name || field.id}"`,
              expected: `Validation error message displayed for required field "${field.label || field.name || field.id}"`
            }))
          ],
          testData: { requiredFields: requiredFields.map(f => f.name || f.id) },
          tags: ['form', 'validation', 'negative', 'ui'],
          automationNotes: `Submit form without data. Assert each required field shows validation error.`
        });
      }

      // Field-specific validation tests
      allFields.forEach(field => {
        if (field.type === 'email') {
          testCases.push({
            id: uuidv4(),
            category: 'UI - Input Validation',
            type: 'UI',
            priority: 'Medium',
            title: `Validate email format: ${field.label || field.name || field.id}`,
            description: `Verify email field validates format correctly`,
            preconditions: [`Navigate to ${form.pageUrl}`],
            steps: [
              { step: 1, action: 'Enter invalid email "notanemail"', expected: 'Validation error shown' },
              { step: 2, action: 'Enter invalid email "test@"', expected: 'Validation error shown' },
              { step: 3, action: 'Enter invalid email "@domain.com"', expected: 'Validation error shown' },
              { step: 4, action: 'Enter valid email "test@example.com"', expected: 'No validation error' }
            ],
            testData: { invalidEmails: ['notanemail', 'test@', '@domain.com'], validEmail: 'test@example.com' },
            tags: ['validation', 'email', 'ui'],
            automationNotes: `Test email field with invalid and valid inputs. Assert appropriate validation messages.`
          });
        }

        if (field.type === 'password') {
          testCases.push({
            id: uuidv4(),
            category: 'UI - Security',
            type: 'UI',
            priority: 'High',
            title: `Validate password field: ${field.label || field.name || field.id}`,
            description: `Verify password field security and validation`,
            preconditions: [`Navigate to ${form.pageUrl}`],
            steps: [
              { step: 1, action: 'Enter text in password field', expected: 'Text is masked (shown as dots/asterisks)' },
              { step: 2, action: 'Inspect field type in DOM', expected: 'Input type is "password"' },
              { step: 3, action: 'Check password is not logged or visible in network requests as plaintext', expected: 'Password is transmitted securely' }
            ],
            testData: {},
            tags: ['security', 'password', 'ui'],
            automationNotes: `Assert input type=password. Check network requests don't contain plain text password.`
          });
        }

        if (field.maxLength) {
          testCases.push({
            id: uuidv4(),
            category: 'UI - Input Validation',
            type: 'UI',
            priority: 'Medium',
            title: `Validate max length: ${field.label || field.name || field.id}`,
            description: `Verify field enforces maximum length of ${field.maxLength} characters`,
            preconditions: [`Navigate to ${form.pageUrl}`],
            steps: [
              { step: 1, action: `Enter ${field.maxLength} characters`, expected: 'Field accepts input' },
              { step: 2, action: `Enter ${field.maxLength + 10} characters`, expected: `Field truncates or rejects input beyond ${field.maxLength} characters` }
            ],
            testData: { maxLength: field.maxLength },
            tags: ['validation', 'boundary', 'ui'],
            automationNotes: `Test boundary conditions for maxLength=${field.maxLength}.`
          });
        }
      });
    });
  }

  _generateNavigationTests(crawlResult, testCases) {
    const navElements = crawlResult.elements.filter(e => e.type === 'navigation');
    const uniqueNavs = [];
    const seen = new Set();
    navElements.forEach(nav => {
      const key = nav.text || nav.href;
      if (key && !seen.has(key)) {
        seen.add(key);
        uniqueNavs.push(nav);
      }
    });

    if (uniqueNavs.length > 0) {
      testCases.push({
        id: uuidv4(),
        category: 'UI - Navigation',
        type: 'UI',
        priority: 'High',
        title: 'Verify application navigation links',
        description: 'Validate all navigation links work correctly and lead to expected pages',
        preconditions: ['Application is loaded', 'User is on the home page'],
        steps: uniqueNavs.slice(0, 15).map((nav, i) => ({
          step: i + 1,
          action: `Click navigation link "${nav.text || nav.href}"`,
          expected: `Page navigates to ${nav.href || 'expected destination'} without errors`
        })),
        testData: { links: uniqueNavs.map(n => ({ text: n.text, href: n.href })) },
        tags: ['navigation', 'smoke', 'ui'],
        automationNotes: `Iterate through navigation links. Click each and verify URL changes. Check for 404 errors.`
      });
    }

    // Breadcrumb/Back navigation
    if (crawlResult.pages.length > 1) {
      testCases.push({
        id: uuidv4(),
        category: 'UI - Navigation',
        type: 'UI',
        priority: 'Medium',
        title: 'Verify browser back/forward navigation',
        description: 'Validate browser history navigation works correctly across discovered pages',
        preconditions: ['Application is loaded'],
        steps: [
          { step: 1, action: `Navigate to ${crawlResult.pages[0]?.url}`, expected: 'First page loads' },
          { step: 2, action: crawlResult.pages[1] ? `Navigate to ${crawlResult.pages[1].url}` : 'Click any internal link', expected: 'Second page loads' },
          { step: 3, action: 'Click browser Back button', expected: 'Returns to first page' },
          { step: 4, action: 'Click browser Forward button', expected: 'Returns to second page' }
        ],
        testData: {},
        tags: ['navigation', 'browser-history', 'ui'],
        automationNotes: `Use browser navigation API (back/forward). Assert URL and page content after each navigation.`
      });
    }
  }

  _generateUIInteractionTests(crawlResult, testCases) {
    // Button tests
    const buttons = crawlResult.elements.filter(e => e.type === 'button' && e.text);
    const uniqueButtons = [];
    const seenBtns = new Set();
    buttons.forEach(btn => {
      if (!seenBtns.has(btn.text)) {
        seenBtns.add(btn.text);
        uniqueButtons.push(btn);
      }
    });

    uniqueButtons.slice(0, 10).forEach(btn => {
      testCases.push({
        id: uuidv4(),
        category: 'UI - Interaction',
        type: 'UI',
        priority: 'Medium',
        title: `Verify button: "${btn.text}"`,
        description: `Validate that button "${btn.text}" is functional and performs expected action`,
        preconditions: [`Navigate to ${btn.pageUrl}`, `Button "${btn.text}" is visible`],
        steps: [
          { step: 1, action: `Locate button "${btn.text}" on the page`, expected: 'Button is visible and enabled' },
          { step: 2, action: `Click button "${btn.text}"`, expected: 'Button responds to click with expected action' },
          { step: 3, action: 'Verify the resulting action', expected: 'Expected behavior occurs (modal opens, data updates, navigation, etc.)' }
        ],
        testData: { buttonText: btn.text, buttonId: btn.id, page: btn.pageUrl },
        tags: ['interaction', 'button', 'ui'],
        automationNotes: `Click button by text/id. Assert expected DOM changes or network requests.`
      });
    });

    // Modal/Dialog tests
    const modals = crawlResult.elements.filter(e => e.type === 'modal');
    if (modals.length > 0) {
      testCases.push({
        id: uuidv4(),
        category: 'UI - Modal/Dialog',
        type: 'UI',
        priority: 'Medium',
        title: 'Verify modal/dialog functionality',
        description: `Validate ${modals.length} discovered modal(s)/dialog(s) open and close correctly`,
        preconditions: ['Application is loaded'],
        steps: [
          { step: 1, action: 'Trigger modal open action', expected: 'Modal appears with overlay' },
          { step: 2, action: 'Verify modal content', expected: 'Modal displays expected content' },
          { step: 3, action: 'Click close button or overlay', expected: 'Modal closes' },
          { step: 4, action: 'Press Escape key while modal is open', expected: 'Modal closes via keyboard' }
        ],
        testData: { modalCount: modals.length },
        tags: ['modal', 'interaction', 'ui'],
        automationNotes: `Trigger modal open. Assert modal visibility. Test close via button, overlay click, and Escape key.`
      });
    }
  }

  _generateResponsiveTests(crawlResult, testCases) {
    testCases.push({
      id: uuidv4(),
      category: 'UI - Responsive Design',
      type: 'UI',
      priority: 'Medium',
      title: 'Verify responsive design across viewports',
      description: 'Validate application renders correctly across different screen sizes',
      preconditions: ['Application is accessible'],
      steps: [
        { step: 1, action: 'View application at 1920x1080 (Desktop)', expected: 'Layout renders correctly for desktop' },
        { step: 2, action: 'View application at 1024x768 (Tablet Landscape)', expected: 'Layout adapts for tablet' },
        { step: 3, action: 'View application at 768x1024 (Tablet Portrait)', expected: 'Layout adapts for portrait tablet' },
        { step: 4, action: 'View application at 375x667 (Mobile)', expected: 'Layout adapts for mobile screen' },
        { step: 5, action: 'Check for horizontal scrollbar on each viewport', expected: 'No unwanted horizontal scroll' },
        { step: 6, action: 'Verify text readability on each viewport', expected: 'Text is readable without zooming' }
      ],
      testData: {
        viewports: [
          { name: 'Desktop', width: 1920, height: 1080 },
          { name: 'Tablet Landscape', width: 1024, height: 768 },
          { name: 'Tablet Portrait', width: 768, height: 1024 },
          { name: 'Mobile', width: 375, height: 667 }
        ]
      },
      tags: ['responsive', 'cross-device', 'ui'],
      automationNotes: `Use viewport resizing. Take screenshots at each size for visual comparison.`
    });
  }

  _generateApiTests(crawlResult, testCases) {
    const apisByEndpoint = {};
    crawlResult.apis.forEach(api => {
      let parsedUrl;
      try { parsedUrl = new URL(api.url); } catch { return; }
      const key = `${api.method} ${parsedUrl.pathname}`;
      if (!apisByEndpoint[key]) apisByEndpoint[key] = api;
    });

    Object.values(apisByEndpoint).forEach(api => {
      let parsedUrl;
      try { parsedUrl = new URL(api.url); } catch { return; }

      // Positive API test
      testCases.push({
        id: uuidv4(),
        category: 'API - Functional',
        type: 'API',
        priority: 'High',
        title: `API: ${api.method} ${parsedUrl.pathname}`,
        description: `Validate ${api.method} ${parsedUrl.pathname} returns expected response`,
        preconditions: ['API server is running', 'Valid authentication token (if required)'],
        steps: [
          { step: 1, action: `Send ${api.method} request to ${parsedUrl.pathname}`, expected: 'Request is accepted by server' },
          { step: 2, action: 'Verify response status code', expected: `Status code is ${api.response?.status || '200/201'}` },
          { step: 3, action: 'Verify response content type', expected: `Content-Type is ${api.response?.contentType || 'application/json'}` },
          { step: 4, action: 'Validate response body structure', expected: 'Response body matches expected schema' },
          { step: 5, action: 'Verify response time', expected: 'Response time is under 2000ms' }
        ],
        testData: {
          endpoint: parsedUrl.pathname,
          method: api.method,
          fullUrl: api.url,
          requestBody: api.postData ? JSON.parse(api.postData).toString() : null,
          expectedStatus: api.response?.status,
          responsePreview: api.response?.bodyPreview
        },
        tags: ['api', 'functional', api.method.toLowerCase()],
        automationNotes: `Use REST client (Axios, fetch, RestAssured). Send ${api.method} to ${parsedUrl.pathname}. Assert status, headers, and body schema.`
      });

      // Negative API tests
      testCases.push({
        id: uuidv4(),
        category: 'API - Negative',
        type: 'API',
        priority: 'Medium',
        title: `API Negative: ${api.method} ${parsedUrl.pathname}`,
        description: `Validate error handling for ${api.method} ${parsedUrl.pathname}`,
        preconditions: ['API server is running'],
        steps: [
          { step: 1, action: `Send request without authentication (if applicable)`, expected: 'Returns 401 Unauthorized' },
          { step: 2, action: 'Send request with invalid parameters', expected: 'Returns 400 Bad Request with error details' },
          { step: 3, action: 'Send request to non-existent resource ID', expected: 'Returns 404 Not Found' },
          ...(api.method === 'POST' || api.method === 'PUT' ? [
            { step: 4, action: 'Send request with malformed JSON body', expected: 'Returns 400 Bad Request' },
            { step: 5, action: 'Send request with missing required fields', expected: 'Returns 400/422 with validation errors' }
          ] : [])
        ],
        testData: { endpoint: parsedUrl.pathname, method: api.method },
        tags: ['api', 'negative', 'error-handling'],
        automationNotes: `Test error scenarios: no auth, bad params, invalid IDs, malformed bodies.`
      });
    });
  }

  _generateIntegrationTests(crawlResult, testCases) {
    // For each form that has associated API calls, create integration tests
    crawlResult.forms.forEach(form => {
      const relatedApis = crawlResult.apis.filter(api => {
        try {
          const apiPath = new URL(api.url).pathname;
          return api.discoveredOnPage === form.pageUrl ||
            (form.action && form.action.includes(apiPath));
        } catch {
          return false;
        }
      });

      if (relatedApis.length > 0) {
        testCases.push({
          id: uuidv4(),
          category: 'Integration - Form to API',
          type: 'Integration',
          priority: 'High',
          title: `Integration: ${form.name || form.id || 'Form'} submission flow`,
          description: `Validate end-to-end form submission from UI through API for ${form.name || form.id || 'form'} on ${form.pageUrl}`,
          preconditions: [`Navigate to ${form.pageUrl}`, 'All services are running'],
          steps: [
            { step: 1, action: 'Fill form with valid test data', expected: 'All fields accept input' },
            { step: 2, action: 'Submit the form', expected: 'Form submission triggers API call' },
            { step: 3, action: 'Verify API request payload', expected: 'API receives correct data from form' },
            { step: 4, action: 'Verify API response', expected: 'API returns success response' },
            { step: 5, action: 'Verify UI updates after submission', expected: 'UI reflects the submitted data or shows success' }
          ],
          testData: {
            formPage: form.pageUrl,
            relatedApis: relatedApis.map(a => ({ method: a.method, url: a.url }))
          },
          tags: ['integration', 'form-api', 'e2e'],
          automationNotes: `Use Cypress/Playwright to fill form, intercept network request, assert request payload and UI update.`
        });
      }
    });
  }

  _generateNegativeTests(crawlResult, testCases) {
    testCases.push({
      id: uuidv4(),
      category: 'Negative - Error Handling',
      type: 'UI',
      priority: 'Medium',
      title: 'Verify 404 page handling',
      description: 'Validate the application handles non-existent URLs gracefully',
      preconditions: ['Application is accessible'],
      steps: [
        { step: 1, action: `Navigate to ${crawlResult.startUrl}/nonexistent-page-${Date.now()}`, expected: '404 page or redirect is shown' },
        { step: 2, action: 'Verify error page content', expected: 'User-friendly error message displayed' },
        { step: 3, action: 'Verify navigation back to home', expected: 'User can navigate back to valid pages' }
      ],
      testData: {},
      tags: ['negative', 'error-handling', 'ui'],
      automationNotes: `Navigate to invalid URL. Assert 404 page content or redirect behavior.`
    });

    // XSS test
    if (crawlResult.forms.length > 0) {
      testCases.push({
        id: uuidv4(),
        category: 'Security - XSS',
        type: 'Security',
        priority: 'High',
        title: 'Verify XSS protection on input fields',
        description: 'Validate that input fields sanitize script injection attempts',
        preconditions: ['Application is accessible', 'Form fields are available'],
        steps: [
          { step: 1, action: 'Enter <script>alert("xss")</script> in text fields', expected: 'Script is not executed' },
          { step: 2, action: 'Enter <img onerror=alert("xss") src=x> in text fields', expected: 'Event handler is not executed' },
          { step: 3, action: 'Submit form with script injection payloads', expected: 'Input is sanitized/escaped in response' },
          { step: 4, action: 'Verify the displayed output', expected: 'Script tags are rendered as text, not executed' }
        ],
        testData: {
          xssPayloads: [
            '<script>alert("xss")</script>',
            '<img onerror=alert("xss") src=x>',
            '"><script>alert("xss")</script>',
            "javascript:alert('xss')"
          ]
        },
        tags: ['security', 'xss', 'negative'],
        automationNotes: `Inject XSS payloads into form fields. Assert no script execution. Check response encoding.`
      });
    }
  }

  _generatePerformanceTests(crawlResult, testCases) {
    testCases.push({
      id: uuidv4(),
      category: 'Performance',
      type: 'Performance',
      priority: 'Medium',
      title: 'Verify page load performance',
      description: 'Validate page load times are within acceptable thresholds',
      preconditions: ['Application is accessible', 'Network conditions are stable'],
      steps: crawlResult.pages.slice(0, 5).map((page, i) => ({
        step: i + 1,
        action: `Measure load time for ${page.url}`,
        expected: 'Page loads within 3 seconds'
      })),
      testData: {
        pages: crawlResult.pages.slice(0, 5).map(p => p.url),
        thresholds: { firstContentfulPaint: '1.5s', timeToInteractive: '3s', largestContentfulPaint: '2.5s' }
      },
      tags: ['performance', 'load-time'],
      automationNotes: `Use Lighthouse or Performance API. Measure FCP, TTI, LCP for each page. Assert against thresholds.`
    });
  }

  _generateSampleData(field) {
    switch (field.type) {
      case 'email': return 'testuser@example.com';
      case 'password': return 'TestP@ss123!';
      case 'tel': return '+1-555-123-4567';
      case 'number': return '42';
      case 'date': return '2024-01-15';
      case 'url': return 'https://example.com';
      case 'text':
        if (field.name?.toLowerCase().includes('name') || field.label?.toLowerCase().includes('name')) return 'John Doe';
        if (field.name?.toLowerCase().includes('address') || field.label?.toLowerCase().includes('address')) return '123 Test Street';
        if (field.name?.toLowerCase().includes('city')) return 'Test City';
        if (field.name?.toLowerCase().includes('zip') || field.name?.toLowerCase().includes('postal')) return '10001';
        if (field.name?.toLowerCase().includes('phone')) return '+1-555-123-4567';
        return 'Test input data';
      case 'textarea': return 'This is a detailed test input for the textarea field.';
      case 'checkbox': return 'checked';
      case 'radio': return 'selected';
      case 'select': return field.options?.[0]?.value || 'option1';
      default: return 'test-value';
    }
  }

  _summarize(testCases) {
    const byCategory = {};
    const byType = {};
    const byPriority = {};

    testCases.forEach(tc => {
      byCategory[tc.category] = (byCategory[tc.category] || 0) + 1;
      byType[tc.type] = (byType[tc.type] || 0) + 1;
      byPriority[tc.priority] = (byPriority[tc.priority] || 0) + 1;
    });

    return { byCategory, byType, byPriority };
  }
}

module.exports = TestCaseGenerator;
