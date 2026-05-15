const { v4: uuidv4 } = require('uuid');

class SchemaAgent {
  constructor() {
    this.schemas = new Map();
  }

  analyze(networkResult, uploadedArtifacts = {}) {
    const endpoints = [];

    // Process captured network data
    if (networkResult?.captures) {
      for (const capture of networkResult.captures) {
        const endpoint = this._processCapture(capture);
        if (endpoint) endpoints.push(endpoint);
      }
    }

    // Process uploaded HAR file
    if (uploadedArtifacts.har) {
      const harEndpoints = this._processHAR(uploadedArtifacts.har);
      endpoints.push(...harEndpoints);
    }

    // Process uploaded OpenAPI spec
    let openApiSpec = null;
    if (uploadedArtifacts.openapi) {
      openApiSpec = this._processOpenAPI(uploadedArtifacts.openapi);
    }

    // Deduplicate by method + path
    const deduped = this._deduplicateEndpoints(endpoints);

    return {
      id: uuidv4(),
      timestamp: new Date().toISOString(),
      summary: {
        totalEndpoints: deduped.length,
        withRequestSchema: deduped.filter(e => e.requestSchema).length,
        withResponseSchema: deduped.filter(e => e.responseSchema).length,
        fromHAR: uploadedArtifacts.har ? true : false,
        fromOpenAPI: openApiSpec ? true : false,
      },
      endpoints: deduped,
      openApiSpec,
    };
  }

  _processCapture(capture) {
    const endpoint = {
      id: uuidv4(),
      method: capture.request.method,
      path: capture.request.path,
      fullUrl: capture.request.url,
      queryParams: capture.request.queryParams,
      status: capture.response.status,
      contentType: capture.response.contentType,
      requestSchema: null,
      responseSchema: null,
      requestExample: null,
      responseExample: null,
      source: 'network-intercept',
    };

    // Infer request schema from POST/PUT/PATCH body
    if (capture.request.postDataParsed) {
      endpoint.requestSchema = this._inferSchema(capture.request.postDataParsed);
      endpoint.requestExample = capture.request.postDataParsed;
    }

    // Infer response schema from JSON response
    if (capture.response.bodyParsed) {
      endpoint.responseSchema = this._inferSchema(capture.response.bodyParsed);
      endpoint.responseExample = this._truncateExample(capture.response.bodyParsed);
    }

    return endpoint;
  }

