const puppeteer = require('puppeteer');
const { v4: uuidv4 } = require('uuid');

class WebCrawler {
  constructor(options = {}) {
    this.maxPages = options.maxPages || 20;
    this.maxDepth = options.maxDepth || 3;
    this.timeout = options.timeout || 30000;
    this.waitTime = options.waitTime || 2000;
    this.includeScreenshots = options.includeScreenshots || false;
    this.browser = null;
    this.visitedUrls = new Set();
    this.discoveredPages = [];
    this.discoveredApis = [];
    this.discoveredForms = [];
    this.discoveredElements = [];
    this.errors = [];
    this.onProgress = options.onProgress || (() => {});
  }

  async init() {
    this.browser = await puppeteer.launch({
      headless: 'new',
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-gpu',
        '--no-first-run',
        '--no-zygote',
        '--single-process'
      ]
    });
  }

  async crawl(startUrl) {
    if (!this.browser) await this.init();

    const baseUrl = new URL(startUrl);
    this.baseDomain = baseUrl.hostname;
    this.baseOrigin = baseUrl.origin;

    this.onProgress({ type: 'start', url: startUrl, message: `Starting crawl of ${startUrl}` });

    await this._crawlPage(startUrl, 0);

    await this.browser.close();
    this.browser = null;

    const result = {
      id: uuidv4(),
      startUrl,
      timestamp: new Date().toISOString(),
      summary: {
        pagesDiscovered: this.discoveredPages.length,
        apisDiscovered: this.discoveredApis.length,
        formsDiscovered: this.discoveredForms.length,
        interactiveElements: this.discoveredElements.length,
        errors: this.errors.length
      },
      pages: this.discoveredPages,
      apis: this.discoveredApis,
      forms: this.discoveredForms,
      elements: this.discoveredElements,
      errors: this.errors
    };

    this.onProgress({ type: 'complete', message: 'Crawl complete', summary: result.summary });

    return result;
  }

  async _crawlPage(url, depth) {
    if (depth > this.maxDepth) return;
    if (this.visitedUrls.size >= this.maxPages) return;
    if (this.visitedUrls.has(url)) return;

    this.visitedUrls.add(url);
    this.onProgress({
      type: 'crawling',
      url,
      depth,
      pagesVisited: this.visitedUrls.size,
      message: `Crawling: ${url} (depth: ${depth})`
    });

    let page;
    try {
      page = await this.browser.newPage();
      await page.setViewport({ width: 1920, height: 1080 });

      // Intercept network requests to discover APIs
      const apiCalls = [];
      await page.setRequestInterception(true);
      page.on('request', (request) => {
        const reqUrl = request.url();
        const resourceType = request.resourceType();

        if (resourceType === 'xhr' || resourceType === 'fetch') {
          apiCalls.push({
            url: reqUrl,
            method: request.method(),
            headers: request.headers(),
            postData: request.postData() || null,
            resourceType
          });
        }
        request.continue();
      });

      // Track network responses
      const apiResponses = [];
      page.on('response', async (response) => {
        const respUrl = response.url();
        const status = response.status();
        const contentType = response.headers()['content-type'] || '';

        if (contentType.includes('application/json') || contentType.includes('text/json')) {
          try {
            const body = await response.text();
            apiResponses.push({
              url: respUrl,
              status,
              contentType,
              bodyPreview: body.substring(0, 500)
            });
          } catch (e) {
            // Response body may not be available
          }
        }
      });

      await page.goto(url, { waitUntil: 'networkidle2', timeout: this.timeout });
      await new Promise(r => setTimeout(r, this.waitTime));

      // Get page info
      const pageInfo = await page.evaluate(() => {
        const title = document.title;
        const metaDescription = document.querySelector('meta[name="description"]')?.content || '';
        const h1 = Array.from(document.querySelectorAll('h1')).map(el => el.textContent.trim());
        const h2 = Array.from(document.querySelectorAll('h2')).map(el => el.textContent.trim());

        return { title, metaDescription, h1, h2 };
      });

      // Discover forms
      const forms = await this._discoverForms(page, url);

      // Discover interactive elements
      const elements = await this._discoverElements(page, url);

      // Discover links
      const links = await this._discoverLinks(page);

      // Record API calls for this page
      apiCalls.forEach(api => {
        const exists = this.discoveredApis.find(a => a.url === api.url && a.method === api.method);
        if (!exists) {
          const matchingResponse = apiResponses.find(r => r.url === api.url);
          this.discoveredApis.push({
            id: uuidv4(),
            ...api,
            discoveredOnPage: url,
            response: matchingResponse || null
          });
        }
      });

      let screenshot = null;
      if (this.includeScreenshots) {
        screenshot = await page.screenshot({ encoding: 'base64', fullPage: false });
      }

      this.discoveredPages.push({
        id: uuidv4(),
        url,
        depth,
        ...pageInfo,
        linksCount: links.length,
        formsCount: forms.length,
        elementsCount: elements.length,
        apiCallsCount: apiCalls.length,
        screenshot
      });

      // Recursively crawl discovered links
      for (const link of links) {
        if (this.visitedUrls.size >= this.maxPages) break;
        await this._crawlPage(link, depth + 1);
      }
    } catch (error) {
      this.errors.push({
        url,
        error: error.message,
        timestamp: new Date().toISOString()
      });
      this.onProgress({ type: 'error', url, message: `Error crawling ${url}: ${error.message}` });
    } finally {
      if (page) await page.close().catch(() => {});
    }
  }

  async _discoverForms(page, pageUrl) {
    const forms = await page.evaluate(() => {
      return Array.from(document.querySelectorAll('form')).map((form, index) => {
        const inputs = Array.from(form.querySelectorAll('input, select, textarea')).map(input => ({
          tag: input.tagName.toLowerCase(),
          type: input.type || input.tagName.toLowerCase(),
          name: input.name || '',
          id: input.id || '',
          placeholder: input.placeholder || '',
          required: input.required,
          label: input.labels?.[0]?.textContent?.trim() || '',
          options: input.tagName === 'SELECT'
            ? Array.from(input.options).map(o => ({ value: o.value, text: o.text }))
            : undefined,
          validationPattern: input.pattern || '',
          minLength: input.minLength > 0 ? input.minLength : undefined,
          maxLength: input.maxLength > 0 ? input.maxLength : undefined
        }));

        const submitBtn = form.querySelector('button[type="submit"], input[type="submit"]');

        return {
          action: form.action || '',
          method: form.method || 'GET',
          id: form.id || `form-${index}`,
          name: form.name || '',
          inputs,
          submitButton: submitBtn ? {
            text: submitBtn.textContent?.trim() || submitBtn.value || 'Submit',
            type: submitBtn.type
          } : null
        };
      });
    });

    forms.forEach(form => {
      this.discoveredForms.push({
        id: uuidv4(),
        pageUrl,
        ...form
      });
    });

    return forms;
  }

  async _discoverElements(page, pageUrl) {
    const elements = await page.evaluate(() => {
      const interactive = [];

      // Buttons
      document.querySelectorAll('button, [role="button"], input[type="button"]').forEach(el => {
        interactive.push({
          tag: el.tagName.toLowerCase(),
          type: 'button',
          text: el.textContent?.trim().substring(0, 100) || '',
          id: el.id || '',
          className: el.className || '',
          ariaLabel: el.getAttribute('aria-label') || '',
          disabled: el.disabled || false
        });
      });

      // Links/Navigation
      document.querySelectorAll('a[href], nav a').forEach(el => {
        interactive.push({
          tag: 'a',
          type: 'navigation',
          text: el.textContent?.trim().substring(0, 100) || '',
          href: el.href || '',
          id: el.id || '',
          ariaLabel: el.getAttribute('aria-label') || ''
        });
      });

      // Dropdowns/Menus
      document.querySelectorAll('[role="menu"], [role="listbox"], .dropdown, .menu').forEach(el => {
        interactive.push({
          tag: el.tagName.toLowerCase(),
          type: 'menu',
          id: el.id || '',
          className: el.className || '',
          childCount: el.children.length
        });
      });

      // Modals/Dialogs
      document.querySelectorAll('[role="dialog"], .modal, [data-modal]').forEach(el => {
        interactive.push({
          tag: el.tagName.toLowerCase(),
          type: 'modal',
          id: el.id || '',
          className: el.className || '',
          visible: el.offsetParent !== null
        });
      });

      // Tabs
      document.querySelectorAll('[role="tab"], [role="tablist"]').forEach(el => {
        interactive.push({
          tag: el.tagName.toLowerCase(),
          type: 'tab',
          text: el.textContent?.trim().substring(0, 100) || '',
          id: el.id || '',
          ariaSelected: el.getAttribute('aria-selected') || ''
        });
      });

      // Tables
      document.querySelectorAll('table').forEach(el => {
        const headers = Array.from(el.querySelectorAll('th')).map(th => th.textContent?.trim());
        const rowCount = el.querySelectorAll('tbody tr').length;
        interactive.push({
          tag: 'table',
          type: 'data-table',
          id: el.id || '',
          headers,
          rowCount,
          hasPagination: !!el.closest('[class*="pagination"]') || !!document.querySelector('[class*="pagination"]')
        });
      });

      return interactive;
    });

    elements.forEach(el => {
      this.discoveredElements.push({
        id: uuidv4(),
        pageUrl,
        ...el
      });
    });

    return elements;
  }

  async _discoverLinks(page) {
    const links = await page.evaluate((baseDomain) => {
      return Array.from(document.querySelectorAll('a[href]'))
        .map(a => a.href)
        .filter(href => {
          try {
            const url = new URL(href);
            return url.hostname === baseDomain
              && !href.includes('#')
              && !href.match(/\.(pdf|jpg|jpeg|png|gif|svg|css|js|ico|woff|woff2|ttf|eot)$/i);
          } catch {
            return false;
          }
        });
    }, this.baseDomain);

    return [...new Set(links)];
  }
}

module.exports = WebCrawler;
