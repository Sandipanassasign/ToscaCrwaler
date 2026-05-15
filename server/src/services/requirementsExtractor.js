const { v4: uuidv4 } = require('uuid');

class RequirementsExtractor {
  extract(crawlResult) {
    const requirements = [];

    // Extract page-level requirements
    this._extractPageRequirements(crawlResult, requirements);

    // Extract form-based requirements
    this._extractFormRequirements(crawlResult, requirements);

    // Extract navigation requirements
    this._extractNavigationRequirements(crawlResult, requirements);

    // Extract API requirements
    this._extractApiRequirements(crawlResult, requirements);

    // Extract data display requirements
    this._extractDataDisplayRequirements(crawlResult, requirements);

    // Extract accessibility requirements
    this._extractAccessibilityRequirements(crawlResult, requirements);

    return {
      id: uuidv4(),
      sourceUrl: crawlResult.startUrl,
      timestamp: new Date().toISOString(),
      totalRequirements: requirements.length,
      categories: this._categorize(requirements),
      requirements
    };
  }

  _extractPageRequirements(crawlResult, requirements) {
    crawlResult.pages.forEach(page => {
      requirements.push({
        id: uuidv4(),
        category: 'Page Structure',
        priority: 'High',
        type: 'Functional',
        title: `Page: ${page.title || page.url}`,
        description: `The application shall display a page at URL "${page.url}" with title "${page.title || 'N/A'}"`,
        details: {
          url: page.url,
          title: page.title,
          headings: [...(page.h1 || []), ...(page.h2 || [])],
          hasFormsCount: page.formsCount,
          hasElements: page.elementsCount,
          apiCallsOnLoad: page.apiCallsCount
        },
        acceptance: [
          `Page at ${page.url} loads successfully with HTTP 200`,
          page.title ? `Page title displays "${page.title}"` : null,
          page.h1?.length ? `Page shows heading: "${page.h1[0]}"` : null,
          page.formsCount > 0 ? `Page contains ${page.formsCount} form(s)` : null,
          page.apiCallsCount > 0 ? `Page makes ${page.apiCallsCount} API call(s) on load` : null
        ].filter(Boolean)
      });
    });
  }

  _extractFormRequirements(crawlResult, requirements) {
    crawlResult.forms.forEach(form => {
      const formName = form.name || form.id || 'Unnamed Form';
      const requiredFields = form.inputs.filter(i => i.required);
      const optionalFields = form.inputs.filter(i => !i.required);

      requirements.push({
        id: uuidv4(),
        category: 'Form Handling',
        priority: 'High',
        type: 'Functional',
        title: `Form: ${formName} on ${form.pageUrl}`,
        description: `The application shall provide a form "${formName}" with ${form.inputs.length} field(s) that submits via ${form.method.toUpperCase()} to ${form.action || 'self'}`,
        details: {
          formId: form.id,
          method: form.method,
          action: form.action,
          totalFields: form.inputs.length,
          requiredFields: requiredFields.length,
          optionalFields: optionalFields.length,
          fields: form.inputs.map(i => ({
            name: i.name || i.id,
            type: i.type,
            required: i.required,
            label: i.label,
            hasValidation: !!i.validationPattern
          }))
        },
        acceptance: [
          `Form "${formName}" is displayed on page ${form.pageUrl}`,
          ...requiredFields.map(f => `Field "${f.label || f.name || f.id}" is required and shows validation error when empty`),
          ...form.inputs.filter(i => i.validationPattern).map(f => `Field "${f.label || f.name || f.id}" validates against pattern: ${f.validationPattern}`),
          ...form.inputs.filter(i => i.type === 'email').map(f => `Field "${f.label || f.name || f.id}" validates email format`),
          ...form.inputs.filter(i => i.type === 'password').map(f => `Field "${f.label || f.name || f.id}" masks password input`),
          form.submitButton ? `Submit button "${form.submitButton.text}" is present and functional` : 'Form can be submitted',
          `Form submits data via ${form.method.toUpperCase()} method`,
          'Form shows appropriate success/error messages after submission'
        ]
      });

      // Add field-specific validation requirements
      form.inputs.forEach(input => {
        if (input.required || input.validationPattern || input.minLength || input.maxLength) {
          requirements.push({
            id: uuidv4(),
            category: 'Input Validation',
            priority: 'Medium',
            type: 'Functional',
            title: `Validation: ${input.label || input.name || input.id} (${formName})`,
            description: `Input field "${input.label || input.name || input.id}" in form "${formName}" shall enforce validation rules`,
            details: {
              field: input.name || input.id,
              type: input.type,
              required: input.required,
              pattern: input.validationPattern,
              minLength: input.minLength,
              maxLength: input.maxLength
            },
            acceptance: [
              input.required ? 'Field is mandatory and cannot be empty' : null,
              input.validationPattern ? `Field validates against regex pattern: ${input.validationPattern}` : null,
              input.minLength ? `Field requires minimum ${input.minLength} characters` : null,
              input.maxLength ? `Field allows maximum ${input.maxLength} characters` : null,
              'Appropriate error message displayed for invalid input'
            ].filter(Boolean)
          });
        }
      });
    });
  }

