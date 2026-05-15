const { chromium } = require('playwright');
const { v4: uuidv4 } = require('uuid');

class NetworkAgent {
  constructor(options = {}) {
    this.timeout = options.timeout || 30000;
    this.waitTime = options.waitTime || 3000;
    this.captureResponseBodies = options.captureResponseBodies !== false;
    this.maxBodySize = options.maxBodySize || 50000;
    this.onProgress = options.onProgress || (() => {});
  }

  async intercept(urls) {
    if (!Array.isArray(urls)) urls = [urls];

    const browser = await chromium.launch({
      headless: true,
      args: ['--no-sandbox', '--disable-setuid-sandbox', '--disable-dev-shm-usage']
    });

    const allCaptures = [];

    for (const url of urls) {
      this.onProgress({ type: 'intercepting', url, message: `[NetworkAgent] Intercepting network calls on: ${url}` });

      try {
        const captures = await this._interceptPage(browser, url);
        allCaptures.push(...captures);
        this.onProgress({ type: 'page_done', url, count: captures.length, message: `[NetworkAgent] Captured ${captures.length} API calls from ${url}` });
      } catch (error) {
        this.onProgress({ type: 'error', url, message: `[NetworkAgent] Error on ${url}: ${error.message}` });
      }
    }

    await browser.close();

    // Deduplicate by method + path
    const deduped = this._deduplicateCaptures(allCaptures);

    const result = {
      id: uuidv4(),
      timestamp: new Date().toISOString(),
      summary: {
        totalCaptures: allCaptures.length,
        uniqueEndpoints: deduped.length,
        byMethod: this._countByMethod(deduped),
        byStatus: this._countByStatus(deduped),
      },
      captures: deduped,
    };

    this.onProgress({ type: 'complete', message: `[NetworkAgent] Complete: ${deduped.length} unique endpoints captured`, summary: result.summary });
    return result;
  }

  async _interceptPage(browser, url) {
    const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
    const page = await context.newPage();
    const captures = [];

    // Intercept all network responses
    page.on('response', async (response) => {
      const request = response.request();
      const resourceType = request.resourceType();
      const reqUrl = request.url();

      // Only capture XHR/Fetch (API calls)
      if (resourceType !== 'xhr' && resourceType !== 'fetch') return;

      // Skip data URLs and browser extension URLs
      if (reqUrl.startsWith('data:') || reqUrl.startsWith('chrome-extension:')) return;

      let parsedUrl;
      try {
        parsedUrl = new URL(reqUrl);
      } catch {
        return;
      }

      const capture = {
        id: uuidv4(),
        discoveredOnPage: url,
        resourceType,
        request: {
          url: reqUrl,
          method: request.method(),
          path: parsedUrl.pathname,
          queryParams: Object.fromEntries(parsedUrl.searchParams.entries()),
          headers: request.headers(),
          postData: null,
        },
        response: {
          status: response.status(),
          statusText: response.statusText(),
          headers: response.headers(),
          contentType: response.headers()['content-type'] || '',
          body: null,
          bodySize: 0,
        },
        timing: {
          timestamp: new Date().toISOString(),
        },
      };

      // Capture request body
      try {
        const postData = request.postData();
        if (postData) {
          capture.request.postData = postData.length > this.maxBodySize
            ? postData.substring(0, this.maxBodySize) + '...[truncated]'
            : postData;

          // Try to parse as JSON
          try {
            capture.request.postDataParsed = JSON.parse(postData);
          } catch {
            // Not JSON
          }
        }
      } catch {
        // No post data
      }

      // Capture response body
      if (this.captureResponseBodies) {
        try {
          const body = await response.text();
          capture.response.bodySize = body.length;
          capture.response.body = body.length > this.maxBodySize
            ? body.substring(0, this.maxBodySize) + '...[truncated]'
            : body;

          // Try to parse as JSON
          if (capture.response.contentType.includes('json')) {
            try {
              capture.response.bodyParsed = JSON.parse(body);
            } catch {
              // Not valid JSON
            }
          }
        } catch {
          // Response body unavailable
        }
      }

      captures.push(capture);
    });

    try {
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: this.timeout });
      await page.waitForTimeout(this.waitTime);

      // Try clicking interactive elements to trigger more API calls
      await this._triggerInteractions(page);
      await page.waitForTimeout(1500);
    } catch (error) {
      this.onProgress({ type: 'warning', message: `[NetworkAgent] Page load issue: ${error.message}` });
    }

    await context.close();
    return captures;
  }

  async _triggerInteractions(page) {
    try {
      // Click visible buttons that might trigger API calls (non-submit, non-nav)
      const buttons = await page.$$('button:not([type="submit"]):visible');
      for (const btn of buttons.slice(0, 3)) {
        try {
          await btn.click({ timeout: 2000 });
          await page.waitForTimeout(800);
        } catch {
          // Button not clickable
        }
      }

      // Click tabs to load content
      const tabs = await page.$$('[role="tab"]:visible');
      for (const tab of tabs.slice(0, 3)) {
        try {
          await tab.click({ timeout: 2000 });
          await page.waitForTimeout(800);
        } catch {
          // Tab not clickable
        }
      }
    } catch {
      // Interaction errors are non-fatal
    }
  }

  _deduplicateCaptures(captures) {
    const seen = new Map();
    for (const cap of captures) {
      const key = `${cap.request.method} ${cap.request.path}`;
      if (!seen.has(key)) {
        seen.set(key, cap);
      } else {
        // Keep the one with more data
        const existing = seen.get(key);
        if ((cap.response.body?.length || 0) > (existing.response.body?.length || 0)) {
          seen.set(key, cap);
        }
      }
    }
    return Array.from(seen.values());
  }

  _countByMethod(captures) {
    const counts = {};
    captures.forEach(c => {
      const m = c.request.method;
      counts[m] = (counts[m] || 0) + 1;
    });
    return counts;
  }

  _countByStatus(captures) {
    const counts = {};
    captures.forEach(c => {
      const bucket = `${Math.floor(c.response.status / 100)}xx`;
      counts[bucket] = (counts[bucket] || 0) + 1;
    });
    return counts;
  }
}

module.exports = NetworkAgent;
