import { useState, useRef, useCallback } from 'react';
import { useAppContext } from '../context/AppContext';
import { api } from '../services/api';
import {
  Database, Loader, Upload, ChevronDown, ChevronRight,
  FileJson, AlertCircle, CheckCircle, X, ExpandIcon, ShrinkIcon,
  Download, Wifi, Globe, FileText, Trash2
} from 'lucide-react';

function SchemaPage() {
  const { state, dispatch } = useAppContext();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState(null);
  const [expandedEndpoints, setExpandedEndpoints] = useState(new Set());
  const [filterMethod, setFilterMethod] = useState('all');

  // Network capture state
  const [captureUrl, setCaptureUrl] = useState('');
  const [isCapturing, setIsCapturing] = useState(false);
  const [captureResult, setCaptureResult] = useState(null);
  const [captureError, setCaptureError] = useState(null);
  const [expandedCaptures, setExpandedCaptures] = useState(new Set());
  const [captureFilter, setCaptureFilter] = useState('all');

  // File upload state
  const [harFile, setHarFile] = useState(null);
  const [harDragOver, setHarDragOver] = useState(false);
  const [openapiFile, setOpenapiFile] = useState(null);
  const [openapiDragOver, setOpenapiDragOver] = useState(false);
  const harInputRef = useRef(null);
  const openapiInputRef = useRef(null);

  const schemaResult = state.schemaResult;
  const networkResult = captureResult || state.crawlResult?.networkResult;

  // Network Capture
  const handleCapture = async () => {
    if (!captureUrl) return;
    setIsCapturing(true);
    setCaptureError(null);
    try {
      const result = await api.captureNetwork(captureUrl);
      setCaptureResult(result);
    } catch (err) {
      setCaptureError(err.message);
    } finally {
      setIsCapturing(false);
    }
  };

  // Schema Analysis
  const handleAnalyze = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const result = await api.analyzeSchema(networkResult, harFile, openapiFile);
      dispatch({ type: 'SET_SCHEMA_RESULT', payload: result });
    } catch (err) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  // Endpoint toggle
  const toggleEndpoint = (id) => {
    setExpandedEndpoints(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const expandAll = () => {
    if (schemaResult?.endpoints) {
      setExpandedEndpoints(new Set(schemaResult.endpoints.map(ep => ep.id)));
    }
  };

  const collapseAll = () => setExpandedEndpoints(new Set());

  const methodColors = {
    GET: '#61affe', POST: '#49cc90', PUT: '#fca130',
    PATCH: '#50e3c2', DELETE: '#f93e3e', OPTIONS: '#999', HEAD: '#9012fe'
  };

  const toggleCapture = (id) => {
    setExpandedCaptures(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  // File helpers
  const clearHar = () => { setHarFile(null); if (harInputRef.current) harInputRef.current.value = ''; };
  const clearOpenapi = () => { setOpenapiFile(null); if (openapiInputRef.current) openapiInputRef.current.value = ''; };
  const clearCapture = () => { setCaptureResult(null); setCaptureUrl(''); setCaptureError(null); };

  // Drag and drop handlers
  const handleDrop = useCallback((e, setter, setDrag) => {
    e.preventDefault();
    setDrag(false);
    const file = e.dataTransfer.files[0];
    if (file) setter(file);
  }, []);

  const handleDragOver = useCallback((e, setDrag) => {
    e.preventDefault();
    setDrag(true);
  }, []);

  const handleDragLeave = useCallback((e, setDrag) => {
    e.preventDefault();
    setDrag(false);
  }, []);

  const filteredEndpoints = (schemaResult?.endpoints || []).filter(ep => {
    if (filterMethod !== 'all' && ep.method !== filterMethod) return false;
    return true;
  });

  const uniqueMethods = schemaResult
    ? [...new Set(schemaResult.endpoints.map(ep => ep.method))]
    : [];

  const handleExportSchemas = () => {
    if (!schemaResult) return;
    const blob = new Blob([JSON.stringify(schemaResult, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `api-schemas-${Date.now()}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const hasAnySource = !!networkResult || !!harFile || !!openapiFile;

  return (
    <div>
      <div className="page-header">
        <h1><Database size={24} style={{ verticalAlign: 'middle', marginRight: 10 }} /> API Schema</h1>
        <p>Infer JSON schemas from captured API payloads. Upload HAR files or OpenAPI specs to supplement.</p>
      </div>

      {/* === DATA SOURCES === */}
      <div className="card" style={{ marginBottom: 20 }}>
        <h3 style={{ marginBottom: 16 }}>
          <Wifi size={18} style={{ verticalAlign: 'middle', marginRight: 8 }} />
          Data Sources
        </h3>

        {/* Source 1: Network Captures */}
        <div style={{
          border: '1px solid var(--border)', borderRadius: 'var(--radius-lg)',
          padding: 20, marginBottom: 16,
          background: captureResult ? 'rgba(5,150,105,0.05)' : 'var(--bg-dark)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
            <h4 style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 14 }}>
              <Globe size={18} style={{ color: 'var(--primary-light)' }} />
              Network Captures
            </h4>
            {captureResult && (
              <button className="btn-secondary btn-sm" onClick={clearCapture} style={{ padding: '4px 8px' }}>
                <Trash2 size={12} /> Clear
              </button>
            )}
          </div>

          {captureResult ? (
            <div>
              {/* Summary bar */}
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
                <CheckCircle size={16} style={{ color: 'var(--success)', flexShrink: 0 }} />
                <span style={{ color: 'var(--success)', fontWeight: 500 }}>
                  {captureResult.summary?.uniqueEndpoints || 0} unique API endpoints captured
                </span>
                <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  ({captureResult.summary?.totalCaptures || 0} total calls &mdash;{' '}
                  {Object.entries(captureResult.summary?.byMethod || {}).map(([m, c]) => `${c} ${m}`).join(', ')})
                </span>
                <span style={{ fontSize: 12, color: 'var(--text-muted)', marginLeft: 'auto' }}>
                  from <code style={{ fontSize: 11 }}>{captureUrl}</code>
                </span>
              </div>

              {/* Method filter */}
              {captureResult.captures?.length > 0 && (
                <div style={{ display: 'flex', gap: 6, marginBottom: 10, flexWrap: 'wrap' }}>
                  {['all', ...Object.keys(captureResult.summary?.byMethod || {})].map(m => (
                    <button
                      key={m}
                      onClick={() => setCaptureFilter(m)}
                      style={{
                        fontSize: 11, padding: '3px 10px', borderRadius: 4, border: '1px solid var(--border)',
                        background: captureFilter === m ? (methodColors[m] || 'var(--primary)') : 'var(--bg-dark)',
                        color: captureFilter === m ? '#fff' : 'var(--text-secondary)',
                        cursor: 'pointer', fontWeight: captureFilter === m ? 600 : 400,
                        textTransform: 'uppercase',
                      }}
                    >
                      {m === 'all' ? 'All' : m}
                    </button>
                  ))}
                </div>
              )}

              {/* Captured calls list */}
              <div style={{ maxHeight: 420, overflowY: 'auto', borderRadius: 8, border: '1px solid var(--border)' }}>
                {(captureResult.captures || [])
                  .filter(c => captureFilter === 'all' || c.request.method === captureFilter)
                  .map((cap, idx) => (
                    <div key={cap.id || idx} style={{ borderBottom: '1px solid var(--border)' }}>
                      {/* Row header */}
                      <div
                        onClick={() => toggleCapture(cap.id || idx)}
                        style={{
                          display: 'flex', alignItems: 'center', gap: 10,
                          padding: '10px 14px', cursor: 'pointer',
                          background: expandedCaptures.has(cap.id || idx) ? 'rgba(37,99,235,0.06)' : 'var(--bg-secondary)',
                          transition: 'background 0.15s',
                        }}
                      >
                        {expandedCaptures.has(cap.id || idx)
                          ? <ChevronDown size={14} style={{ flexShrink: 0, color: 'var(--text-muted)' }} />
                          : <ChevronRight size={14} style={{ flexShrink: 0, color: 'var(--text-muted)' }} />}
                        <span style={{
                          background: methodColors[cap.request.method] || '#999',
                          color: '#fff', fontWeight: 700, fontSize: 11,
                          minWidth: 52, textAlign: 'center', padding: '2px 8px',
                          borderRadius: 4, flexShrink: 0,
                        }}>
                          {cap.request.method}
                        </span>
                        <code style={{ fontSize: 12, flex: 1, color: 'var(--text-primary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                          {cap.request.url}
                        </code>
                        <span style={{
                          fontSize: 11, padding: '2px 8px', borderRadius: 10, flexShrink: 0,
                          background: cap.response.status < 300 ? 'rgba(5,150,105,0.15)'
                            : cap.response.status < 400 ? 'rgba(245,158,11,0.15)'
                            : 'rgba(239,68,68,0.15)',
                          color: cap.response.status < 300 ? 'var(--success)'
                            : cap.response.status < 400 ? 'var(--warning)'
                            : 'var(--danger)',
                          fontWeight: 600,
                        }}>
                          {cap.response.status} {cap.response.statusText}
                        </span>
                        <span style={{ fontSize: 11, color: 'var(--text-muted)', flexShrink: 0, minWidth: 60, textAlign: 'right' }}>
                          {cap.response.bodySize > 0 ? `${(cap.response.bodySize / 1024).toFixed(1)} KB` : '—'}
                        </span>
                      </div>

                      {/* Expanded detail */}
                      {expandedCaptures.has(cap.id || idx) && (
                        <div style={{ padding: '14px 18px', background: 'var(--bg-dark)', borderTop: '1px solid var(--border)' }}>
                          {/* Full URL + content type */}
                          <div style={{ display: 'flex', gap: 20, marginBottom: 12, fontSize: 12, flexWrap: 'wrap' }}>
                            <div>
                              <span style={{ color: 'var(--text-muted)' }}>Content-Type: </span>
                              <code style={{ color: 'var(--text-secondary)' }}>{cap.response.contentType || '—'}</code>
                            </div>
                            {Object.keys(cap.request.queryParams || {}).length > 0 && (
                              <div>
                                <span style={{ color: 'var(--text-muted)' }}>Query: </span>
                                <code style={{ color: 'var(--text-secondary)' }}>
                                  {Object.entries(cap.request.queryParams).map(([k, v]) => `${k}=${v}`).join('&')}
                                </code>
                              </div>
                            )}
                          </div>

                          <div className="grid-2" style={{ gap: 14 }}>
                            {/* Request */}
                            <div>
                              <h5 style={{ fontSize: 12, color: 'var(--primary-light)', marginBottom: 6 }}>Request Body</h5>
                              <pre style={{
                                background: 'var(--bg-primary)', padding: 10, borderRadius: 6,
                                fontSize: 11, overflow: 'auto', maxHeight: 200,
                                border: '1px solid var(--border)', color: 'var(--text-secondary)',
                                lineHeight: 1.5, margin: 0,
                              }}>
                                {cap.request.postDataParsed
                                  ? JSON.stringify(cap.request.postDataParsed, null, 2)
                                  : cap.request.postData || 'No request body'}
                              </pre>
                            </div>

                            {/* Response */}
                            <div>
                              <h5 style={{ fontSize: 12, color: 'var(--success)', marginBottom: 6 }}>Response Body</h5>
                              <pre style={{
                                background: 'var(--bg-primary)', padding: 10, borderRadius: 6,
                                fontSize: 11, overflow: 'auto', maxHeight: 200,
                                border: '1px solid var(--border)', color: 'var(--text-secondary)',
                                lineHeight: 1.5, margin: 0,
                              }}>
                                {cap.response.bodyParsed
                                  ? JSON.stringify(cap.response.bodyParsed, null, 2)
                                  : cap.response.body || 'No response body'}
                              </pre>
                            </div>
                          </div>

                          {/* Request headers (collapsed) */}
                          <details style={{ marginTop: 10 }}>
                            <summary style={{ fontSize: 12, color: 'var(--text-muted)', cursor: 'pointer' }}>
                              Request Headers ({Object.keys(cap.request.headers || {}).length})
                            </summary>
                            <pre style={{
                              marginTop: 6, background: 'var(--bg-primary)', padding: 10,
                              borderRadius: 6, fontSize: 11, overflow: 'auto', maxHeight: 150,
                              border: '1px solid var(--border)', color: 'var(--text-secondary)',
                            }}>
                              {Object.entries(cap.request.headers || {}).map(([k, v]) => `${k}: ${v}`).join('\n')}
                            </pre>
                          </details>
                        </div>
                      )}
                    </div>
                  ))}

                {captureResult.captures?.length === 0 && (
                  <div style={{ padding: 24, textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
                    No XHR/Fetch calls were intercepted. The page may not make API calls on load.
                  </div>
                )}
              </div>
            </div>
          ) : (
            <>
              <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 12 }}>
                Enter a URL to capture all XHR/Fetch API calls made by the page
              </p>
              <div style={{ display: 'flex', gap: 10 }}>
                <input
                  type="url"
                  value={captureUrl}
                  onChange={e => setCaptureUrl(e.target.value)}
                  placeholder="https://example.com/app"
                  style={{ flex: 1 }}
                  onKeyDown={e => { if (e.key === 'Enter' && captureUrl) handleCapture(); }}
                />
                <button
                  className="btn-primary"
                  onClick={handleCapture}
                  disabled={!captureUrl || isCapturing}
                  style={{ whiteSpace: 'nowrap' }}
                >
                  {isCapturing ? (
                    <><Loader size={14} className="animate-spin" /> Capturing...</>
                  ) : (
                    <><Wifi size={14} /> Capture APIs</>
                  )}
                </button>
              </div>
              {captureError && (
                <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 6, color: 'var(--danger)', fontSize: 13 }}>
                  <AlertCircle size={14} /> {captureError}
                </div>
              )}
              {isCapturing && (
                <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 8, color: 'var(--text-muted)', fontSize: 13 }}>
                  <Loader size={14} className="animate-spin" />
                  Launching headless browser, navigating to page, intercepting API calls... This may take 15-30 seconds.
                </div>
              )}
            </>
          )}
        </div>

        {/* Source 2 & 3: File Uploads Side by Side */}
        <div className="grid-2" style={{ gap: 16 }}>
          {/* HAR File Upload */}
          <div
            style={{
              border: `2px dashed ${harDragOver ? 'var(--primary)' : harFile ? 'var(--success)' : 'var(--border)'}`,
              borderRadius: 'var(--radius-lg)', padding: 20,
              background: harDragOver ? 'rgba(37,99,235,0.08)' : harFile ? 'rgba(5,150,105,0.05)' : 'var(--bg-dark)',
              textAlign: 'center', cursor: 'pointer', transition: 'all 0.2s',
              minHeight: 140, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center'
            }}
            onClick={() => { if (!harFile) harInputRef.current?.click(); }}
            onDrop={e => handleDrop(e, setHarFile, setHarDragOver)}
            onDragOver={e => handleDragOver(e, setHarDragOver)}
            onDragLeave={e => handleDragLeave(e, setHarDragOver)}
          >
            <input ref={harInputRef} type="file" accept=".har,.json"
              style={{ display: 'none' }}
              onChange={e => { if (e.target.files[0]) setHarFile(e.target.files[0]); }} />

            {harFile ? (
              <>
                <CheckCircle size={28} style={{ color: 'var(--success)', marginBottom: 8 }} />
                <span style={{ fontWeight: 500, fontSize: 14, marginBottom: 4 }}>{harFile.name}</span>
                <span style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 8 }}>
                  {(harFile.size / 1024).toFixed(1)} KB
                </span>
                <button className="btn-secondary btn-sm" onClick={(e) => { e.stopPropagation(); clearHar(); }}
                  style={{ fontSize: 12 }}>
                  <X size={12} /> Remove
                </button>
              </>
            ) : (
              <>
                <Upload size={28} style={{ color: 'var(--text-muted)', marginBottom: 8 }} />
                <span style={{ fontWeight: 500, fontSize: 14, marginBottom: 4 }}>HAR File</span>
                <span style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 8 }}>
                  Drag & drop or click to upload
                </span>
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  Accepts .har or .json files
                </span>
              </>
            )}
          </div>

          {/* OpenAPI Spec Upload */}
          <div
            style={{
              border: `2px dashed ${openapiDragOver ? 'var(--primary)' : openapiFile ? 'var(--success)' : 'var(--border)'}`,
              borderRadius: 'var(--radius-lg)', padding: 20,
              background: openapiDragOver ? 'rgba(37,99,235,0.08)' : openapiFile ? 'rgba(5,150,105,0.05)' : 'var(--bg-dark)',
              textAlign: 'center', cursor: 'pointer', transition: 'all 0.2s',
              minHeight: 140, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center'
            }}
            onClick={() => { if (!openapiFile) openapiInputRef.current?.click(); }}
            onDrop={e => handleDrop(e, setOpenapiFile, setOpenapiDragOver)}
            onDragOver={e => handleDragOver(e, setOpenapiDragOver)}
            onDragLeave={e => handleDragLeave(e, setOpenapiDragOver)}
          >
            <input ref={openapiInputRef} type="file" accept=".json,.yaml,.yml"
              style={{ display: 'none' }}
              onChange={e => { if (e.target.files[0]) setOpenapiFile(e.target.files[0]); }} />

            {openapiFile ? (
              <>
                <CheckCircle size={28} style={{ color: 'var(--success)', marginBottom: 8 }} />
                <span style={{ fontWeight: 500, fontSize: 14, marginBottom: 4 }}>{openapiFile.name}</span>
                <span style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 8 }}>
                  {(openapiFile.size / 1024).toFixed(1)} KB
                </span>
                <button className="btn-secondary btn-sm" onClick={(e) => { e.stopPropagation(); clearOpenapi(); }}
                  style={{ fontSize: 12 }}>
                  <X size={12} /> Remove
                </button>
              </>
            ) : (
              <>
                <FileText size={28} style={{ color: 'var(--text-muted)', marginBottom: 8 }} />
                <span style={{ fontWeight: 500, fontSize: 14, marginBottom: 4 }}>OpenAPI Spec</span>
                <span style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 8 }}>
                  Drag & drop or click to upload
                </span>
                <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                  Accepts .json, .yaml, .yml files
                </span>
              </>
            )}
          </div>
        </div>

        {/* Analyze Button */}
        <div style={{ marginTop: 20, display: 'flex', gap: 12, alignItems: 'center' }}>
          <button
            className="btn-primary btn-lg"
            onClick={handleAnalyze}
            disabled={isLoading || !hasAnySource}
            style={{ fontSize: 15 }}
          >
            {isLoading ? (
              <><Loader size={18} className="animate-spin" /> Analyzing Schemas...</>
            ) : (
              <><Database size={18} /> Analyze Schemas</>
            )}
          </button>
          {!hasAnySource && (
            <span style={{ fontSize: 13, color: 'var(--text-muted)' }}>
              Capture APIs from a URL, upload a HAR file, or upload an OpenAPI spec to begin
            </span>
          )}
          {hasAnySource && !isLoading && (
            <span style={{ fontSize: 13, color: 'var(--success)' }}>
              {[networkResult && 'Network Captures', harFile && 'HAR File', openapiFile && 'OpenAPI Spec'].filter(Boolean).join(' + ')} ready
            </span>
          )}
        </div>
      </div>

      {/* Error Display */}
      {error && (
        <div className="card" style={{ background: 'rgba(239,68,68,0.1)', borderColor: 'var(--danger)', marginBottom: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#ef4444' }}>
            <AlertCircle size={16} /> {error}
          </div>
        </div>
      )}

      {/* === RESULTS === */}
      {schemaResult && (
        <>
          {/* Summary Stats */}
          <div className="grid-4" style={{ marginBottom: 20 }}>
            <div className="stat-card">
              <div className="stat-label">Endpoints</div>
              <div className="stat-value" style={{ color: 'var(--primary-light)' }}>{schemaResult.summary?.totalEndpoints || 0}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">With Request Schema</div>
              <div className="stat-value" style={{ color: 'var(--secondary)' }}>{schemaResult.summary?.withRequestSchema || 0}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">With Response Schema</div>
              <div className="stat-value" style={{ color: 'var(--success)' }}>{schemaResult.summary?.withResponseSchema || 0}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Sources</div>
              <div className="stat-value" style={{ color: 'var(--warning)' }}>
                {(schemaResult.summary?.fromHAR ? 1 : 0) + (schemaResult.summary?.fromOpenAPI ? 1 : 0) + (networkResult ? 1 : 0)}
              </div>
              <div className="stat-sub">
                {[networkResult && 'Network', schemaResult.summary?.fromHAR && 'HAR', schemaResult.summary?.fromOpenAPI && 'OpenAPI'].filter(Boolean).join(' + ') || 'None'}
              </div>
            </div>
          </div>

          {/* OpenAPI Info */}
          {schemaResult.openApiSpec && (
            <div className="card" style={{ marginBottom: 20 }}>
              <h3 style={{ marginBottom: 12, fontSize: 15 }}>OpenAPI Specification</h3>
              <div style={{ display: 'flex', gap: 20, flexWrap: 'wrap', fontSize: 13 }}>
                <div><strong>Version:</strong> {schemaResult.openApiSpec.version}</div>
                {schemaResult.openApiSpec.info?.title && <div><strong>Title:</strong> {schemaResult.openApiSpec.info.title}</div>}
                {schemaResult.openApiSpec.info?.version && <div><strong>API Version:</strong> {schemaResult.openApiSpec.info.version}</div>}
                <div><strong>Paths:</strong> {schemaResult.openApiSpec.pathCount}</div>
                <div><strong>Schemas:</strong> {Object.keys(schemaResult.openApiSpec.schemas || {}).length}</div>
              </div>
            </div>
          )}

          {/* Endpoints List */}
          <div className="card">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
              <h3><FileJson size={18} style={{ verticalAlign: 'middle', marginRight: 8 }} /> Discovered API Endpoints</h3>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <select value={filterMethod} onChange={e => setFilterMethod(e.target.value)}
                  style={{ width: 120, padding: '6px 10px', fontSize: 12 }}>
                  <option value="all">All Methods</option>
                  {uniqueMethods.map(m => <option key={m} value={m}>{m}</option>)}
                </select>
                <button className="btn-secondary btn-sm" onClick={expandAll}>
                  <ExpandIcon size={12} /> Expand
                </button>
                <button className="btn-secondary btn-sm" onClick={collapseAll}>
                  <ShrinkIcon size={12} /> Collapse
                </button>
                <button className="btn-secondary btn-sm" onClick={handleExportSchemas}>
                  <Download size={12} /> Export JSON
                </button>
              </div>
            </div>

            <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 12 }}>
              Showing {filteredEndpoints.length} of {schemaResult.endpoints?.length || 0} endpoints
            </div>

            <div>
              {filteredEndpoints.map(ep => (
                <div key={ep.id} className="accordion" style={{ marginBottom: 8 }}>
                  <div className="accordion-header" onClick={() => toggleEndpoint(ep.id)}
                    style={{ display: 'flex', alignItems: 'center', gap: 10, cursor: 'pointer', padding: 12 }}>
                    {expandedEndpoints.has(ep.id) ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                    <span style={{
                      background: methodColors[ep.method] || '#999', color: '#fff', fontWeight: 600,
                      minWidth: 60, textAlign: 'center', padding: '2px 10px', borderRadius: 4, fontSize: 12
                    }}>
                      {ep.method}
                    </span>
                    <code style={{ fontSize: 13, flex: 1, color: 'var(--text-primary)' }}>{ep.path}</code>
                    {ep.status && (
                      <span style={{
                        background: ep.status < 300 ? 'var(--success)' : ep.status < 400 ? 'var(--warning)' : 'var(--danger)',
                        color: '#fff', padding: '2px 10px', borderRadius: 20, fontSize: 12
                      }}>
                        {ep.status}
                      </span>
                    )}
                    <span style={{
                      fontSize: 11, padding: '2px 8px', borderRadius: 4,
                      border: '1px solid var(--border)', color: 'var(--text-muted)'
                    }}>{ep.source}</span>
                  </div>

                  {expandedEndpoints.has(ep.id) && (
                    <div className="accordion-body">
                      {ep.fullUrl && (
                        <div style={{ marginBottom: 12, fontSize: 12 }}>
                          <strong style={{ color: 'var(--text-muted)' }}>Full URL:</strong>{' '}
                          <code style={{ color: 'var(--text-secondary)' }}>{ep.fullUrl}</code>
                        </div>
                      )}

                      {ep.queryParams && Object.keys(ep.queryParams).length > 0 && (
                        <div style={{ marginBottom: 12 }}>
                          <h4 style={{ fontSize: 13, marginBottom: 6, color: 'var(--warning)' }}>Query Parameters</h4>
                          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                            {Object.entries(ep.queryParams).map(([k, v]) => (
                              <span key={k} style={{
                                fontSize: 11, padding: '2px 8px', borderRadius: 4,
                                border: '1px solid var(--border)', color: 'var(--text-secondary)', fontFamily: 'monospace'
                              }}>{k}={v}</span>
                            ))}
                          </div>
                        </div>
                      )}

                      <div className="grid-2" style={{ gap: 16 }}>
                        <div>
                          <h4 style={{ fontSize: 13, marginBottom: 8, color: 'var(--primary-light)' }}>Request Schema</h4>
                          {ep.requestSchema ? (
                            <pre style={{
                              background: 'var(--bg-primary)', padding: 12, borderRadius: 8,
                              fontSize: 11, overflow: 'auto', maxHeight: 300, border: '1px solid var(--border)',
                              color: 'var(--text-secondary)', lineHeight: 1.5
                            }}>
                              {JSON.stringify(ep.requestSchema, null, 2)}
                            </pre>
                          ) : (
                            <p style={{ fontSize: 12, color: 'var(--text-muted)', padding: 12, background: 'var(--bg-primary)', borderRadius: 8, border: '1px solid var(--border)' }}>
                              No request body captured
                            </p>
                          )}
                        </div>
                        <div>
                          <h4 style={{ fontSize: 13, marginBottom: 8, color: 'var(--success)' }}>Response Schema</h4>
                          {ep.responseSchema ? (
                            <pre style={{
                              background: 'var(--bg-primary)', padding: 12, borderRadius: 8,
                              fontSize: 11, overflow: 'auto', maxHeight: 300, border: '1px solid var(--border)',
                              color: 'var(--text-secondary)', lineHeight: 1.5
                            }}>
                              {JSON.stringify(ep.responseSchema, null, 2)}
                            </pre>
                          ) : (
                            <p style={{ fontSize: 12, color: 'var(--text-muted)', padding: 12, background: 'var(--bg-primary)', borderRadius: 8, border: '1px solid var(--border)' }}>
                              No JSON response captured
                            </p>
                          )}
                        </div>
                      </div>

                      {(ep.requestExample || ep.responseExample) && (
                        <details style={{ marginTop: 12 }}>
                          <summary style={{ fontSize: 12, color: 'var(--text-muted)', cursor: 'pointer' }}>
                            View Example Data
                          </summary>
                          <div className="grid-2" style={{ gap: 16, marginTop: 8 }}>
                            {ep.requestExample && (
                              <div>
                                <h4 style={{ fontSize: 12, marginBottom: 6, color: 'var(--primary-light)' }}>Request Example</h4>
                                <pre style={{
                                  background: 'var(--bg-primary)', padding: 10, borderRadius: 6,
                                  fontSize: 11, overflow: 'auto', maxHeight: 200, border: '1px solid var(--border)',
                                  color: 'var(--text-secondary)'
                                }}>
                                  {JSON.stringify(ep.requestExample, null, 2)}
                                </pre>
                              </div>
                            )}
                            {ep.responseExample && (
                              <div>
                                <h4 style={{ fontSize: 12, marginBottom: 6, color: 'var(--success)' }}>Response Example</h4>
                                <pre style={{
                                  background: 'var(--bg-primary)', padding: 10, borderRadius: 6,
                                  fontSize: 11, overflow: 'auto', maxHeight: 200, border: '1px solid var(--border)',
                                  color: 'var(--text-secondary)'
                                }}>
                                  {JSON.stringify(ep.responseExample, null, 2)}
                                </pre>
                              </div>
                            )}
                          </div>
                        </details>
                      )}
                    </div>
                  )}
                </div>
              ))}

              {filteredEndpoints.length === 0 && schemaResult.endpoints?.length > 0 && (
                <p style={{ textAlign: 'center', padding: 30, color: 'var(--text-muted)' }}>
                  No endpoints match the current filter.
                </p>
              )}

              {schemaResult.endpoints?.length === 0 && (
                <p style={{ textAlign: 'center', padding: 40, color: 'var(--text-muted)' }}>
                  No API endpoints discovered. Try capturing from a different URL or uploading a HAR file with API calls.
                </p>
              )}
            </div>
          </div>
        </>
      )}

      {/* Empty State */}
      {!schemaResult && !isLoading && (
        <div className="card" style={{ textAlign: 'center', padding: 50 }}>
          <Database size={48} style={{ color: 'var(--text-muted)', marginBottom: 16 }} />
          <h3 style={{ fontSize: 18, marginBottom: 8, color: 'var(--text-secondary)' }}>No Schema Data Yet</h3>
          <p style={{ color: 'var(--text-muted)', maxWidth: 500, margin: '0 auto' }}>
            Use any of the three data sources above — capture API calls from a live URL,
            upload a HAR file from browser DevTools, or provide an OpenAPI specification —
            then click "Analyze Schemas" to discover and infer API schemas.
          </p>
        </div>
      )}
    </div>
  );
}

export default SchemaPage;
