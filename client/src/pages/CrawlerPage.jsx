import { useState, useEffect, useRef } from 'react';
import { useAppContext } from '../context/AppContext';
import { api, connectWebSocket } from '../services/api';
import {
  Globe, Play, Settings, Loader, CheckCircle, XCircle,
  ChevronDown, ChevronRight, ExternalLink
} from 'lucide-react';

function CrawlerPage() {
  const { state, dispatch } = useAppContext();
  const [url, setUrl] = useState('');
  const [options, setOptions] = useState({
    maxPages: 20, maxDepth: 3, timeout: 30000, waitTime: 2000
  });
  const [showOptions, setShowOptions] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const logRef = useRef(null);
  const pollRef = useRef(null);

  useEffect(() => {
    return () => { if (pollRef.current) clearInterval(pollRef.current); };
  }, []);

  useEffect(() => {
    if (logRef.current) logRef.current.scrollTop = logRef.current.scrollHeight;
  }, [state.crawlProgress]);

  const handleStartCrawl = async () => {
    if (!url) { setError('Please enter a URL'); return; }
    try { new URL(url); } catch { setError('Please enter a valid URL'); return; }

    setError('');
    setIsLoading(true);
    if (pollRef.current) clearInterval(pollRef.current);
    dispatch({ type: 'RESET' });
    dispatch({ type: 'SET_CRAWL_STATUS', payload: 'crawling' });

    let ws;
    try {
      ws = connectWebSocket((data) => {
        if (data.type === 'crawl_progress') {
          dispatch({ type: 'ADD_CRAWL_PROGRESS', payload: { ...data, timestamp: new Date().toISOString() } });
        }
      });

      const result = await api.startCrawl(url, options);
      dispatch({ type: 'SET_SESSION_ID', payload: result.sessionId });

      pollRef.current = setInterval(async () => {
        try {
          const status = await api.getCrawlStatus(result.sessionId);
          if (status.status === 'completed') {
            clearInterval(pollRef.current);
            pollRef.current = null;
            dispatch({ type: 'SET_CRAWL_RESULT', payload: status.result });
            setIsLoading(false);
            try { ws?.close(); } catch {}
          } else if (status.status === 'error') {
            clearInterval(pollRef.current);
            pollRef.current = null;
            dispatch({ type: 'SET_CRAWL_ERROR', payload: status.error });
            setIsLoading(false);
            setError(status.error || 'Crawl failed');
            try { ws?.close(); } catch {}
          }
        } catch {
          // Network hiccup — keep polling
        }
      }, 2000);
    } catch (err) {
      setIsLoading(false);
      setError(err.message);
      dispatch({ type: 'SET_CRAWL_STATUS', payload: 'error' });
      try { ws?.close(); } catch {}
    }
  };

  return (
    <div>
      <div className="page-header">
        <h1><Globe size={24} style={{ verticalAlign: 'middle', marginRight: 10 }} />Web Crawler</h1>
        <p>Playwright-based crawling with DOM structure, forms, field selectors, links, page roles, and network interception</p>
      </div>

      {/* URL Input */}
      <div className="card" style={{ marginBottom: 24 }}>
        <div style={{ display: 'flex', gap: 12 }}>
          <div style={{ flex: 1 }}>
            <input type="url" placeholder="https://example.com" value={url}
              onChange={(e) => setUrl(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && handleStartCrawl()} disabled={isLoading} />
          </div>
          <button className="btn-primary" onClick={handleStartCrawl} disabled={isLoading}>
            {isLoading ? <><Loader size={16} className="animate-spin" /> Crawling...</> : <><Play size={16} /> Start Crawl</>}
          </button>
        </div>

        {error && (
          <div style={{ marginTop: 12, color: 'var(--danger)', fontSize: 13, display: 'flex', alignItems: 'center', gap: 6 }}>
            <XCircle size={14} /> {error}
          </div>
        )}

        <div style={{ marginTop: 16 }}>
          <button className="btn-secondary btn-sm" onClick={() => setShowOptions(!showOptions)}>
            <Settings size={14} /> Advanced Options {showOptions ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
          </button>
          {showOptions && (
            <div className="grid-3" style={{ marginTop: 16, gap: 16 }}>
              <div><label>Max Pages</label><input type="number" value={options.maxPages} onChange={(e) => setOptions({ ...options, maxPages: parseInt(e.target.value) || 20 })} min={1} max={100} /></div>
              <div><label>Max Depth</label><input type="number" value={options.maxDepth} onChange={(e) => setOptions({ ...options, maxDepth: parseInt(e.target.value) || 3 })} min={1} max={10} /></div>
              <div><label>Page Timeout (ms)</label><input type="number" value={options.timeout} onChange={(e) => setOptions({ ...options, timeout: parseInt(e.target.value) || 30000 })} /></div>
              <div><label>Wait Time (ms)</label><input type="number" value={options.waitTime} onChange={(e) => setOptions({ ...options, waitTime: parseInt(e.target.value) || 2000 })} /></div>
            </div>
          )}
        </div>
      </div>

      {/* Progress */}
      {state.crawlProgress.length > 0 && (
        <div className="card" style={{ marginBottom: 24 }}>
          <h3 style={{ marginBottom: 12, fontSize: 15 }}>
            Crawl Progress
            {isLoading && <span className="badge badge-warning" style={{ marginLeft: 10 }}>Running</span>}
            {state.crawlStatus === 'completed' && <span className="badge badge-success" style={{ marginLeft: 10 }}>Complete</span>}
          </h3>
          {isLoading && (
            <div className="progress-bar" style={{ marginBottom: 12 }}>
              <div className="progress-bar-fill animate-pulse" style={{ width: '100%' }}></div>
            </div>
          )}
          <div className="log-container" ref={logRef}>
            {state.crawlProgress.map((log, i) => (
              <div key={i} className="log-entry">
                <span className="log-time">{log.timestamp ? new Date(log.timestamp).toLocaleTimeString() : '--:--:--'}</span>
                <span className={`log-msg ${log.type === 'error' ? 'error' : log.type === 'complete' ? 'success' : 'info'}`}>
                  {log.message}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Results */}
      {state.crawlResult && <CrawlResults result={state.crawlResult} />}
    </div>
  );
}

function CrawlResults({ result }) {
  const [activeTab, setActiveTab] = useState('pages');

  // Handle new format: result.crawlResult.pages and result.networkResult.captures
  const crawlData = result.crawlResult || result;
  const networkData = result.networkResult;
  const pages = crawlData.pages || [];
  const apis = networkData?.captures || [];
  const forms = pages.flatMap(p => (p.forms || []).map(f => ({ ...f, pageUrl: p.url })));
  const elements = pages.flatMap(p => (p.interactiveElements || []));
  const errors = pages.filter(p => p.error);

  const tabCounts = { pages: pages.length, apis: apis.length, forms: forms.length, elements: elements.length, errors: errors.length };

  return (
    <div>
      <div className="grid-4" style={{ marginBottom: 24 }}>
        {Object.entries(tabCounts).slice(0, 4).map(([key, count]) => (
          <div key={key} className="stat-card" onClick={() => setActiveTab(key)}
            style={{ cursor: 'pointer', border: activeTab === key ? '1px solid var(--primary)' : undefined }}>
            <div className="stat-label">{key.charAt(0).toUpperCase() + key.slice(1)}</div>
            <div className="stat-value">{count}</div>
          </div>
        ))}
      </div>

      <div className="card">
        <div className="tabs">
          {Object.entries(tabCounts).map(([tab, count]) => (
            <button key={tab} className={`tab ${activeTab === tab ? 'active' : ''}`} onClick={() => setActiveTab(tab)}>
              {tab.charAt(0).toUpperCase() + tab.slice(1)}
              <span className="badge badge-primary" style={{ marginLeft: 6 }}>{count}</span>
            </button>
          ))}
        </div>

        {activeTab === 'pages' && (
          <div className="table-wrapper">
            <table>
              <thead>
                <tr><th>URL</th><th>Title</th><th>Role</th><th>Depth</th><th>Forms</th><th>Elements</th></tr>
              </thead>
              <tbody>
                {pages.map(page => (
                  <tr key={page.id}>
                    <td>
                      <a href={page.url} target="_blank" rel="noopener noreferrer" style={{ fontSize: 13 }}>
                        {page.url.length > 60 ? page.url.substring(0, 60) + '...' : page.url}
                        <ExternalLink size={10} style={{ marginLeft: 4 }} />
                      </a>
                    </td>
                    <td>{page.title || '-'}</td>
                    <td><span className="badge badge-outline">{page.pageRole || 'content'}</span></td>
                    <td>{page.depth}</td>
                    <td>{(page.forms || []).length}</td>
                    <td>{(page.interactiveElements || []).length}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'apis' && (
          <div className="table-wrapper">
            <table>
              <thead>
                <tr><th>Method</th><th>Path</th><th>Status</th><th>Content Type</th><th>Source</th></tr>
              </thead>
              <tbody>
                {apis.map(cap => (
                  <tr key={cap.id}>
                    <td>
                      <span className={`badge ${
                        cap.request.method === 'GET' ? 'badge-success' :
                        cap.request.method === 'POST' ? 'badge-primary' :
                        cap.request.method === 'PUT' ? 'badge-warning' :
                        cap.request.method === 'DELETE' ? 'badge-danger' : 'badge-primary'
                      }`}>{cap.request.method}</span>
                    </td>
                    <td style={{ fontSize: 12, fontFamily: 'monospace' }}>{cap.request.path}</td>
                    <td><span className="badge" style={{
                      background: cap.response.status < 300 ? 'var(--success)' : cap.response.status < 400 ? 'var(--warning)' : 'var(--danger)',
                      color: '#fff'
                    }}>{cap.response.status}</span></td>
                    <td style={{ fontSize: 12 }}>{(cap.response.contentType || '').split(';')[0] || '-'}</td>
                    <td style={{ fontSize: 12 }}>{(cap.discoveredOnPage || '').split('/').slice(-2).join('/') || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'forms' && (
          <div>
            {forms.map((form, idx) => (
              <div key={idx} className="accordion" style={{ marginBottom: 8 }}>
                <div className="accordion-header">
                  <span>
                    <strong>{form.name || form.id || 'Unnamed Form'}</strong>
                    <span style={{ color: 'var(--text-muted)', marginLeft: 10, fontSize: 12 }}>
                      {(form.method || 'GET').toUpperCase()} | {(form.inputs || []).length} fields
                    </span>
                    {form.selector && <code style={{ marginLeft: 8, fontSize: 11, color: 'var(--primary-light)' }}>{form.selector}</code>}
                  </span>
                </div>
                <div className="accordion-body">
                  <table>
                    <thead>
                      <tr><th>Field</th><th>Type</th><th>Selector</th><th>Label</th><th>Required</th><th>Validation</th></tr>
                    </thead>
                    <tbody>
                      {(form.inputs || []).map((input, i) => (
                        <tr key={i}>
                          <td style={{ fontFamily: 'monospace', fontSize: 12 }}>{input.name || input.id || '-'}</td>
                          <td><span className="badge badge-purple">{input.type}</span></td>
                          <td style={{ fontFamily: 'monospace', fontSize: 11, maxWidth: 200, overflow: 'hidden', textOverflow: 'ellipsis' }}>{input.selector || '-'}</td>
                          <td>{input.label || input.ariaLabel || '-'}</td>
                          <td>{input.required ? <CheckCircle size={14} style={{ color: 'var(--success)' }} /> : '-'}</td>
                          <td style={{ fontSize: 12 }}>
                            {input.validationPattern && `Pattern: ${input.validationPattern} `}
                            {input.minLength && `Min: ${input.minLength} `}
                            {input.maxLength && `Max: ${input.maxLength} `}
                            {!input.validationPattern && !input.minLength && !input.maxLength && '-'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            ))}
            {forms.length === 0 && <p className="text-muted" style={{ padding: 20, textAlign: 'center' }}>No forms discovered</p>}
          </div>
        )}

        {activeTab === 'elements' && (
          <div className="table-wrapper">
            <table>
              <thead>
                <tr><th>Type</th><th>Text/ID</th><th>Selector</th><th>Page</th></tr>
              </thead>
              <tbody>
                {elements.map((el, i) => (
                  <tr key={i}>
                    <td><span className="badge badge-warning">{el.type}</span></td>
                    <td>{el.text || el.id || '-'}</td>
                    <td style={{ fontFamily: 'monospace', fontSize: 11, maxWidth: 250, overflow: 'hidden', textOverflow: 'ellipsis' }}>{el.selector || '-'}</td>
                    <td style={{ fontSize: 12 }}>{(el.pageUrl || '').split('/').slice(-2).join('/') || '-'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {activeTab === 'errors' && (
          <div>
            {errors.length === 0 ? (
              <div style={{ padding: 40, textAlign: 'center', color: 'var(--success)' }}>
                <CheckCircle size={32} /><p style={{ marginTop: 8 }}>No errors during crawl</p>
              </div>
            ) : (
              errors.map((e, i) => (
                <div key={i} style={{ padding: 12, borderBottom: '1px solid var(--border)', display: 'flex', gap: 10, alignItems: 'center' }}>
                  <XCircle size={16} style={{ color: 'var(--danger)' }} />
                  <div>
                    <div style={{ fontSize: 13 }}>{e.url}</div>
                    <div style={{ fontSize: 12, color: 'var(--danger)' }}>{e.error}</div>
                  </div>
                </div>
              ))
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export default CrawlerPage;
