import { useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAppContext } from '../context/AppContext';
import { api, connectWebSocket, downloadBlob, downloadText } from '../services/api';
import {
  Play, Globe, Loader, CheckCircle, FileText,
  TestTubes, Download, RotateCcw, Zap, Database, XCircle,
  Clock, Trash2, ChevronDown, ChevronRight, History, ArrowRight, RefreshCw
} from 'lucide-react';

const HISTORY_KEY = 're_agent_executions';

function loadHistory() {
  try {
    return JSON.parse(localStorage.getItem(HISTORY_KEY) || '[]');
  } catch {
    return [];
  }
}

function saveHistory(entries) {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(entries));
  } catch (e) {
    // localStorage quota exceeded — drop oldest records and retry once
    try {
      const trimmed = entries.slice(0, Math.max(1, Math.floor(entries.length / 2)));
      localStorage.setItem(HISTORY_KEY, JSON.stringify(trimmed));
    } catch {
      // silently ignore if still failing
    }
  }
}

function SimulatorPage() {
  const { state, dispatch } = useAppContext();
  const navigate = useNavigate();
  const [url, setUrl] = useState('');
  const [options, setOptions] = useState({ maxPages: 15, maxDepth: 3, timeout: 30000, waitTime: 2000 });
  const [isRunning, setIsRunning] = useState(false);
  const [log, setLog] = useState([]);
  const [executionComplete, setExecutionComplete] = useState(false);
  const [phases, setPhases] = useState([
    { name: 'Web Crawling', agent: 'CrawlerAgent + NetworkAgent', icon: Globe, status: 'pending', detail: '' },
    { name: 'Schema Analysis', agent: 'SchemaAgent', icon: Database, status: 'pending', detail: '' },
    { name: 'Requirements Extraction', agent: 'RequirementsExtractor', icon: FileText, status: 'pending', detail: '' },
    { name: 'Test Case Synthesis', agent: 'SynthesisAgent', icon: TestTubes, status: 'pending', detail: '' },
  ]);

  // Execution history
  const [history, setHistory] = useState(loadHistory);
  const [expandedHistory, setExpandedHistory] = useState(new Set());

  const addLog = useCallback((msg) => {
    setLog(prev => [...prev, { time: new Date().toLocaleTimeString(), msg }]);
  }, []);

  const updatePhase = useCallback((index, updates) => {
    setPhases(prev => prev.map((p, i) => i === index ? { ...p, ...updates } : p));
  }, []);

  const handleRun = async () => {
    if (!url.trim()) return;
    setIsRunning(true);
    setExecutionComplete(false);
    setLog([]);
    setPhases(prev => prev.map(p => ({ ...p, status: 'pending', detail: '' })));
    dispatch({ type: 'RESET' });

    const startedAt = new Date().toISOString();
    let crawlResult = null;
    let schemaResult = null;
    let requirements = null;
    let synthResult = null;
    const phaseResults = [];

    // Outer try-finally guarantees setIsRunning(false) no matter what happens
    try {

      // Phase 1: Crawl + Network Intercept
      let ws;
      try {
        updatePhase(0, { status: 'running', detail: 'Starting...' });
        addLog('[CrawlerAgent] Starting crawl...');

        ws = connectWebSocket((data) => {
          if (data.message) addLog(data.message);
          if (data.type === 'synthesis_progress' && data.message) addLog(data.message);
        });

        const { sessionId } = await api.startCrawl(url, options);
        dispatch({ type: 'SET_SESSION_ID', payload: sessionId });

        let done = false;
        while (!done) {
          await new Promise(r => setTimeout(r, 2000));
          const status = await api.getCrawlStatus(sessionId);
          if (status.status === 'completed') {
            crawlResult = status.result;
            dispatch({ type: 'SET_CRAWL_RESULT', payload: crawlResult });
            const detail = `${crawlResult.summary.pagesDiscovered} pages, ${crawlResult.summary.apisDiscovered} APIs, ${crawlResult.summary.formsDiscovered} forms`;
            updatePhase(0, { status: 'done', detail });
            phaseResults.push({ name: 'Web Crawling', status: 'done', detail });
            addLog(`[CrawlerAgent] Done: ${crawlResult.summary.pagesDiscovered} pages discovered`);
            addLog(`[NetworkAgent] Done: ${crawlResult.summary.apisDiscovered} API endpoints captured`);
            done = true;
          } else if (status.status === 'error') {
            throw new Error(status.error || 'Crawl failed');
          }
        }
      } catch (err) {
        const detail = err.message;
        updatePhase(0, { status: 'error', detail });
        phaseResults.push({ name: 'Web Crawling', status: 'error', detail });
        addLog(`[Error] Crawl failed: ${err.message}`);
        try { _saveRecord(startedAt, url, phaseResults, null, null, null, null, null); } catch {}
        return; // finally block will still fire, calling setIsRunning(false)
      } finally {
        try { ws?.close(); } catch {}
      }

      // Phase 2: Schema Analysis
      try {
        updatePhase(1, { status: 'running', detail: 'Analyzing API schemas...' });
        addLog('[SchemaAgent] Inferring JSON schemas from captured payloads...');

        schemaResult = await api.analyzeSchema(crawlResult.networkResult);
        dispatch({ type: 'SET_SCHEMA_RESULT', payload: schemaResult });
        const detail = `${schemaResult.summary.totalEndpoints} endpoints, ${schemaResult.summary.withResponseSchema} schemas inferred`;
        updatePhase(1, { status: 'done', detail });
        phaseResults.push({ name: 'Schema Analysis', status: 'done', detail });
        addLog(`[SchemaAgent] Done: ${schemaResult.summary.totalEndpoints} endpoints analyzed`);
      } catch (err) {
        const detail = err.message;
        updatePhase(1, { status: 'error', detail });
        phaseResults.push({ name: 'Schema Analysis', status: 'error', detail });
        addLog(`[SchemaAgent] Error: ${err.message}`);
      }

      // Phase 3: Requirements Extraction
      try {
        updatePhase(2, { status: 'running', detail: 'Extracting requirements...' });
        addLog('[RequirementsExtractor] Analyzing crawl data...');

        requirements = await api.extractRequirements(crawlResult);
        dispatch({ type: 'SET_REQUIREMENTS', payload: requirements });
        const catCount = Object.keys(requirements.categories || {}).length;
        const detail = `${requirements.totalRequirements} requirements in ${catCount} categories`;
        updatePhase(2, { status: 'done', detail });
        phaseResults.push({ name: 'Requirements Extraction', status: 'done', detail });
        addLog(`[RequirementsExtractor] Done: ${requirements.totalRequirements} requirements extracted`);
      } catch (err) {
        const detail = err.message;
        updatePhase(2, { status: 'error', detail });
        phaseResults.push({ name: 'Requirements Extraction', status: 'error', detail });
        addLog(`[RequirementsExtractor] Error: ${err.message}`);
      }

      // Phase 4: Synthesis
      try {
        updatePhase(3, { status: 'running', detail: 'Running 5 Claude synthesis phases...' });
        addLog('[SynthesisAgent] Starting 5-phase test generation (UI, API, Negative, Security, Accessibility)...');

        synthResult = await api.generateTestCases(crawlResult, schemaResult, requirements);
        dispatch({ type: 'SET_SYNTHESIS_RESULT', payload: synthResult });

        const scenarioCount = synthResult.scenarios?.length || synthResult.testCases?.length || 0;
        const detail = `${scenarioCount} test scenarios generated (${synthResult.generatedBy || 'synthesis'})`;
        updatePhase(3, { status: 'done', detail });
        phaseResults.push({ name: 'Test Case Synthesis', status: 'done', detail });
        addLog(`[SynthesisAgent] Done: ${scenarioCount} test scenarios generated`);
      } catch (err) {
        const detail = err.message;
        updatePhase(3, { status: 'error', detail });
        phaseResults.push({ name: 'Test Case Synthesis', status: 'error', detail });
        addLog(`[SynthesisAgent] Error: ${err.message}`);
      }

      addLog('[Pipeline] Execution complete!');
      try {
        _saveRecord(startedAt, url, phaseResults, {
          pages: crawlResult?.summary?.pagesDiscovered || 0,
          apis: schemaResult?.summary?.totalEndpoints || crawlResult?.summary?.apisDiscovered || 0,
          requirements: requirements?.totalRequirements || 0,
          testScenarios: synthResult?.scenarios?.length || synthResult?.testCases?.length || 0,
          byType: synthResult?.summary?.byType || {},
        }, crawlResult, schemaResult, requirements, synthResult);
      } catch (e) {
        console.warn('Failed to save execution record:', e.message);
      }
      setExecutionComplete(true);

    } catch (unexpectedErr) {
      // Safety net for any error not caught by a phase-level handler
      addLog(`[Pipeline] Unexpected error: ${unexpectedErr.message}`);
      console.error('Unexpected pipeline error:', unexpectedErr);
    } finally {
      // ALWAYS re-enable the button, no matter what path was taken
      setIsRunning(false);
    }
  };

  function _saveRecord(startedAt, targetUrl, phaseResults, summary, crawlResult, schemaResult, requirements, synthResult) {
    const completedAt = new Date().toISOString();
    const record = {
      id: `exec_${Date.now()}`,
      startedAt,
      completedAt,
      durationMs: new Date(completedAt) - new Date(startedAt),
      url: targetUrl,
      phases: phaseResults,
      summary,
      status: phaseResults.every(p => p.status === 'done') ? 'success'
        : phaseResults.some(p => p.status === 'done') ? 'partial'
        : 'failed',
      // Persist full data for tab restoration
      data: {
        crawlResult: crawlResult ? {
          id: crawlResult.id,
          startUrl: crawlResult.startUrl,
          summary: crawlResult.summary,
          timestamp: crawlResult.timestamp,
        } : null,
        schemaResult: schemaResult ? {
          summary: schemaResult.summary,
        } : null,
        requirements: requirements || null,
        synthesisResult: synthResult || null,
      },
    };
    setHistory(prev => {
      const next = [record, ...prev];
      saveHistory(next);
      return next;
    });
  }

  const handleDeleteRecord = (id) => {
    setHistory(prev => {
      const next = prev.filter(r => r.id !== id);
      saveHistory(next);
      return next;
    });
  };

  const handleClearHistory = () => {
    if (window.confirm('Delete all execution history? This cannot be undone.')) {
      setHistory([]);
      saveHistory([]);
    }
  };

  const toggleHistoryExpand = (id) => {
    setExpandedHistory(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const handleReset = () => {
    dispatch({ type: 'RESET' });
    setLog([]);
    setPhases(prev => prev.map(p => ({ ...p, status: 'pending', detail: '' })));
    setExecutionComplete(false);
    setUrl('');
  };

  const handleRestoreExecution = (record) => {
    if (!record.data) return;
    dispatch({ type: 'RESTORE_EXECUTION', payload: record.data });
    setExecutionComplete(true);
  };

  const handleRerun = (targetUrl) => {
    setUrl(targetUrl);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const synthResult = state.synthesisResult;
  const scenarios = synthResult?.scenarios || synthResult?.testCases || [];
  const isComplete = phases.some(p => p.status === 'done');

  const handleExportAll = async () => {
    if (!synthResult) return;
    try {
      const blob = await api.exportTestCases(synthResult, 'xlsx');
      downloadBlob(blob, `full-report-${Date.now()}.xlsx`);
    } catch {
      downloadText(
        JSON.stringify({ crawlResult: state.crawlResult, schemaResult: state.schemaResult, requirements: state.requirements, synthesisResult: synthResult }, null, 2),
        `full-report-${Date.now()}.json`, 'application/json'
      );
    }
  };

  function formatDuration(ms) {
    if (!ms) return '—';
    const s = Math.floor(ms / 1000);
    const m = Math.floor(s / 60);
    if (m > 0) return `${m}m ${s % 60}s`;
    return `${s}s`;
  }

  function formatTimestamp(iso) {
    if (!iso) return '—';
    return new Date(iso).toLocaleString();
  }

  const statusColor = { success: 'var(--success)', partial: 'var(--warning)', failed: 'var(--danger)' };
  const statusLabel = { success: 'Success', partial: 'Partial', failed: 'Failed' };

  return (
    <div>
      <h1><Play size={24} style={{ verticalAlign: 'middle', marginRight: 10 }} /> Execute</h1>
      <p className="text-muted" style={{ marginBottom: 24 }}>
        One-click Execution: Crawl → Schema → Requirements → Synthesis (5 Claude API calls) → Export
      </p>

      <div className="grid-2" style={{ gap: 24 }}>
        {/* Left — Input */}
        <div className="card">
          <h3><Zap size={16} /> Execution Input</h3>
          <div style={{ marginTop: 16 }}>
            <label>Application URL *</label>
            <input type="url" value={url} onChange={e => setUrl(e.target.value)}
              placeholder="https://example.com" disabled={isRunning} />

            <div className="grid-2" style={{ marginTop: 12 }}>
              <div><label>Max Pages</label><input type="number" value={options.maxPages} onChange={e => setOptions(p => ({ ...p, maxPages: +e.target.value }))} disabled={isRunning} /></div>
              <div><label>Max Depth</label><input type="number" value={options.maxDepth} onChange={e => setOptions(p => ({ ...p, maxDepth: +e.target.value }))} disabled={isRunning} /></div>
            </div>
            <div className="grid-2" style={{ marginTop: 12 }}>
              <div><label>Page Timeout (ms)</label><input type="number" value={options.timeout} onChange={e => setOptions(p => ({ ...p, timeout: +e.target.value }))} disabled={isRunning} /></div>
              <div><label>Wait Time (ms)</label><input type="number" value={options.waitTime} onChange={e => setOptions(p => ({ ...p, waitTime: +e.target.value }))} disabled={isRunning} /></div>
            </div>
          </div>
        </div>

        {/* Right — Pipeline */}
        <div className="card">
          <h4>Pipeline Status</h4>
          <div style={{ marginTop: 12 }}>
            {phases.map((phase, i) => (
              <div key={i} style={{
                display: 'flex', alignItems: 'center', gap: 12, padding: '12px 0',
                borderBottom: i < phases.length - 1 ? '1px solid var(--border)' : 'none'
              }}>
                <span style={{
                  width: 28, height: 28, borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                  background: phase.status === 'done' ? 'var(--success)' : phase.status === 'running' ? 'var(--primary)' : phase.status === 'error' ? 'var(--danger)' : 'var(--bg-primary)',
                  color: '#fff', fontSize: 12, fontWeight: 600
                }}>
                  {phase.status === 'done' ? <CheckCircle size={14} /> :
                   phase.status === 'running' ? <Loader size={14} className="spinner" /> :
                   phase.status === 'error' ? <XCircle size={14} /> :
                   i + 1}
                </span>
                <div style={{ flex: 1 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <phase.icon size={14} />
                    <span style={{ fontSize: 13, fontWeight: 500 }}>{phase.name}</span>
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{phase.agent}</div>
                  {phase.detail && (
                    <div style={{ fontSize: 11, color: phase.status === 'error' ? 'var(--danger)' : 'var(--success)', marginTop: 2 }}>
                      {phase.detail}
                    </div>
                  )}
                </div>
                <span className={`badge ${
                  phase.status === 'done' ? 'badge-success' :
                  phase.status === 'running' ? 'badge-primary' :
                  phase.status === 'error' ? 'badge-danger' : 'badge-outline'
                }`} style={{ fontSize: 11 }}>
                  {phase.status === 'done' ? 'Complete' : phase.status === 'running' ? 'Running' : phase.status === 'error' ? 'Error' : 'Pending'}
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Action Buttons */}
      <div style={{ display: 'flex', gap: 12, margin: '20px 0' }}>
        <button className="btn-primary" onClick={handleRun} disabled={isRunning || !url.trim()}>
          {isRunning
            ? <><Loader size={16} className="spinner" /> Running Pipeline...</>
            : <><Play size={16} /> Run Full Execution</>}
        </button>
        {isComplete && (
          <>
            <button className="btn-secondary" onClick={handleReset}><RotateCcw size={14} /> Reset</button>
            <button className="btn-secondary" onClick={handleExportAll}><Download size={14} /> Export All (XLSX)</button>
          </>
        )}
      </div>

      {/* Post-Execution Success Banner */}
      {executionComplete && !isRunning && state.requirements && state.synthesisResult && (
        <div style={{
          display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12,
          padding: '14px 20px', borderRadius: 'var(--radius)', marginBottom: 20,
          background: 'rgba(5,150,105,0.1)', border: '1px solid rgba(5,150,105,0.35)',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <CheckCircle size={18} style={{ color: 'var(--success)', flexShrink: 0 }} />
            <span style={{ fontSize: 13, fontWeight: 500, color: 'var(--success)' }}>
              Execution complete — data is ready in the tabs below
            </span>
          </div>
          <div style={{ display: 'flex', gap: 10 }}>
            <button className="btn-secondary btn-sm" onClick={() => navigate('/requirements')}
              style={{ borderColor: 'rgba(5,150,105,0.4)', color: 'var(--success)', fontSize: 12 }}>
              <FileText size={13} /> View Requirements
              <ArrowRight size={12} style={{ marginLeft: 4 }} />
            </button>
            <button className="btn-secondary btn-sm" onClick={() => navigate('/test-cases')}
              style={{ borderColor: 'rgba(5,150,105,0.4)', color: 'var(--success)', fontSize: 12 }}>
              <TestTubes size={13} /> View Test Cases
              <ArrowRight size={12} style={{ marginLeft: 4 }} />
            </button>
          </div>
        </div>
      )}

      {/* Execution Log */}
      {log.length > 0 && (
        <div className="card" style={{ marginBottom: 24 }}>
          <h4 style={{ marginBottom: 8 }}>Execution Log</h4>
          <div className="log-container" style={{ maxHeight: 300, overflow: 'auto', padding: 12, background: 'var(--bg-primary)', borderRadius: 8, fontSize: 12, fontFamily: 'monospace' }}>
            {log.map((entry, i) => (
              <div key={i} style={{ marginBottom: 4, color: entry.msg.includes('Error') || entry.msg.includes('[Error]') ? 'var(--danger)' : entry.msg.includes('Done') || entry.msg.includes('complete') ? 'var(--success)' : 'var(--text-secondary)' }}>
                <span style={{ color: 'var(--text-muted)' }}>[{entry.time}]</span> {entry.msg}
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Results Summary */}
      {isComplete && synthResult && (
        <div className="card" style={{ marginBottom: 24 }}>
          <h3>Results Summary</h3>
          <div className="grid-4" style={{ marginTop: 16 }}>
            <div className="stat-card">
              <div className="stat-label">Pages</div>
              <div className="stat-value">{state.crawlResult?.summary?.pagesDiscovered || 0}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">API Endpoints</div>
              <div className="stat-value">{state.schemaResult?.summary?.totalEndpoints || state.crawlResult?.summary?.apisDiscovered || 0}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Requirements</div>
              <div className="stat-value">{state.requirements?.totalRequirements || 0}</div>
            </div>
            <div className="stat-card">
              <div className="stat-label">Test Scenarios</div>
              <div className="stat-value">{scenarios.length}</div>
            </div>
          </div>

          {synthResult.summary?.byType && (
            <div style={{ marginTop: 16 }}>
              <h4 style={{ fontSize: 14, marginBottom: 8 }}>Scenarios by Type</h4>
              <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
                {Object.entries(synthResult.summary.byType).map(([type, count]) => (
                  <div key={type} className="badge badge-outline" style={{ padding: '6px 14px', fontSize: 13 }}>
                    {type}: <strong>{count}</strong>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ===== EXECUTION HISTORY ===== */}
      <div className="card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
          <h3 style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <History size={18} /> Execution History
            {history.length > 0 && (
              <span style={{
                fontSize: 12, background: 'var(--bg-primary)', border: '1px solid var(--border)',
                borderRadius: 10, padding: '2px 8px', color: 'var(--text-muted)', fontWeight: 400,
              }}>
                {history.length} {history.length === 1 ? 'record' : 'records'}
              </span>
            )}
          </h3>
          {history.length > 0 && (
            <button className="btn-secondary btn-sm" onClick={handleClearHistory}
              style={{ color: 'var(--danger)', borderColor: 'rgba(239,68,68,0.3)', fontSize: 12 }}>
              <Trash2 size={13} /> Clear All
            </button>
          )}
        </div>

        {history.length === 0 ? (
          <div style={{ textAlign: 'center', padding: '32px 0', color: 'var(--text-muted)', fontSize: 13 }}>
            <Clock size={32} style={{ marginBottom: 10, opacity: 0.4 }} />
            <p>No executions recorded yet. Run a full execution to see history here.</p>
          </div>
        ) : (
          <div>
            {history.map((record) => (
              <div key={record.id} style={{
                border: '1px solid var(--border)', borderRadius: 'var(--radius)',
                marginBottom: 10, overflow: 'hidden',
              }}>
                {/* Record header */}
                <div style={{
                  display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px',
                  background: expandedHistory.has(record.id) ? 'rgba(37,99,235,0.06)' : 'var(--bg-dark)',
                  cursor: 'pointer',
                }} onClick={() => toggleHistoryExpand(record.id)}>
                  {expandedHistory.has(record.id)
                    ? <ChevronDown size={15} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
                    : <ChevronRight size={15} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />}

                  {/* Status dot */}
                  <span style={{
                    width: 9, height: 9, borderRadius: '50%', flexShrink: 0,
                    background: statusColor[record.status] || 'var(--text-muted)',
                  }} />

                  {/* URL */}
                  <span style={{ fontSize: 13, fontWeight: 500, flex: 1, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {record.url}
                  </span>

                  {/* Status badge */}
                  <span style={{
                    fontSize: 11, padding: '2px 10px', borderRadius: 10, fontWeight: 600, flexShrink: 0,
                    background: record.status === 'success' ? 'rgba(5,150,105,0.15)'
                      : record.status === 'partial' ? 'rgba(245,158,11,0.15)'
                      : 'rgba(239,68,68,0.15)',
                    color: statusColor[record.status],
                  }}>
                    {statusLabel[record.status]}
                  </span>

                  {/* Timestamp */}
                  <span style={{ fontSize: 11, color: 'var(--text-muted)', flexShrink: 0, display: 'flex', alignItems: 'center', gap: 4 }}>
                    <Clock size={11} /> {formatTimestamp(record.completedAt)}
                  </span>

                  {/* Duration */}
                  <span style={{ fontSize: 11, color: 'var(--text-muted)', flexShrink: 0, minWidth: 40, textAlign: 'right' }}>
                    {formatDuration(record.durationMs)}
                  </span>

                  {/* Delete button */}
                  <button
                    className="btn-secondary btn-sm"
                    onClick={(e) => { e.stopPropagation(); handleDeleteRecord(record.id); }}
                    style={{ padding: '3px 8px', color: 'var(--danger)', borderColor: 'rgba(239,68,68,0.3)', flexShrink: 0 }}
                    title="Delete this record"
                  >
                    <Trash2 size={12} />
                  </button>
                </div>

                {/* Expanded detail */}
                {expandedHistory.has(record.id) && (
                  <div style={{ padding: '16px', borderTop: '1px solid var(--border)', background: 'var(--bg-secondary)' }}>
                    {/* Restore / Re-run bar — always visible */}
                    {(() => {
                      const hasData = !!(record.data?.requirements || record.data?.synthesisResult);
                      return (
                        <div style={{
                          display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                          padding: '10px 14px', borderRadius: 'var(--radius)', marginBottom: 14,
                          background: hasData ? 'rgba(37,99,235,0.07)' : 'rgba(245,158,11,0.07)',
                          border: `1px solid ${hasData ? 'rgba(37,99,235,0.2)' : 'rgba(245,158,11,0.25)'}`,
                          flexWrap: 'wrap', gap: 10,
                        }}>
                          {hasData ? (
                            <>
                              <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                                Full results saved — restore to Requirements &amp; Test Cases tabs
                              </span>
                              <div style={{ display: 'flex', gap: 8 }}>
                                <button className="btn-secondary btn-sm"
                                  onClick={() => { handleRestoreExecution(record); navigate('/requirements'); }}
                                  style={{ fontSize: 12 }}>
                                  <RefreshCw size={12} /> Requirements
                                </button>
                                <button className="btn-secondary btn-sm"
                                  onClick={() => { handleRestoreExecution(record); navigate('/test-cases'); }}
                                  style={{ fontSize: 12 }}>
                                  <RefreshCw size={12} /> Test Cases
                                </button>
                                <button className="btn-primary btn-sm"
                                  onClick={() => handleRestoreExecution(record)}
                                  style={{ fontSize: 12 }}>
                                  <RefreshCw size={12} /> Load into Tabs
                                </button>
                              </div>
                            </>
                          ) : (
                            <>
                              <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                                No saved data for this record — re-run to capture full results
                              </span>
                              <button className="btn-secondary btn-sm"
                                onClick={() => handleRerun(record.url)}
                                style={{ fontSize: 12, borderColor: 'rgba(245,158,11,0.4)', color: 'var(--warning)' }}>
                                <Play size={12} /> Re-run this URL
                              </button>
                            </>
                          )}
                        </div>
                      );
                    })()}

                    {/* Timestamps */}
                    <div style={{ display: 'flex', gap: 24, marginBottom: 14, fontSize: 12, color: 'var(--text-muted)', flexWrap: 'wrap' }}>
                      <span><strong>Started:</strong> {formatTimestamp(record.startedAt)}</span>
                      <span><strong>Completed:</strong> {formatTimestamp(record.completedAt)}</span>
                      <span><strong>Duration:</strong> {formatDuration(record.durationMs)}</span>
                    </div>

                    {/* Summary stats */}
                    {record.summary && (
                      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
                        {[
                          { label: 'Pages', value: record.summary.pages },
                          { label: 'API Endpoints', value: record.summary.apis },
                          { label: 'Requirements', value: record.summary.requirements },
                          { label: 'Test Scenarios', value: record.summary.testScenarios },
                        ].map(s => (
                          <div key={s.label} style={{
                            background: 'var(--bg-primary)', border: '1px solid var(--border)',
                            borderRadius: 8, padding: '8px 16px', textAlign: 'center', minWidth: 90,
                          }}>
                            <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--primary-light)' }}>{s.value ?? '—'}</div>
                            <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{s.label}</div>
                          </div>
                        ))}
                        {record.summary.byType && Object.keys(record.summary.byType).length > 0 && (
                          Object.entries(record.summary.byType).map(([type, count]) => (
                            <div key={type} style={{
                              background: 'var(--bg-primary)', border: '1px solid var(--border)',
                              borderRadius: 8, padding: '8px 16px', textAlign: 'center', minWidth: 90,
                            }}>
                              <div style={{ fontSize: 20, fontWeight: 700, color: 'var(--secondary)' }}>{count}</div>
                              <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{type}</div>
                            </div>
                          ))
                        )}
                      </div>
                    )}

                    {/* Phase breakdown */}
                    <div>
                      <h5 style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                        Phase Breakdown
                      </h5>
                      {(record.phases || []).map((phase, i) => (
                        <div key={i} style={{
                          display: 'flex', alignItems: 'flex-start', gap: 10, marginBottom: 6,
                          fontSize: 12, padding: '6px 10px', borderRadius: 6,
                          background: phase.status === 'done' ? 'rgba(5,150,105,0.07)'
                            : phase.status === 'error' ? 'rgba(239,68,68,0.07)'
                            : 'var(--bg-primary)',
                        }}>
                          <span style={{ marginTop: 1, flexShrink: 0 }}>
                            {phase.status === 'done'
                              ? <CheckCircle size={13} style={{ color: 'var(--success)' }} />
                              : <XCircle size={13} style={{ color: 'var(--danger)' }} />}
                          </span>
                          <span style={{ fontWeight: 500, minWidth: 160 }}>{phase.name}</span>
                          <span style={{ color: 'var(--text-muted)', flex: 1 }}>{phase.detail}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

export default SimulatorPage;
