const { chromium } = require('playwright');
const { v4: uuidv4 } = require('uuid');

class CrawlerAgent {
  constructor(options = {}) {
    this.maxPages = options.maxPages || 20;
    this.maxDepth = options.maxDepth || 3;
    this.timeout = options.timeout || 30000;
    this.waitTime = options.waitTime || 2000;
    this.browser = null;
    this.visitedUrls = new Set();
    this.pages = [];
    this.onProgress = options.onProgress || (() => {});
  }

  async init() {
    this.browser = await chromium.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage']
    });
  }

  async crawl(startUrl) {
    if (!this.browser) await this.init();

    const baseUrl = new URL(startUrl);
    this.baseDomain = baseUrl.hostname;
    this.baseOrigin = baseUrl.origin;

    this.onProgress({ type: 'start', url: startUrl, message: `[CrawlerAgent] Starting crawl of ${startUrl}` });

    await this._crawlPage(startUrl, 0);

    await this.browser.close();
    this.browser = null;

    const result = {
      id: uuidv4(),
      startUrl,
      timestamp: new Date().toISOString(),
      summary: {
        pagesDiscovered: this.pages.length,
        totalForms: this.pages.reduce((s, p) => s + p.forms.length, 0),
        totalLinks: this.pages.reduce((s, p) => s + p.links.length, 0),
        totalInteractiveElements: this.pages.reduce((s, p) => s + p.interactiveElements.length, 0),
      },
      pages: this.pages,
    };

    this.onProgress({ type: 'complete', message: `[CrawlerAgent] Crawl complete: ${result.summary.pagesDiscovered} pages`, summary: result.summary });
    return result;
  }

  async _crawlPage(url, depth) {
    if (depth > this.maxDepth) return;
    if (this.visitedUrls.size >= this.maxPages) return;
    if (this.visitedUrls.has(url)) return;

    this.visitedUrls.add(url);
    this.onProgress({ type: 'crawling', url, depth, pagesVisited: this.visitedUrls.size, message: `[CrawlerAgent] Crawling: ${url} (depth: ${depth})` });

    const context = await this.browser.newContext({ viewport: { width: 1920, height: 1080 } });
    const page = await context.newPage();

    try {
      // Use domcontentloaded as primary — networkidle hangs on sites with continuous polling
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: this.timeout });
      // Give the page extra time to settle (JS rendering, lazy components)
      await page.waitForTimeout(this.waitTime);

      const pageData = await page.evaluate(() => {
        const title = document.title;
        const metaDescription = document.querySelector('meta[name="description"]')?.content || '';
        const h1 = Array.from(document.querySelectorAll('h1')).map(el => el.textContent.trim());
        const h2 = Array.from(document.querySelectorAll('h2')).map(el => el.textContent.trim());

        // Infer page role from content/URL/structure
        const bodyText = document.body.innerText.toLowerCase();
        let pageRole = 'content';
        if (document.querySelector('form[action*="login"], input[type="password"]')) pageRole = 'login';
        else if (document.querySelector('form[action*="register"], form[action*="signup"]')) pageRole = 'registration';
        else if (document.querySelector('[class*="dashboard"], [id*="dashboard"]')) pageRole = 'dashboard';
        else if (document.querySelector('[class*="settings"], [id*="settings"]')) pageRole = 'settings';
        else if (document.querySelector('table, [class*="list"], [class*="grid"]') && document.querySelectorAll('table tbody tr, [class*="list-item"]').length > 2) pageRole = 'listing';
        else if (document.querySelector('[class*="detail"], [class*="profile"], article')) pageRole = 'detail';
        else if (document.querySelector('[class*="search"], input[type="search"]')) pageRole = 'search';
        else if (document.querySelector('nav') && document.querySelectorAll('nav a').length > 3) pageRole = 'navigation';
        else if (bodyText.includes('404') || bodyText.includes('not found')) pageRole = 'error';

        return { title, metaDescription, h1, h2, pageRole };
      });

      // Extract DOM structure
      const domStructure = await this._extractDOMStructure(page);

      // Extract forms with field selectors
      const forms = await this._extractForms(page, url);

      // Extract links
      const links = await this._extractLinks(page);

      // Extract interactive elements
      const interactiveElements = await this._extractInteractiveElements(page, url);

      this.pages.push({
        id: uuidv4(),
        url,
        depth,
        ...pageData,
        domStructure,
        forms,
        links: links.map(l => ({ href: l, text: '' })),
        interactiveElements,
      });

      // Recurse into discovered links
      for (const link of links) {
        if (this.visitedUrls.size >= this.maxPages) break;
        await this._crawlPage(link, depth + 1);
      }
    } catch (error) {
      this.onProgress({ type: 'error', url, message: `[CrawlerAgent] Error: ${url} - ${error.message}` });
      this.pages.push({
        id: uuidv4(),
        url,
        depth,
        title: '',
        pageRole: 'error',
        error: error.message,
        domStructure: null,
        forms: [],
        links: [],
        interactiveElements: [],
      });
    } finally {
      await context.close();
    }
  }

  async _extractDOMStructure(page) {
    return page.evaluate(() => {
      function walk(el, maxDepth = 4, currentDepth = 0) {
        if (currentDepth > maxDepth) return null;
        const children = Array.from(el.children)
          .filter(c => !['SCRIPT', 'STYLE', 'SVG', 'NOSCRIPT'].includes(c.tagName))
          .slice(0, 20)
          .map(c => walk(c, maxDepth, currentDepth + 1))
          .filter(Boolean);

        return {
          tag: el.tagName.toLowerCase(),
          id: el.id || undefined,
          className: el.className && typeof el.className === 'string' ? el.className.split(' ').filter(Boolean).slice(0, 3).join(' ') : undefined,
          role: el.getAttribute('role') || undefined,
          ariaLabel: el.getAttribute('aria-label') || undefined,
          childCount: el.children.length,
          children: children.length > 0 ? children : undefined,
        };
      }
      const body = document.querySelector('body');
      return body ? walk(body) : null;
    });
  }

  async _extractForms(page, pageUrl) {
    return page.evaluate((pageUrl) => {
      return Array.from(document.querySelectorAll('form')).map((form, index) => {
        const inputs = Array.from(form.querySelectorAll('input, select, textarea')).map(input => {
          // Build a reliable CSS selector
          let selector = '';
          if (input.id) selector = `#${input.id}`;
          else if (input.name) selector = `[name="${input.name}"]`;
          else {
            const tag = input.tagName.toLowerCase();
            const type = input.type ? `[type="${input.type}"]` : '';
            const nthOfType = Array.from(form.querySelectorAll(`${tag}${type}`)).indexOf(input);
            selector = `form:nth-of-type(${index + 1}) ${tag}${type}:nth-of-type(${nthOfType + 1})`;
          }

          return {
            tag: input.tagName.toLowerCase(),
            type: input.type || input.tagName.toLowerCase(),
            name: input.name || '',
            id: input.id || '',
            selector,
            placeholder: input.placeholder || '',
            required: input.required,
            label: input.labels?.[0]?.textContent?.trim() || '',
            ariaLabel: input.getAttribute('aria-label') || '',
            options: input.tagName === 'SELECT'
              ? Array.from(input.options).map(o => ({ value: o.value, text: o.text }))
              : undefined,
            validationPattern: input.pattern || '',
            minLength: input.minLength > 0 ? input.minLength : undefined,
            maxLength: input.maxLength > 0 ? input.maxLength : undefined,
            min: input.min || undefined,
            max: input.max || undefined,
            autocomplete: input.autocomplete || undefined,
          };
        });

        const submitBtn = form.querySelector('button[type="submit"], input[type="submit"], button:not([type])');
        let formSelector = '';
        if (form.id) formSelector = `#${form.id}`;
        else if (form.name) formSelector = `form[name="${form.name}"]`;
        else formSelector = `form:nth-of-type(${index + 1})`;

        return {
          action: form.action || '',
          method: (form.method || 'GET').toUpperCase(),
          id: form.id || `form-${index}`,
          name: form.name || '',
          selector: formSelector,
          enctype: form.enctype || 'application/x-www-form-urlencoded',
          pageUrl,
          inputs,
          submitButton: submitBtn ? {
            text: submitBtn.textContent?.trim() || submitBtn.value || 'Submit',
            type: submitBtn.type,
            selector: submitBtn.id ? `#${submitBtn.id}` : `${formSelector} button[type="submit"], ${formSelector} button:not([type])`,
          } : null,
        };
      });
    }, pageUrl);
  }

  async _extractLinks(page) {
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

  async _extractInteractiveElements(page, pageUrl) {
    return page.evaluate((pageUrl) => {
      const elements = [];

      // Buttons
      document.querySelectorAll('button, [role="button"], input[type="button"]').forEach((el, i) => {
        let selector = '';
        if (el.id) selector = `#${el.id}`;
        else if (el.textContent?.trim()) selector = `button:has-text("${el.textContent.trim().substring(0, 30)}")`;
        else selector = `button:nth-of-type(${i + 1})`;

        elements.push({
          tag: el.tagName.toLowerCase(),
          type: 'button',
          text: el.textContent?.trim().substring(0, 100) || '',
          id: el.id || '',
          selector,
          className: el.className || '',
          ariaLabel: el.getAttribute('aria-label') || '',
          disabled: el.disabled || false,
          pageUrl,
        });
      });

      // Navigation links
      document.querySelectorAll('nav a, [role="navigation"] a').forEach((el, i) => {
        elements.push({
          tag: 'a',
          type: 'navigation',
          text: el.textContent?.trim().substring(0, 100) || '',
          href: el.href || '',
          selector: el.id ? `#${el.id}` : `nav a:nth-of-type(${i + 1})`,
          ariaLabel: el.getAttribute('aria-label') || '',
          pageUrl,
        });
      });

      // Dropdowns/Menus
      document.querySelectorAll('[role="menu"], [role="listbox"], .dropdown, .menu, [role="combobox"]').forEach((el, i) => {
        elements.push({
          tag: el.tagName.toLowerCase(),
          type: 'menu',
          id: el.id || '',
          selector: el.id ? `#${el.id}` : `[role="menu"]:nth-of-type(${i + 1})`,
          className: el.className || '',
          childCount: el.children.length,
          pageUrl,
        });
      });

      // Modals/Dialogs
      document.querySelectorAll('[role="dialog"], .modal, [data-modal], dialog').forEach((el, i) => {
        elements.push({
          tag: el.tagName.toLowerCase(),
          type: 'modal',
          id: el.id || '',
          selector: el.id ? `#${el.id}` : `[role="dialog"]:nth-of-type(${i + 1})`,
          visible: el.offsetParent !== null || el.hasAttribute('open'),
          pageUrl,
        });
      });

      // Tabs
      document.querySelectorAll('[role="tab"]').forEach((el, i) => {
        elements.push({
          tag: el.tagName.toLowerCase(),
          type: 'tab',
          text: el.textContent?.trim().substring(0, 100) || '',
          id: el.id || '',
          selector: el.id ? `#${el.id}` : `[role="tab"]:nth-of-type(${i + 1})`,
          ariaSelected: el.getAttribute('aria-selected') || '',
          pageUrl,
        });
      });

      // Tables
      document.querySelectorAll('table').forEach((el, i) => {
        const headers = Array.from(el.querySelectorAll('th')).map(th => th.textContent?.trim());
        const rowCount = el.querySelectorAll('tbody tr').length;
        elements.push({
          tag: 'table',
          type: 'data-table',
          id: el.id || '',
          selector: el.id ? `#${el.id}` : `table:nth-of-type(${i + 1})`,
          headers,
          rowCount,
          hasPagination: !!document.querySelector('[class*="pagination"], [role="navigation"][aria-label*="pagination"]'),
          hasSorting: !!el.querySelector('[class*="sort"], th[aria-sort]'),
          pageUrl,
        });
      });

      return elements;
    }, pageUrl);
  }
}

module.exports = CrawlerAgent;