  _inferSchema(data, depth = 0) {
    if (depth > 6) return { type: 'any' };

    if (data === null || data === undefined) {
      return { type: 'null' };
    }

    if (Array.isArray(data)) {
      const itemSchemas = data.slice(0, 5).map(item => this._inferSchema(item, depth + 1));
      const mergedItemSchema = itemSchemas.length > 0 ? this._mergeSchemas(itemSchemas) : { type: 'any' };
      return {
        type: 'array',
        items: mergedItemSchema,
        minItems: 0,
        exampleLength: data.length,
      };
    }

    if (typeof data === 'object') {
      const properties = {};
      const required = [];

      for (const [key, value] of Object.entries(data)) {
        properties[key] = this._inferSchema(value, depth + 1);

        // Infer format hints from key names
        const lowerKey = key.toLowerCase();
        if (lowerKey.includes('email')) properties[key].format = 'email';
        else if (lowerKey.includes('date') || lowerKey.includes('created') || lowerKey.includes('updated')) properties[key].format = 'date-time';
        else if (lowerKey.includes('url') || lowerKey.includes('link') || lowerKey.includes('href')) properties[key].format = 'uri';
        else if (lowerKey.includes('phone') || lowerKey.includes('tel')) properties[key].format = 'phone';
        else if (lowerKey === 'id' || lowerKey.endsWith('_id') || lowerKey.endsWith('Id')) properties[key].format = 'identifier';
        else if (lowerKey.includes('uuid')) properties[key].format = 'uuid';
        else if (lowerKey.includes('password') || lowerKey.includes('secret') || lowerKey.includes('token')) properties[key].sensitive = true;

        if (value !== null && value !== undefined) {
          required.push(key);
        }
      }

      return {
        type: 'object',
        properties,
        required: required.length > 0 ? required : undefined,
      };
    }

    if (typeof data === 'string') {
      const schema = { type: 'string' };
      // Detect format
      if (/^\d{4}-\d{2}-\d{2}/.test(data)) schema.format = 'date-time';
      else if (/^[^@]+@[^@]+\.[^@]+$/.test(data)) schema.format = 'email';
      else if (/^https?:\/\//.test(data)) schema.format = 'uri';
      else if (/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(data)) schema.format = 'uuid';
      schema.exampleValue = data.length > 100 ? data.substring(0, 100) + '...' : data;
      return schema;
    }

    if (typeof data === 'number') {
      return {
        type: Number.isInteger(data) ? 'integer' : 'number',
        exampleValue: data,
      };
    }

    if (typeof data === 'boolean') {
      return { type: 'boolean', exampleValue: data };
    }

    return { type: typeof data };
  }

  _mergeSchemas(schemas) {
    if (schemas.length === 0) return { type: 'any' };
    if (schemas.length === 1) return schemas[0];

    // If all same type, merge
    const types = [...new Set(schemas.map(s => s.type))];
    if (types.length === 1) {
      if (types[0] === 'object') {
        const merged = { type: 'object', properties: {} };
        const allKeys = new Set();
        schemas.forEach(s => {
          if (s.properties) Object.keys(s.properties).forEach(k => allKeys.add(k));
        });
        for (const key of allKeys) {
          const keySchemas = schemas.filter(s => s.properties?.[key]).map(s => s.properties[key]);
          merged.properties[key] = keySchemas.length > 0 ? this._mergeSchemas(keySchemas) : { type: 'any' };
        }
        return merged;
      }
      return schemas[0];
    }

    return { type: 'any', oneOf: types };
  }

  _processHAR(harData) {
    const endpoints = [];

    try {
      const har = typeof harData === 'string' ? JSON.parse(harData) : harData;
      const entries = har.log?.entries || [];

      for (const entry of entries) {
        const request = entry.request;
        const response = entry.response;

        if (!request || !response) continue;

        // Only process API calls (JSON responses or XHR)
        const contentType = response.content?.mimeType || '';
        if (!contentType.includes('json') && !contentType.includes('xml')) continue;

        let parsedUrl;
        try { parsedUrl = new URL(request.url); } catch { continue; }

        const endpoint = {
          id: uuidv4(),
          method: request.method,
          path: parsedUrl.pathname,
          fullUrl: request.url,
          queryParams: Object.fromEntries(parsedUrl.searchParams.entries()),
          status: response.status,
          contentType,
          requestSchema: null,
          responseSchema: null,
          requestExample: null,
          responseExample: null,
          source: 'har-upload',
        };

        // Request body
        if (request.postData?.text) {
          try {
            const parsed = JSON.parse(request.postData.text);
            endpoint.requestSchema = this._inferSchema(parsed);
            endpoint.requestExample = parsed;
          } catch {
            // Non-JSON body
          }
        }

        // Response body
        if (response.content?.text) {
          try {
            const parsed = JSON.parse(response.content.text);
            endpoint.responseSchema = this._inferSchema(parsed);
            endpoint.responseExample = this._truncateExample(parsed);
          } catch {
            // Non-JSON response
          }
        }

        endpoints.push(endpoint);
      }
    } catch (error) {
      // Invalid HAR
    }

    return endpoints;
  }

  _processOpenAPI(specData) {
    try {
      const spec = typeof specData === 'string' ? JSON.parse(specData) : specData;

      // Extract and normalize OpenAPI spec info
      return {
        version: spec.openapi || spec.swagger || 'unknown',
        info: spec.info || {},
        servers: spec.servers || [],
        paths: spec.paths || {},
        pathCount: Object.keys(spec.paths || {}).length,
        schemas: spec.components?.schemas || spec.definitions || {},
      };
    } catch {
      return null;
    }
  }

  _deduplicateEndpoints(endpoints) {
    const seen = new Map();
    for (const ep of endpoints) {
      const key = `${ep.method} ${ep.path}`;
      if (!seen.has(key)) {
        seen.set(key, ep);
      } else {
        // Merge: prefer one with more schema data
        const existing = seen.get(key);
        if (!existing.requestSchema && ep.requestSchema) existing.requestSchema = ep.requestSchema;
        if (!existing.responseSchema && ep.responseSchema) existing.responseSchema = ep.responseSchema;
        if (!existing.requestExample && ep.requestExample) existing.requestExample = ep.requestExample;
        if (!existing.responseExample && ep.responseExample) existing.responseExample = ep.responseExample;
      }
    }
    return Array.from(seen.values());
  }

  _truncateExample(data, maxSize = 2000) {
    const str = JSON.stringify(data);
    if (str.length <= maxSize) return data;

    // For arrays, truncate items
    if (Array.isArray(data)) {
      return data.slice(0, 2);
    }
    // For objects, keep as-is (already depth-limited)
    return data;
  }
}

module.exports = SchemaAgent;