  _extractNavigationRequirements(crawlResult, requirements) {
    const navElements = crawlResult.elements.filter(e => e.type === 'navigation');
    const uniqueNavTexts = [...new Set(navElements.map(n => n.text).filter(Boolean))];

    if (uniqueNavTexts.length > 0) {
      requirements.push({
        id: uuidv4(),
        category: 'Navigation',
        priority: 'High',
        type: 'Functional',
        title: 'Application Navigation Structure',
        description: `The application shall provide navigation with ${uniqueNavTexts.length} discoverable links/menu items`,
        details: {
          navigationItems: uniqueNavTexts.slice(0, 50),
          totalLinks: navElements.length
        },
        acceptance: [
          'All navigation links are visible and clickable',
          'Navigation links lead to correct destination pages',
          'Current page/section is highlighted in navigation',
          'Navigation is accessible via keyboard (Tab key)',
          ...uniqueNavTexts.slice(0, 10).map(t => `Navigation item "${t}" is functional`)
        ]
      });
    }

    // Tab requirements
    const tabs = crawlResult.elements.filter(e => e.type === 'tab');
    if (tabs.length > 0) {
      requirements.push({
        id: uuidv4(),
        category: 'Navigation',
        priority: 'Medium',
        type: 'Functional',
        title: 'Tab Navigation',
        description: `The application uses tab-based navigation with ${tabs.length} tab element(s)`,
        details: { tabs: tabs.map(t => ({ text: t.text, id: t.id })) },
        acceptance: [
          'Tabs are clickable and switch content correctly',
          'Active tab is visually distinguished',
          'Tab content loads without page refresh',
          'Tabs are keyboard accessible'
        ]
      });
    }
  }

  _extractApiRequirements(crawlResult, requirements) {
    const apisByMethod = {};
    crawlResult.apis.forEach(api => {
      const key = `${api.method} ${new URL(api.url).pathname}`;
      if (!apisByMethod[key]) {
        apisByMethod[key] = { ...api, occurrences: 1 };
      } else {
        apisByMethod[key].occurrences++;
      }
    });

    Object.values(apisByMethod).forEach(api => {
      let parsedUrl;
      try {
        parsedUrl = new URL(api.url);
      } catch {
        return;
      }

      requirements.push({
        id: uuidv4(),
        category: 'API Integration',
        priority: 'High',
        type: 'Functional',
        title: `API: ${api.method} ${parsedUrl.pathname}`,
        description: `The application shall make a ${api.method} request to ${parsedUrl.pathname}`,
        details: {
          endpoint: parsedUrl.pathname,
          method: api.method,
          fullUrl: api.url,
          discoveredOnPage: api.discoveredOnPage,
          hasRequestBody: !!api.postData,
          responseStatus: api.response?.status,
          responseType: api.response?.contentType,
          responsePreview: api.response?.bodyPreview
        },
        acceptance: [
          `API endpoint ${parsedUrl.pathname} responds to ${api.method} requests`,
          api.response?.status ? `API returns HTTP ${api.response.status} status` : 'API returns appropriate HTTP status code',
          api.response?.contentType?.includes('json') ? 'API returns valid JSON response' : 'API returns expected content type',
          'API handles error scenarios gracefully',
          api.postData ? 'API validates request body format' : null,
          'API response time is within acceptable limits'
        ].filter(Boolean)
      });
    });
  }

  _extractDataDisplayRequirements(crawlResult, requirements) {
    const tables = crawlResult.elements.filter(e => e.type === 'data-table');
    tables.forEach(table => {
      requirements.push({
        id: uuidv4(),
        category: 'Data Display',
        priority: 'Medium',
        type: 'Functional',
        title: `Data Table: ${table.id || 'on ' + table.pageUrl}`,
        description: `The application shall display data in a table format with columns: ${(table.headers || []).join(', ') || 'N/A'}`,
        details: {
          headers: table.headers,
          rowCount: table.rowCount,
          hasPagination: table.hasPagination,
          pageUrl: table.pageUrl
        },
        acceptance: [
          'Table displays data with correct column headers',
          `Table shows ${table.rowCount} row(s) of data`,
          table.hasPagination ? 'Table pagination works correctly' : null,
          'Table data is properly aligned and formatted',
          'Table handles empty data state gracefully'
        ].filter(Boolean)
      });
    });
  }

  _extractAccessibilityRequirements(crawlResult, requirements) {
    requirements.push({
      id: uuidv4(),
      category: 'Accessibility',
      priority: 'Medium',
      type: 'Non-Functional',
      title: 'General Accessibility Requirements',
      description: 'The application shall meet basic web accessibility standards',
      details: {
        pagesChecked: crawlResult.pages.length,
        formsChecked: crawlResult.forms.length,
        elementsChecked: crawlResult.elements.length
      },
      acceptance: [
        'All interactive elements are keyboard accessible',
        'All images have alt text',
        'Form fields have associated labels',
        'Color contrast meets WCAG 2.1 AA standards',
        'Focus indicators are visible for keyboard navigation',
        'ARIA labels are present for dynamic content',
        'Page structure uses semantic HTML elements'
      ]
    });
  }

  _categorize(requirements) {
    const categories = {};
    requirements.forEach(req => {
      if (!categories[req.category]) {
        categories[req.category] = { count: 0, priorities: { High: 0, Medium: 0, Low: 0 } };
      }
      categories[req.category].count++;
      categories[req.category].priorities[req.priority]++;
    });
    return categories;
  }
}

module.exports = RequirementsExtractor;
