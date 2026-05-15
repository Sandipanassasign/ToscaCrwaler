import { useState, useEffect, useRef, useCallback } from 'react';
import {
  Code2, Play, Download, Copy, CheckCircle2, XCircle, AlertCircle,
  Clock, BarChart3, ExternalLink, RefreshCw, Loader2, Terminal,
  FileCode2, ChevronDown, ChevronRight, Settings2, Zap, Shield,
  MousePointer, Globe, Info, CheckCheck, AlertTriangle, FolderOpen,
  Folder, File, Package, Database, ArrowRight, Link,
  GitBranch, Upload, Eye, EyeOff, CheckSquare, Square,
  GitCommit, History, Lock, Layers, ListOrdered, FlaskConical,
  CalendarClock, TrendingUp, RotateCcw,
} from 'lucide-react';
import { useAppContext } from '../context/AppContext';
import { api, connectWebSocket, downloadText } from '../services/api';

// ─── Constants ────────────────────────────────────────────────────────────────

const TYPE_COLORS = {
  UI: '#3b82f6', API: '#10b981', Security: '#ef4444',
  Negative: '#f59e0b', Accessibility: '#8b5cf6', General: '#6b7280',
};
const TYPE_ICONS = {
  UI: <MousePointer size={12} />, API: <Globe size={12} />, Security: <Shield size={12} />,
  Negative: <AlertTriangle size={12} />, Accessibility: <CheckCheck size={12} />, General: <FileCode2 size={12} />,
};
const STATUS_BADGE = {
  idle:                    { bg: '#1e293b', color: '#94a3b8', label: 'Idle' },
  generating:              { bg: '#1e3a5f', color: '#60a5fa', label: 'Generating…' },
  generated:               { bg: '#14303c', color: '#34d399', label: 'Script Ready' },
  running:                 { bg: '#1c1a00', color: '#facc15', label: 'Running Tests' },
  passed:                  { bg: '#14301c', color: '#4ade80', label: 'All Passed' },
  completed_with_failures: { bg: '#3b1111', color: '#f87171', label: 'Failures Detected' },
  error:                   { bg: '#3b1111', color: '#f87171', label: 'Error' },
};

// ─── Small helpers ────────────────────────────────────────────────────────────

function StatCard({ label, value, color = 'var(--primary)', icon }) {
  return (
    <div style={{
      background: 'var(--bg-secondary)', border: '1px solid var(--border)',
      borderRadius: 8, padding: '12px 16px', minWidth: 110,
      borderLeft: `3px solid ${color}`,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 5, marginBottom: 3 }}>
        <span style={{ color }}>{icon}</span>
        <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{label}</span>
      </div>
      <div style={{ fontSize: 24, fontWeight: 700, color }}>{value}</div>
    </div>
  );
}

// ─── URL input (explicit paste fix) ──────────────────────────────────────────

function UrlInput({ value, onChange, placeholder, label, hint }) {
  const ref = useRef(null);

  const handleChange = (e) => onChange(e.target.value);

  // Explicit paste handler to guarantee clipboard text lands in the field
  const handlePaste = (e) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text/plain').trim();
    if (pasted) onChange(pasted);
  };

  return (
    <div>
      {label && (
        <label style={{ fontSize: 12, fontWeight: 600, display: 'block', marginBottom: 6, color: 'var(--text)' }}>
          {label}
        </label>
      )}
      <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
        <Link size={14} style={{
          position: 'absolute', left: 10, color: 'var(--text-muted)', pointerEvents: 'none', flexShrink: 0,
        }} />
        <input
          ref={ref}
          type="text"
          value={value}
          onChange={handleChange}
          onPaste={handlePaste}
          placeholder={placeholder || 'https://your-app.com'}
          spellCheck={false}
          autoComplete="off"
          style={{
            width: '100%', paddingLeft: 32, paddingRight: 80, paddingTop: 9, paddingBottom: 9,
            borderRadius: 6, border: '1px solid var(--border)',
            background: 'var(--bg)', color: 'var(--text)', fontSize: 13,
            fontFamily: 'monospace', boxSizing: 'border-box', outline: 'none',
            transition: 'border-color .15s',
          }}
          onFocus={e => (e.target.style.borderColor = 'var(--primary)')}
          onBlur={e => (e.target.style.borderColor = 'var(--border)')}
        />
        {value && (
          <button
            onClick={() => onChange('')}
            style={{
              position: 'absolute', right: 8, padding: '2px 8px',
              background: 'var(--bg-secondary)', border: '1px solid var(--border)',
              borderRadius: 4, cursor: 'pointer', color: 'var(--text-muted)', fontSize: 10,
            }}
          >
            clear
          </button>
        )}
      </div>
      {hint && <p style={{ margin: '5px 0 0', fontSize: 11, color: 'var(--text-muted)' }}>{hint}</p>}
    </div>
  );
}

// ─── Script Viewer ────────────────────────────────────────────────────────────

function ScriptViewer({ content }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard.writeText(content).then(() => {
      setCopied(true); setTimeout(() => setCopied(false), 2000);
    });
  };
  const lines = content.split('\n');
  const tokenise = (line) => {
    const t = line.trim();
    if (t.startsWith('//')) return '#8b949e';
    if (/^(const|let|var|require|module)\b/.test(t)) return '#ff7b72';
    if (/^(test\.describe|test\.beforeEach|test\.afterEach|test\()/.test(t)) return '#d2a8ff';
    if (t.includes('await ')) return '#79c0ff';
    if (t.includes('allure.')) return '#ffa657';
    if (t.includes('expect(')) return '#4ade80';
    return '#e6edf3';
  };
  return (
    <div style={{ border: '1px solid #30363d', borderRadius: 8, overflow: 'hidden', background: '#0d1117' }}>
      <div style={{
        display: 'flex', alignItems: 'center', justifyContent: 'space-between',
        padding: '7px 14px', background: '#161b22', borderBottom: '1px solid #30363d',
      }}>
        <div style={{ display: 'flex', gap: 5 }}>
          {['#ff5f56', '#ffbd2e', '#27c93f'].map(c => (
            <span key={c} style={{ width: 11, height: 11, borderRadius: '50%', background: c, display: 'inline-block' }} />
          ))}
        </div>
        <span style={{ fontSize: 11, color: '#8b949e', fontFamily: 'monospace' }}>
          playwright-tests.spec.js — {lines.length} lines
        </span>
        <button onClick={copy} style={{
          display: 'flex', alignItems: 'center', gap: 4, padding: '3px 9px',
          background: 'transparent', border: '1px solid #30363d', borderRadius: 4,
          color: copied ? '#4ade80' : '#8b949e', cursor: 'pointer', fontSize: 11,
        }}>
          {copied ? <CheckCircle2 size={12} /> : <Copy size={12} />}
          {copied ? 'Copied!' : 'Copy'}
        </button>
      </div>
      <div style={{ maxHeight: 450, overflowY: 'auto', overflowX: 'auto' }}>
        <pre style={{ margin: 0, padding: '12px 0', fontFamily: 'monospace', fontSize: 12, lineHeight: 1.65 }}>
          {lines.map((line, i) => (
            <div key={i} style={{ display: 'flex' }}>
              <span style={{
                minWidth: 44, paddingRight: 14, paddingLeft: 12, color: '#444c56',
                userSelect: 'none', textAlign: 'right', borderRight: '1px solid #21262d', marginRight: 12,
              }}>
                {i + 1}
              </span>
              <span style={{ color: tokenise(line), whiteSpace: 'pre' }}>{line}</span>
            </div>
          ))}
        </pre>
      </div>
    </div>
  );
}

// ─── Execution Log ────────────────────────────────────────────────────────────

function ExecLog({ logs }) {
  const endRef = useRef(null);
  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [logs.length]);
  const levelColor = { info: '#e6edf3', warn: '#f59e0b', error: '#f87171', success: '#4ade80' };
  return (
    <div style={{
      background: '#0d1117', border: '1px solid var(--border)', borderRadius: 8,
      maxHeight: 320, overflowY: 'auto', fontFamily: 'monospace', fontSize: 12,
    }}>
      <div style={{
        padding: '7px 14px', background: '#161b22', borderBottom: '1px solid #30363d',
        display: 'flex', alignItems: 'center', gap: 7,
      }}>
        <Terminal size={13} style={{ color: '#4ade80' }} />
        <span style={{ color: '#8b949e', fontSize: 11 }}>Execution Console</span>
      </div>
      <div style={{ padding: '10px 14px' }}>
        {logs.length === 0
          ? <span style={{ color: '#444c56' }}>Waiting for output…</span>
          : logs.map((e, i) => (
            <div key={i} style={{ color: levelColor[e.level] || levelColor.info, marginBottom: 2, lineHeight: 1.5 }}>
              <span style={{ color: '#444c56', marginRight: 8 }}>{new Date(e.time).toLocaleTimeString()}</span>
              {e.message}
            </div>
          ))
        }
        <div ref={endRef} />
      </div>
    </div>
  );
}

// ─── Results Panel ────────────────────────────────────────────────────────────

function ResultsPanel({ results }) {
  const [expanded, setExpanded] = useState(null);
  if (!results) return null;
  const pct = results.total > 0 ? Math.round((results.passed / results.total) * 100) : 0;
  return (
    <div>
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 12 }}>
        <StatCard label="Total"    value={results.total}   color="#94a3b8" icon={<BarChart3 size={13} />} />
        <StatCard label="Passed"   value={results.passed}  color="#4ade80" icon={<CheckCircle2 size={13} />} />
        <StatCard label="Failed"   value={results.failed}  color="#f87171" icon={<XCircle size={13} />} />
        <StatCard label="Skipped"  value={results.skipped} color="#f59e0b" icon={<AlertCircle size={13} />} />
        <StatCard label="Duration" value={`${((results.duration || 0) / 1000).toFixed(1)}s`} color="#60a5fa" icon={<Clock size={13} />} />
      </div>
      <div style={{ height: 6, borderRadius: 3, background: '#1e293b', marginBottom: 14, overflow: 'hidden' }}>
        <div style={{
          height: '100%', width: `${pct}%`,
          background: results.failed > 0 ? 'linear-gradient(90deg,#4ade80,#ef4444)' : '#4ade80',
          transition: 'width .6s',
        }} />
      </div>
      {(results.suites || []).map((suite, si) => (
        <div key={si} style={{ border: '1px solid var(--border)', borderRadius: 7, marginBottom: 6, overflow: 'hidden' }}>
          <button onClick={() => setExpanded(expanded === si ? null : si)} style={{
            width: '100%', display: 'flex', alignItems: 'center', gap: 8, padding: '9px 13px',
            background: 'var(--bg-secondary)', border: 'none', cursor: 'pointer', color: 'var(--text)',
          }}>
            {expanded === si ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
            <span style={{ flex: 1, fontWeight: 600, textAlign: 'left', fontSize: 13 }}>{suite.title}</span>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
              {suite.tests.filter(t => t.status === 'passed').length}/{suite.tests.length}
            </span>
          </button>
          {expanded === si && (
            <div style={{ borderTop: '1px solid var(--border)' }}>
              {suite.tests.map((t, ti) => (
                <div key={ti} style={{
                  display: 'flex', alignItems: 'flex-start', gap: 8, padding: '7px 13px 7px 32px',
                  borderBottom: ti < suite.tests.length - 1 ? '1px solid var(--border)' : 'none',
                  background: t.status === 'failed' ? 'rgba(239,68,68,0.05)' : 'transparent',
                }}>
                  {t.status === 'passed' ? <CheckCircle2 size={13} style={{ color: '#4ade80', marginTop: 2 }} />
                    : t.status === 'skipped' ? <AlertCircle size={13} style={{ color: '#f59e0b', marginTop: 2 }} />
                      : <XCircle size={13} style={{ color: '#f87171', marginTop: 2 }} />}
                  <div style={{ flex: 1 }}>
                    <div style={{ fontSize: 12 }}>{t.title}</div>
                    {t.error && (
                      <div style={{
                        marginTop: 3, padding: '3px 7px', background: '#3b1111',
                        borderRadius: 4, fontSize: 11, color: '#f87171', fontFamily: 'monospace',
                        whiteSpace: 'pre-wrap', wordBreak: 'break-word',
                      }}>{t.error}</div>
                    )}
                  </div>
                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>{(t.duration / 1000).toFixed(2)}s</span>
                </div>
              ))}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}

// ─── Framework File Tree ──────────────────────────────────────────────────────

function FileTree({ structure, files, selectedPath, onSelect }) {
  const fileMap = Object.fromEntries((files || []).map(f => [f.path, f]));

  function Node({ name, node, depth = 0 }) {
    const [open, setOpen] = useState(depth < 2);
    const isFile = node?._file;
    const indent = depth * 14;

    if (isFile) {
      const active = selectedPath === node.path;
      return (
        <button
          onClick={() => onSelect(fileMap[node.path])}
          style={{
            display: 'flex', alignItems: 'center', gap: 6, width: '100%', border: 'none',
            background: active ? 'rgba(59,130,246,0.15)' : 'transparent',
            color: active ? '#60a5fa' : 'var(--text)', cursor: 'pointer',
            padding: `4px 10px 4px ${12 + indent}px`, fontSize: 12, textAlign: 'left',
            borderLeft: active ? '2px solid #3b82f6' : '2px solid transparent',
          }}
        >
          <File size={12} style={{ color: '#8b949e', flexShrink: 0 }} />
          {name}
        </button>
      );
    }

    const children = Object.entries(node || {});
    return (
      <div>
        <button
          onClick={() => setOpen(o => !o)}
          style={{
            display: 'flex', alignItems: 'center', gap: 6, width: '100%', border: 'none',
            background: 'transparent', color: 'var(--text)', cursor: 'pointer',
            padding: `4px 10px 4px ${12 + indent}px`, fontSize: 12, textAlign: 'left',
          }}
        >
          {open ? <FolderOpen size={13} style={{ color: '#f59e0b' }} /> : <Folder size={13} style={{ color: '#f59e0b' }} />}
          {name}
        </button>
        {open && children.map(([k, v]) => <Node key={k} name={k} node={v} depth={depth + 1} />)}
      </div>
    );
  }

  const entries = Object.entries(structure || {});
  return (
    <div style={{
      background: '#0d1117', border: '1px solid #30363d', borderRadius: 8, overflow: 'hidden',
    }}>
      <div style={{
        padding: '7px 12px', background: '#161b22', borderBottom: '1px solid #30363d',
        fontSize: 11, color: '#8b949e', display: 'flex', alignItems: 'center', gap: 7,
      }}>
        <Package size={12} style={{ color: '#f59e0b' }} />
        playwright-automation-framework/
      </div>
      <div style={{ maxHeight: 400, overflowY: 'auto' }}>
        {entries.map(([k, v]) => <Node key={k} name={k} node={v} />)}
      </div>
    </div>
  );
}

function FileViewer({ file }) {
  const [copied, setCopied] = useState(false);
  if (!file) return (
    <div style={{
      background: '#0d1117', border: '1px solid #30363d', borderRadius: 8,
      padding: 32, textAlign: 'center', color: '#444c56', fontSize: 13,
    }}>
      ← Select a file from the tree to view its content
    </div>
  );

  const copy = () => {
    navigator.clipboard.writeText(file.content).then(() => {
      setCopied(true); setTimeout(() => setCopied(false), 2000);
    });
  };
  const lines = (file.content || '').split('\n');
  return (
    <div style={{ border: '1px solid #30363d', borderRadius: 8, overflow: 'hidden', background: '#0d1117' }}>
      <div style={{
        display: 'flex', alignItems: 'center', gap: 10, padding: '7px 14px',
        background: '#161b22', borderBottom: '1px solid #30363d',
      }}>
        <File size={13} style={{ color: '#8b949e' }} />
        <span style={{ flex: 1, fontFamily: 'monospace', fontSize: 12, color: '#e6edf3' }}>{file.path}</span>
        <span style={{ fontSize: 11, color: '#444c56' }}>{lines.length} lines</span>
        <button onClick={copy} style={{
          display: 'flex', alignItems: 'center', gap: 4, padding: '2px 8px',
          background: 'transparent', border: '1px solid #30363d', borderRadius: 4,
          color: copied ? '#4ade80' : '#8b949e', cursor: 'pointer', fontSize: 11,
        }}>
          {copied ? <CheckCircle2 size={11} /> : <Copy size={11} />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <div style={{ maxHeight: 440, overflowY: 'auto', overflowX: 'auto' }}>
        <pre style={{ margin: 0, padding: '12px 0', fontFamily: 'monospace', fontSize: 12, lineHeight: 1.65, color: '#e6edf3' }}>
          {lines.map((line, i) => (
            <div key={i} style={{ display: 'flex' }}>
              <span style={{
                minWidth: 44, paddingRight: 12, paddingLeft: 10, color: '#444c56',
                userSelect: 'none', textAlign: 'right', borderRight: '1px solid #21262d', marginRight: 12,
              }}>{i + 1}</span>
              <span style={{ whiteSpace: 'pre' }}>{line}</span>
            </div>
          ))}
        </pre>
      </div>
    </div>
  );
}

// ─── Execution History Section ────────────────────────────────────────────────

function ExecutionHistorySection({ history, onRefresh }) {
  const [expandedId, setExpandedId] = useState(null);
  const [filterStatus, setFilterStatus] = useState('all');

  const filtered = (history || []).filter(e =>
    filterStatus === 'all' ? true : e.status === filterStatus
  );

  const totalPassed  = history.reduce((s, e) => s + (e.results?.passed  || 0), 0);
  const totalFailed  = history.reduce((s, e) => s + (e.results?.failed  || 0), 0);
  const totalTests   = history.reduce((s, e) => s + (e.results?.total   || 0), 0);
  const passRate     = totalTests > 0 ? Math.round((totalPassed / totalTests) * 100) : 0;

  const statusBadge = {
    passed:                  { bg: '#14301c', color: '#4ade80', label: 'Passed' },
    completed_with_failures: { bg: '#3b1111', color: '#f87171', label: 'Failed' },
    running:                 { bg: '#1c1a00', color: '#facc15', label: 'Running' },
    error:                   { bg: '#3b1111', color: '#f87171', label: 'Error' },
  };

  return (
    <div>
      {/* Header */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20,
        padding: '14px 18px',
        background: 'var(--bg-secondary)', border: '1px solid var(--border)', borderRadius: 8,
      }}>
        <CalendarClock size={20} style={{ color: 'var(--primary)', flexShrink: 0 }} />
        <div style={{ flex: 1 }}>
          <h3 style={{ margin: '0 0 3px', fontSize: 14 }}>Execution History</h3>
          <p style={{ margin: 0, fontSize: 12, color: 'var(--text-muted)' }}>
            All test runs are saved permanently to disk. Allure & Playwright HTML reports are preserved for each execution.
          </p>
        </div>
        <button
          onClick={onRefresh}
          style={{
            display: 'flex', alignItems: 'center', gap: 6, padding: '7px 14px',
            background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 6,
            color: 'var(--text-muted)', cursor: 'pointer', fontSize: 12,
          }}
        >
          <RotateCcw size={13} /> Refresh
        </button>
      </div>

      {/* Summary stats */}
      {history.length > 0 && (
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 20 }}>
          <StatCard label="Total Runs"   value={history.length}                   color="var(--primary)" icon={<CalendarClock size={13} />} />
          <StatCard label="Tests Run"    value={totalTests}                        color="#60a5fa"         icon={<FlaskConical size={13} />} />
          <StatCard label="Total Passed" value={totalPassed}                       color="#4ade80"         icon={<CheckCircle2 size={13} />} />
          <StatCard label="Total Failed" value={totalFailed}                       color="#f87171"         icon={<XCircle size={13} />} />
          <StatCard label="Pass Rate"    value={`${passRate}%`}                    color={passRate >= 80 ? '#4ade80' : passRate >= 50 ? '#f59e0b' : '#f87171'} icon={<TrendingUp size={13} />} />
        </div>
      )}

      {/* Filter tabs */}
      {history.length > 0 && (
        <div style={{ display: 'flex', gap: 4, marginBottom: 16 }}>
          {[
            { key: 'all',                    label: `All (${history.length})` },
            { key: 'passed',                  label: `Passed (${history.filter(e => e.status === 'passed').length})` },
            { key: 'completed_with_failures', label: `Failed (${history.filter(e => e.status === 'completed_with_failures').length})` },
          ].map(f => (
            <button key={f.key} onClick={() => setFilterStatus(f.key)} style={{
              padding: '5px 14px', borderRadius: 6, border: '1px solid var(--border)',
              background: filterStatus === f.key ? 'var(--primary)' : 'var(--bg)',
              color: filterStatus === f.key ? '#fff' : 'var(--text-muted)',
              cursor: 'pointer', fontSize: 12, fontWeight: filterStatus === f.key ? 600 : 400,
            }}>{f.label}</button>
          ))}
        </div>
      )}

      {/* Execution entries */}
      {filtered.length === 0 ? (
        <div style={{
          textAlign: 'center', padding: '48px 20px',
          border: '1px dashed var(--border)', borderRadius: 8, color: 'var(--text-muted)',
        }}>
          <CalendarClock size={42} style={{ marginBottom: 14, opacity: 0.25 }} />
          <p style={{ margin: '0 0 6px', fontSize: 14 }}>
            {history.length === 0 ? 'No executions yet.' : 'No executions match the current filter.'}
          </p>
          <p style={{ margin: 0, fontSize: 12 }}>
            {history.length === 0
              ? 'Run tests from the Automation Suites or Script Execution tab. Results are saved permanently here.'
              : 'Try changing the filter above.'}
          </p>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {filtered.map((entry, idx) => {
            const badge   = statusBadge[entry.status] || statusBadge.error;
            const isOpen  = expandedId === entry.id;
            const pct     = entry.results?.total > 0
              ? Math.round((entry.results.passed / entry.results.total) * 100) : 0;
            const ts      = new Date(entry.startTime);
            const dateStr = ts.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
            const timeStr = ts.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
            const durSec  = ((entry.duration || 0) / 1000).toFixed(1);

            return (
              <div key={entry.id} style={{
                border: `1px solid ${badge.color}30`,
                borderLeft: `4px solid ${badge.color}`,
                borderRadius: 8, overflow: 'hidden',
                background: 'var(--bg-secondary)',
              }}>
                {/* Row header */}
                <div
                  onClick={() => setExpandedId(isOpen ? null : entry.id)}
                  style={{
                    display: 'flex', alignItems: 'center', gap: 12,
                    padding: '12px 16px', cursor: 'pointer',
                    background: isOpen ? 'var(--bg)' : 'transparent',
                  }}
                >
                  {/* Status badge */}
                  <span style={{
                    padding: '3px 9px', borderRadius: 6, fontSize: 11, fontWeight: 600,
                    background: badge.bg, color: badge.color, border: `1px solid ${badge.color}44`,
                    flexShrink: 0,
                  }}>
                    {badge.label}
                  </span>

                  {/* Suite name */}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: 13, color: 'var(--text)', marginBottom: 1,
                      overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {entry.suiteName}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, fontSize: 11, color: 'var(--text-muted)' }}>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        <CalendarClock size={10} /> {dateStr} · {timeStr}
                      </span>
                      <span style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                        <Clock size={10} /> {durSec}s
                      </span>
                    </div>
                  </div>

                  {/* Mini pass/fail */}
                  {entry.results && (
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexShrink: 0 }}>
                      <span style={{ fontSize: 12, color: '#4ade80', fontWeight: 700 }}>
                        {entry.results.passed}✓
                      </span>
                      {entry.results.failed > 0 && (
                        <span style={{ fontSize: 12, color: '#f87171', fontWeight: 700 }}>
                          {entry.results.failed}✗
                        </span>
                      )}
                      {entry.results.skipped > 0 && (
                        <span style={{ fontSize: 12, color: '#f59e0b' }}>
                          {entry.results.skipped}–
                        </span>
                      )}
                      <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        / {entry.results.total}
                      </span>
                    </div>
                  )}

                  {/* Report buttons */}
                  <div style={{ display: 'flex', gap: 6, flexShrink: 0 }} onClick={e => e.stopPropagation()}>
                    {entry.reportUrl && (
                      <a
                        href={entry.reportUrl}
                        target="_blank"
                        rel="noreferrer"
                        style={{
                          display: 'flex', alignItems: 'center', gap: 5,
                          padding: '5px 10px', borderRadius: 5, fontSize: 11, fontWeight: 600,
                          background: entry.allureAvailable ? '#1a237e' : '#1c2027',
                          border: `1px solid ${entry.allureAvailable ? '#3949ab' : '#30363d'}`,
                          color: entry.allureAvailable ? '#90caf9' : '#8b949e',
                          textDecoration: 'none', cursor: 'pointer',
                        }}
                        title={entry.allureAvailable ? 'Open Allure Report' : 'Open Playwright HTML Report'}
                      >
                        <BarChart3 size={11} />
                        {entry.allureAvailable ? 'Allure' : 'PW Report'}
                        <ExternalLink size={9} />
                      </a>
                    )}
                  </div>

                  {/* Expand chevron */}
                  <span style={{ color: 'var(--text-muted)', flexShrink: 0 }}>
                    {isOpen ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
                  </span>
                </div>

                {/* Expanded detail */}
                {isOpen && (
                  <div style={{ borderTop: '1px solid var(--border)', padding: '14px 16px' }}>
                    {/* Pass rate bar */}
                    <div style={{ marginBottom: 14 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-muted)', marginBottom: 5 }}>
                        <span>Pass rate</span>
                        <span style={{ fontWeight: 700, color: pct === 100 ? '#4ade80' : pct >= 70 ? '#f59e0b' : '#f87171' }}>{pct}%</span>
                      </div>
                      <div style={{ height: 6, borderRadius: 3, background: '#1e293b', overflow: 'hidden' }}>
                        <div style={{
                          height: '100%', width: `${pct}%`,
                          background: pct === 100 ? '#4ade80' : pct >= 70 ? '#f59e0b' : '#f87171',
                          transition: 'width .4s',
                        }} />
                      </div>
                    </div>

                    {/* Stats grid */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 8, marginBottom: 14 }}>
                      {[
                        { label: 'Total',   value: entry.results?.total   || 0, color: '#94a3b8' },
                        { label: 'Passed',  value: entry.results?.passed  || 0, color: '#4ade80' },
                        { label: 'Failed',  value: entry.results?.failed  || 0, color: '#f87171' },
                        { label: 'Skipped', value: entry.results?.skipped || 0, color: '#f59e0b' },
                        { label: 'Flaky',   value: entry.results?.flaky   || 0, color: '#c084fc' },
                      ].map(s => (
                        <div key={s.label} style={{
                          textAlign: 'center', padding: '8px 4px',
                          background: 'var(--bg)', borderRadius: 6, border: '1px solid var(--border)',
                        }}>
                          <div style={{ fontSize: 18, fontWeight: 800, color: s.color }}>{s.value}</div>
                          <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>{s.label}</div>
                        </div>
                      ))}
                    </div>

                    {/* Test suites accordion */}
                    {(entry.results?.suites || []).length > 0 && (
                      <div>
                        <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 8, fontWeight: 600 }}>
                          Test Suites ({entry.results.suites.length})
                        </div>
                        {entry.results.suites.map((suite, si) => (
                          <div key={si} style={{
                            marginBottom: 6, border: '1px solid var(--border)', borderRadius: 6, overflow: 'hidden',
                          }}>
                            <div style={{
                              padding: '7px 12px', background: 'var(--bg)',
                              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                              fontSize: 12, fontWeight: 600,
                            }}>
                              <span>{suite.title}</span>
                              <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                                {(suite.tests || []).filter(t => t.status === 'passed').length}/{(suite.tests || []).length} passed
                              </span>
                            </div>
                            <div>
                              {(suite.tests || []).slice(0, 10).map((t, ti) => (
                                <div key={ti} style={{
                                  display: 'flex', alignItems: 'flex-start', gap: 8,
                                  padding: '5px 12px 5px 24px',
                                  borderTop: '1px solid var(--border)',
                                  background: t.status === 'failed' ? 'rgba(239,68,68,0.04)' : 'transparent',
                                }}>
                                  {t.status === 'passed'
                                    ? <CheckCircle2 size={12} style={{ color: '#4ade80', marginTop: 2, flexShrink: 0 }} />
                                    : t.status === 'skipped'
                                      ? <AlertCircle size={12} style={{ color: '#f59e0b', marginTop: 2, flexShrink: 0 }} />
                                      : <XCircle size={12} style={{ color: '#f87171', marginTop: 2, flexShrink: 0 }} />
                                  }
                                  <div style={{ flex: 1, minWidth: 0 }}>
                                    <div style={{ fontSize: 11, color: 'var(--text)', lineHeight: 1.4 }}>{t.title}</div>
                                    {t.error && (
                                      <div style={{
                                        marginTop: 2, padding: '2px 6px',
                                        background: '#3b1111', borderRadius: 3,
                                        fontSize: 10, color: '#f87171', fontFamily: 'monospace',
                                        whiteSpace: 'pre-wrap', wordBreak: 'break-word',
                                      }}>{t.error.slice(0, 200)}</div>
                                    )}
                                  </div>
                                  <span style={{ fontSize: 10, color: 'var(--text-muted)', flexShrink: 0 }}>
                                    {(t.duration / 1000).toFixed(2)}s
                                  </span>
                                </div>
                              ))}
                              {(suite.tests || []).length > 10 && (
                                <div style={{ padding: '5px 24px', fontSize: 11, color: 'var(--text-muted)', borderTop: '1px solid var(--border)' }}>
                                  …and {suite.tests.length - 10} more tests
                                </div>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}

                    {/* Report link */}
                    {entry.reportUrl && (
                      <div style={{ marginTop: 12, paddingTop: 12, borderTop: '1px solid var(--border)', display: 'flex', gap: 8 }}>
                        <a
                          href={entry.reportUrl}
                          target="_blank"
                          rel="noreferrer"
                          style={{
                            display: 'inline-flex', alignItems: 'center', gap: 7,
                            padding: '8px 16px', borderRadius: 6, fontSize: 13, fontWeight: 600,
                            background: entry.allureAvailable ? 'var(--primary)' : '#21262d',
                            border: `1px solid ${entry.allureAvailable ? 'var(--primary)' : '#30363d'}`,
                            color: '#fff', textDecoration: 'none',
                          }}
                        >
                          <BarChart3 size={14} />
                          {entry.allureAvailable ? 'Open Allure Report' : 'Open Playwright Report'}
                          <ExternalLink size={12} />
                        </a>
                        <span style={{ fontSize: 11, color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 4 }}>
                          <History size={11} />
                          Execution ID: <code style={{ fontSize: 10 }}>{entry.id.slice(0, 8)}</code>
                        </span>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

// ─── Suite Card ───────────────────────────────────────────────────────────────

const SET_COLORS = [
  '#3b82f6','#10b981','#f59e0b','#8b5cf6','#ef4444',
  '#06b6d4','#84cc16','#f97316','#ec4899','#6366f1',
];

function SuiteCard({ suite, isExpanded, isExecuting, onToggleScript, onExecute, onDownload, onPushGitHub }) {
  const setColor = SET_COLORS[(suite.setNumber - 1) % SET_COLORS.length];
  const lines    = suite.scriptContent?.split('\n').length || 0;
  const kb       = ((suite.scriptContent?.length || 0) / 1024).toFixed(1);

  return (
    <div style={{
      border: `1px solid ${setColor}40`, borderRadius: 10, overflow: 'hidden',
      background: 'var(--bg-secondary)',
      boxShadow: `0 0 0 1px ${setColor}10`,
      transition: 'box-shadow .2s',
    }}>
      {/* Header stripe */}
      <div style={{
        background: `linear-gradient(135deg, ${setColor}20, ${setColor}08)`,
        borderBottom: `1px solid ${setColor}30`,
        padding: '12px 16px',
        display: 'flex', alignItems: 'center', gap: 10,
      }}>
        {/* Set badge */}
        <div style={{
          minWidth: 44, height: 44, borderRadius: 10, display: 'flex', flexDirection: 'column',
          alignItems: 'center', justifyContent: 'center',
          background: setColor, flexShrink: 0,
        }}>
          <span style={{ fontSize: 9, color: 'rgba(255,255,255,0.8)', lineHeight: 1 }}>SET</span>
          <span style={{ fontSize: 18, fontWeight: 800, color: '#fff', lineHeight: 1.1 }}>{suite.setNumber}</span>
        </div>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 700, fontSize: 13, color: 'var(--text)', lineHeight: 1.3, marginBottom: 2 }}>
            {suite.setName}
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {suite.fileName}
          </div>
        </div>
      </div>

      {/* Body */}
      <div style={{ padding: '12px 16px' }}>
        {/* Stats row */}
        <div style={{ display: 'flex', gap: 16, marginBottom: 10 }}>
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 22, fontWeight: 800, color: setColor }}>{suite.testCount}</div>
            <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>tests</div>
          </div>
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--text)' }}>{lines}</div>
            <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>lines</div>
          </div>
          <div style={{ textAlign: 'center' }}>
            <div style={{ fontSize: 22, fontWeight: 800, color: 'var(--text)' }}>{kb}</div>
            <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>KB</div>
          </div>
          <div style={{ flex: 1 }}>
            {/* Type badges */}
            <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
              {(suite.testTypes || []).map(type => (
                <span key={type} style={{
                  padding: '2px 7px', borderRadius: 10, fontSize: 10,
                  background: (TYPE_COLORS[type] || '#6b7280') + '20',
                  color: TYPE_COLORS[type] || '#6b7280',
                  border: `1px solid ${(TYPE_COLORS[type] || '#6b7280')}30`,
                }}>
                  {type}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Feature groups covered */}
        {suite.groups?.length > 0 && (
          <div style={{ marginBottom: 12 }}>
            <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 4 }}>Feature domains:</div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
              {suite.groups.map((g, i) => (
                <span key={i} style={{
                  padding: '2px 7px', borderRadius: 4, fontSize: 10,
                  background: 'var(--bg)', border: '1px solid var(--border)',
                  color: 'var(--text-muted)',
                }}>
                  {g}
                </span>
              ))}
            </div>
          </div>
        )}

        {/* Action buttons */}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          <button
            onClick={onExecute}
            disabled={isExecuting}
            style={{
              display: 'flex', alignItems: 'center', gap: 5, padding: '6px 12px',
              background: setColor, border: 'none', borderRadius: 6,
              color: '#fff', cursor: isExecuting ? 'not-allowed' : 'pointer',
              fontSize: 12, fontWeight: 600, opacity: isExecuting ? 0.6 : 1,
            }}
          >
            {isExecuting
              ? <><Loader2 size={12} style={{ animation: 'spin 1s linear infinite' }} /> Running…</>
              : <><Play size={12} /> Execute</>
            }
          </button>
          <button
            onClick={onDownload}
            style={{
              display: 'flex', alignItems: 'center', gap: 5, padding: '6px 10px',
              background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 6,
              color: 'var(--text-muted)', cursor: 'pointer', fontSize: 12,
            }}
          >
            <Download size={12} /> Download
          </button>
          <button
            onClick={onToggleScript}
            style={{
              display: 'flex', alignItems: 'center', gap: 5, padding: '6px 10px',
              background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 6,
              color: isExpanded ? 'var(--primary)' : 'var(--text-muted)', cursor: 'pointer', fontSize: 12,
            }}
          >
            <Code2 size={12} /> {isExpanded ? 'Hide' : 'View'}
          </button>
          <button
            onClick={onPushGitHub}
            style={{
              display: 'flex', alignItems: 'center', gap: 5, padding: '6px 10px',
              background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 6,
              color: 'var(--text-muted)', cursor: 'pointer', fontSize: 12, marginLeft: 'auto',
            }}
          >
            <GitBranch size={12} /> GitHub
          </button>
        </div>

        {/* Script preview (expandable) */}
        {isExpanded && suite.scriptContent && (
          <div style={{ marginTop: 12 }}>
            <ScriptViewer content={suite.scriptContent} />
          </div>
        )}
      </div>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

export default function PlaywrightPage() {
  const { state, dispatch } = useAppContext();
  const {
    synthesisResult, crawlResult, schemaResult,
    playwrightScript, playwrightScriptMeta,
    playwrightStatus, playwrightExecutionId,
    playwrightResults, playwrightReportUrl, playwrightLogs,
    frameworkId, frameworkFiles, frameworkStructure, frameworkMeta, frameworkStatus,
    githubToken, githubTokenValid, githubPushStatus, githubPushResult, githubHistory,
    playwrightSuites, playwrightSuitesStatus, playwrightSuiteMeta,
    executionHistory,
  } = state;

  // ── Execution options — persisted to localStorage ──────────────────────────
  const EXEC_OPTS_KEY = 'pw_exec_options_v1';
  const EXEC_DEFAULTS = { baseUrl: '', browser: 'chromium', headless: true, timeout: 30000, workers: 1, retries: 1 };

  const _loadSaved = () => {
    try {
      const raw = localStorage.getItem(EXEC_OPTS_KEY);
      return raw ? { ...EXEC_DEFAULTS, ...JSON.parse(raw) } : EXEC_DEFAULTS;
    } catch (_) { return EXEC_DEFAULTS; }
  };

  const [baseUrl,    setBaseUrl]    = useState(() => _loadSaved().baseUrl);
  const [browser,    setBrowser]    = useState(() => _loadSaved().browser);
  const [headless,   setHeadless]   = useState(() => _loadSaved().headless);
  const [timeout,    setTimeoutVal] = useState(() => _loadSaved().timeout);
  const [workers,    setWorkers]    = useState(() => _loadSaved().workers);
  const [retries,    setRetries]    = useState(() => _loadSaved().retries);
  const [optsSaved,  setOptsSaved]  = useState(false);  // flash indicator

  // Auto-save whenever any option changes
  useEffect(() => {
    try {
      localStorage.setItem(EXEC_OPTS_KEY, JSON.stringify({ baseUrl, browser, headless, timeout, workers, retries }));
      setOptsSaved(true);
      const t = setTimeout(() => setOptsSaved(false), 1800);
      return () => clearTimeout(t);
    } catch (_) {}
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [baseUrl, browser, headless, timeout, workers, retries]);

  const resetExecOptions = () => {
    setBaseUrl(EXEC_DEFAULTS.baseUrl);
    setBrowser(EXEC_DEFAULTS.browser);
    setHeadless(EXEC_DEFAULTS.headless);
    setTimeoutVal(EXEC_DEFAULTS.timeout);
    setWorkers(EXEC_DEFAULTS.workers);
    setRetries(EXEC_DEFAULTS.retries);
    localStorage.removeItem(EXEC_OPTS_KEY);
  };

  const [activeSection, setActiveSection] = useState('generate');
  const [editableScript, setEditableScript] = useState('');
  const [scriptEdited, setScriptEdited] = useState(false);
  const [selectedFile, setSelectedFile] = useState(null);

  // Suite state
  const [selectedSuiteIdx, setSelectedSuiteIdx] = useState(null);
  const [suiteScriptVisible, setSuiteScriptVisible] = useState(null); // set number whose script is expanded
  const [suiteExecutingIdx, setSuiteExecutingIdx] = useState(null);   // set number currently executing
  const [suiteResults, setSuiteResults] = useState({});               // { setNumber: results }

  // GitHub state
  const [ghTokenInput, setGhTokenInput] = useState(githubToken || '');
  const [ghTokenVisible, setGhTokenVisible] = useState(false);
  const [ghValidating, setGhValidating] = useState(false);
  const [ghValidationInfo, setGhValidationInfo] = useState(null);
  const [ghPushFramework, setGhPushFramework] = useState(false);
  const [ghHistoryLoading, setGhHistoryLoading] = useState(false);

  const wsRef = useRef(null);

  // Sync baseUrl from crawlResult on mount — only if no saved URL exists
  useEffect(() => {
    if (crawlResult?.startUrl && !_loadSaved().baseUrl) setBaseUrl(crawlResult.startUrl);
  }, [crawlResult?.startUrl]);

  // Keep editableScript in sync with the generated script
  useEffect(() => {
    if (playwrightScript) {
      setEditableScript(playwrightScript);
      setScriptEdited(false);
    }
  }, [playwrightScript]);

  // Auto-select first file when framework loads
  useEffect(() => {
    if (frameworkFiles?.length && !selectedFile) {
      setSelectedFile(frameworkFiles[0]);
    }
  }, [frameworkFiles]);

  // Load persistent execution history on mount
  useEffect(() => {
    api.listPlaywrightExecutions()
      .then(r => dispatch({ type: 'SET_EXECUTION_HISTORY', payload: r.executions || [] }))
      .catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // WebSocket
  useEffect(() => {
    wsRef.current = connectWebSocket(msg => {
      if (msg.type === 'playwright_log') {
        dispatch({ type: 'ADD_PLAYWRIGHT_LOG', payload: { time: Date.now(), message: msg.message, level: msg.level } });
      } else if (msg.type === 'playwright_complete') {
        dispatch({ type: 'SET_PLAYWRIGHT_RESULTS', payload: { results: msg.results, reportUrl: msg.reportUrl, status: msg.status } });
        // Also update execution history live
        if (msg.executionId) {
          api.listPlaywrightExecutions()
            .then(r => dispatch({ type: 'SET_EXECUTION_HISTORY', payload: r.executions || [] }))
            .catch(() => {});
        }
        setSuiteExecutingIdx(null);
      } else if (msg.type === 'playwright_error') {
        dispatch({ type: 'SET_PLAYWRIGHT_STATUS', payload: 'error' });
        dispatch({ type: 'ADD_PLAYWRIGHT_LOG', payload: { time: Date.now(), message: `ERROR: ${msg.error}`, level: 'error' } });
        setSuiteExecutingIdx(null);
      }
    });
    return () => wsRef.current?.close();
  }, [dispatch]);

  // ── Handlers ──────────────────────────────────────────────────────────────

  const handleGenerate = useCallback(async () => {
    if (!synthesisResult?.scenarios?.length) return;
    dispatch({ type: 'SET_PLAYWRIGHT_STATUS', payload: 'generating' });
    try {
      const result = await api.generatePlaywrightScript(synthesisResult, crawlResult, baseUrl);
      // Directly update both context and local state so execution tab is immediately ready
      dispatch({ type: 'SET_PLAYWRIGHT_SCRIPT', payload: result });
      setEditableScript(result.scriptContent);
      setScriptEdited(false);
      setActiveSection('execute');
    } catch (err) {
      dispatch({ type: 'SET_PLAYWRIGHT_STATUS', payload: 'error' });
      alert(`Script generation failed: ${err.message}`);
    }
  }, [synthesisResult, crawlResult, baseUrl, dispatch]);

  const handleExecute = useCallback(async () => {
    const script = scriptEdited ? editableScript : (playwrightScript || editableScript);
    if (!script?.trim()) return;
    dispatch({ type: 'SET_PLAYWRIGHT_STATUS', payload: 'running' });
    dispatch({ type: 'SET_PLAYWRIGHT_EXECUTION_ID', payload: null });
    dispatch({ type: 'ADD_PLAYWRIGHT_LOG', payload: { time: Date.now(), message: '⏳ Submitting execution request…', level: 'info' } });
    try {
      const result = await api.executePlaywright(script, baseUrl, { browser, headless, timeout, workers, retries });
      dispatch({ type: 'SET_PLAYWRIGHT_EXECUTION_ID', payload: result.executionId });
    } catch (err) {
      dispatch({ type: 'SET_PLAYWRIGHT_STATUS', payload: 'error' });
      dispatch({ type: 'ADD_PLAYWRIGHT_LOG', payload: { time: Date.now(), message: `ERROR: ${err.message}`, level: 'error' } });
    }
  }, [editableScript, playwrightScript, scriptEdited, baseUrl, browser, headless, timeout, workers, retries, dispatch]);

  const handleGenerateFramework = useCallback(async () => {
    dispatch({ type: 'SET_FRAMEWORK_STATUS', payload: 'generating' });
    try {
      const meta = await api.generateFramework(synthesisResult, crawlResult, schemaResult, baseUrl);
      // Fetch full file contents
      const full = await api.getFramework(meta.frameworkId);
      dispatch({ type: 'SET_FRAMEWORK', payload: full });
      setSelectedFile(full.files?.[0] || null);
    } catch (err) {
      dispatch({ type: 'SET_FRAMEWORK_STATUS', payload: 'error' });
      alert(`Framework generation failed: ${err.message}`);
    }
  }, [synthesisResult, crawlResult, schemaResult, baseUrl, dispatch]);

  // ── GitHub handlers ───────────────────────────────────────────────────────

  const handleValidateToken = useCallback(async () => {
    if (!ghTokenInput.trim()) return;
    setGhValidating(true);
    setGhValidationInfo(null);
    dispatch({ type: 'SET_GITHUB_TOKEN', payload: ghTokenInput.trim() });
    try {
      const info = await api.githubValidate(ghTokenInput.trim());
      dispatch({ type: 'SET_GITHUB_TOKEN_VALID', payload: true });
      setGhValidationInfo({ ...info, ok: true });
    } catch (err) {
      dispatch({ type: 'SET_GITHUB_TOKEN_VALID', payload: false });
      setGhValidationInfo({ ok: false, error: err.message });
    }
    setGhValidating(false);
  }, [ghTokenInput, dispatch]);

  const handleGithubPush = useCallback(async () => {
    const script = scriptEdited ? editableScript : (playwrightScript || editableScript);
    if (!script?.trim()) return alert('No script to push. Generate a script first.');
    if (!ghTokenInput.trim()) return alert('Enter your GitHub Personal Access Token first.');
    dispatch({ type: 'SET_GITHUB_PUSH_STATUS', payload: 'pushing' });
    try {
      const result = await api.githubPush({
        token:          ghTokenInput.trim(),
        scriptContent:  script,
        frameworkFiles: ghPushFramework ? frameworkFiles : [],
        baseUrl,
        scenarioCount:  playwrightScriptMeta?.scenarioCount || synthesisResult?.scenarios?.length || 0,
        typeBreakdown:  playwrightScriptMeta?.typeBreakdown || {},
        pushFramework:  ghPushFramework && !!frameworkFiles?.length,
      });
      dispatch({ type: 'SET_GITHUB_PUSH_RESULT', payload: result });
      // Refresh history
      handleLoadHistory();
    } catch (err) {
      dispatch({ type: 'SET_GITHUB_PUSH_STATUS', payload: 'error' });
      dispatch({ type: 'SET_GITHUB_PUSH_RESULT', payload: { error: err.message } });
    }
  }, [ghTokenInput, editableScript, playwrightScript, scriptEdited, frameworkFiles, ghPushFramework,
      baseUrl, playwrightScriptMeta, synthesisResult, dispatch]);

  const handleLoadHistory = useCallback(async () => {
    if (!ghTokenInput.trim()) return;
    setGhHistoryLoading(true);
    try {
      const r = await api.githubHistory(ghTokenInput.trim());
      dispatch({ type: 'SET_GITHUB_HISTORY', payload: r.folders || [] });
    } catch (_) {}
    setGhHistoryLoading(false);
  }, [ghTokenInput, dispatch]);

  // ── Suite generation ──────────────────────────────────────────────────────

  const handleGenerateSuites = useCallback(async () => {
    if (!synthesisResult?.scenarios?.length) return;
    dispatch({ type: 'SET_PLAYWRIGHT_SUITES_STATUS', payload: 'generating' });
    setSelectedSuiteIdx(null);
    setSuiteResults({});
    try {
      const result = await api.generatePlaywrightSuites(synthesisResult, crawlResult, baseUrl);
      dispatch({ type: 'SET_PLAYWRIGHT_SUITES', payload: result });
      setActiveSection('suites');
    } catch (err) {
      dispatch({ type: 'SET_PLAYWRIGHT_SUITES_STATUS', payload: 'error' });
      alert(`Suite generation failed: ${err.message}`);
    }
  }, [synthesisResult, crawlResult, baseUrl, dispatch]);

  const handleExecuteSuite = useCallback(async (suite) => {
    if (!suite?.scriptContent?.trim()) return;
    const setNum = suite.setNumber;
    setSuiteExecutingIdx(setNum);
    dispatch({ type: 'SET_PLAYWRIGHT_STATUS', payload: 'running' });
    dispatch({ type: 'SET_PLAYWRIGHT_EXECUTION_ID', payload: null });
    dispatch({ type: 'ADD_PLAYWRIGHT_LOG', payload: { time: Date.now(), message: `⏳ Executing Suite Set ${setNum}: ${suite.setName}…`, level: 'info' } });
    try {
      const result = await api.executePlaywrightSuite(suite.scriptContent, baseUrl, { browser, headless, timeout, workers, retries }, suite.setName);
      dispatch({ type: 'SET_PLAYWRIGHT_EXECUTION_ID', payload: result.executionId });
    } catch (err) {
      dispatch({ type: 'SET_PLAYWRIGHT_STATUS', payload: 'error' });
      dispatch({ type: 'ADD_PLAYWRIGHT_LOG', payload: { time: Date.now(), message: `ERROR Suite ${setNum}: ${err.message}`, level: 'error' } });
      setSuiteExecutingIdx(null);
    }
  }, [baseUrl, browser, headless, timeout, workers, retries, dispatch]);

  const handleDownloadSuite = (suite) => {
    if (suite?.scriptContent) {
      downloadText(suite.scriptContent, suite.fileName, 'text/javascript');
    }
  };

  const handleRefreshHistory = useCallback(async () => {
    try {
      const r = await api.listPlaywrightExecutions();
      dispatch({ type: 'SET_EXECUTION_HISTORY', payload: r.executions || [] });
    } catch (_) {}
  }, [dispatch]);

  const handleDownloadAllSuites = () => {
    (playwrightSuites || []).forEach((suite, i) => {
      setTimeout(() => downloadText(suite.scriptContent, suite.fileName, 'text/javascript'), i * 300);
    });
  };

  const handleDownloadScript = () => {
    const script = scriptEdited ? editableScript : playwrightScript;
    if (script) downloadText(script, 'playwright-tests.spec.js', 'text/javascript');
  };

  const handleDownloadFramework = () => {
    if (frameworkId) window.open(api.frameworkDownloadUrl(frameworkId), '_blank');
  };

  const openReport = () => {
    if (playwrightReportUrl) window.open(playwrightReportUrl, '_blank');
  };

  // ── Derived ───────────────────────────────────────────────────────────────

  const scenarioCount = synthesisResult?.scenarios?.length || 0;
  const isGenerating = playwrightStatus === 'generating';
  const isGeneratingSuites = playwrightSuitesStatus === 'generating';
  const hasSuites = playwrightSuitesStatus === 'ready' && playwrightSuites?.length > 0;
  const isRunning = playwrightStatus === 'running';
  const hasScript = !!(playwrightScript || editableScript.trim());
  const hasResults = !!playwrightResults;
  const isFrameworkGenerating = frameworkStatus === 'generating';
  const hasFramework = frameworkStatus === 'ready' && frameworkFiles?.length > 0;
  const statusMeta = STATUS_BADGE[playwrightStatus] || STATUS_BADGE.idle;

  const byType = {};
  (synthesisResult?.scenarios || []).forEach(s => {
    const t = s.type || 'General';
    if (!byType[t]) byType[t] = [];
    byType[t].push(s);
  });

  // ── Tabs ──────────────────────────────────────────────────────────────────

  const tabs = [
    { key: 'suites',     label: 'Automation Suites',     icon: <Layers size={14} /> },
    { key: 'generate',   label: 'Single Script',         icon: <Code2 size={14} /> },
    { key: 'execute',    label: 'Script Execution',      icon: <Play size={14} /> },
    { key: 'history',    label: 'Execution History',     icon: <CalendarClock size={14} /> },
    { key: 'framework',  label: 'Framework Repository',  icon: <Package size={14} /> },
    { key: 'github',     label: 'Push to GitHub',        icon: <GitBranch size={14} /> },
  ];

  return (
    <div style={{ padding: '22px 26px', maxWidth: 1140, margin: '0 auto' }}>

      {/* ── Header ── */}
      <div style={{ marginBottom: 22 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 5 }}>
          <FileCode2 size={22} style={{ color: 'var(--primary)' }} />
          <h1 style={{ margin: 0, fontSize: 21, fontWeight: 700 }}>Playwright Test Automation</h1>
          <span style={{
            padding: '3px 10px', borderRadius: 12, fontSize: 11,
            background: statusMeta.bg, color: statusMeta.color,
            border: `1px solid ${statusMeta.color}44`,
          }}>
            {statusMeta.label}
          </span>
        </div>
        <p style={{ margin: 0, color: 'var(--text-muted)', fontSize: 13 }}>
          Convert manual test cases → executable Playwright scripts → run with Allure reporting.
        </p>
      </div>

      {/* ── Pipeline progress bar ── */}
      <div style={{
        display: 'flex', alignItems: 'center', gap: 0,
        background: 'var(--bg-secondary)', border: '1px solid var(--border)',
        borderRadius: 8, padding: '10px 16px', marginBottom: 20,
      }}>
        {[
          { step: 1, label: 'Test Cases',      done: scenarioCount > 0,  desc: `${scenarioCount} scenarios` },
          { step: 2, label: 'Suites Generated', done: hasSuites,         desc: hasSuites ? `${playwrightSuites.length} sets` : (!!playwrightScript ? '1 script' : '') },
          { step: 3, label: 'Tests Executed',  done: hasResults,         desc: hasResults ? `${playwrightResults.passed}/${playwrightResults.total} passed` : '' },
          { step: 4, label: 'Report Ready',    done: !!(hasResults && playwrightReportUrl), desc: '' },
        ].map((item, i, arr) => (
          <div key={i} style={{ display: 'flex', alignItems: 'center', flex: 1 }}>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', flex: 1 }}>
              <div style={{
                width: 28, height: 28, borderRadius: '50%', display: 'flex',
                alignItems: 'center', justifyContent: 'center', fontSize: 12, fontWeight: 700,
                background: item.done ? 'var(--primary)' : 'var(--bg)',
                border: `2px solid ${item.done ? 'var(--primary)' : 'var(--border)'}`,
                color: item.done ? '#fff' : 'var(--text-muted)',
              }}>
                {item.done ? <CheckCircle2 size={14} /> : item.step}
              </div>
              <span style={{ fontSize: 10, color: item.done ? 'var(--text)' : 'var(--text-muted)', marginTop: 4, textAlign: 'center' }}>
                {item.label}
              </span>
              {item.desc && <span style={{ fontSize: 10, color: 'var(--primary)', marginTop: 1 }}>{item.desc}</span>}
            </div>
            {i < arr.length - 1 && (
              <div style={{ width: 30, height: 2, background: item.done ? 'var(--primary)' : 'var(--border)', flexShrink: 0 }} />
            )}
          </div>
        ))}
      </div>

      {/* ── Section tabs ── */}
      <div style={{ display: 'flex', gap: 2, borderBottom: '1px solid var(--border)', marginBottom: 22 }}>
        {tabs.map(tab => (
          <button
            key={tab.key}
            onClick={() => setActiveSection(tab.key)}
            style={{
              display: 'flex', alignItems: 'center', gap: 7, padding: '9px 18px',
              border: 'none', cursor: 'pointer', background: 'transparent', fontSize: 13, fontWeight: 600,
              color: activeSection === tab.key ? 'var(--primary)' : 'var(--text-muted)',
              borderBottom: activeSection === tab.key ? '2px solid var(--primary)' : '2px solid transparent',
              marginBottom: -1, borderRadius: '4px 4px 0 0', transition: 'color .15s',
            }}
          >
            {tab.icon} {tab.label}
            {tab.key === 'suites' && hasSuites && (
              <span style={{
                padding: '1px 6px', borderRadius: 8, fontSize: 10,
                background: 'rgba(59,130,246,0.2)', color: '#60a5fa',
              }}>{playwrightSuites.length}</span>
            )}
            {tab.key === 'history' && executionHistory.length > 0 && (
              <span style={{
                padding: '1px 6px', borderRadius: 8, fontSize: 10,
                background: 'rgba(16,185,129,0.2)', color: '#34d399',
              }}>{executionHistory.length}</span>
            )}
            {tab.key === 'execute' && hasResults && (
              <span style={{
                width: 8, height: 8, borderRadius: '50%', background: playwrightResults.failed > 0 ? '#f87171' : '#4ade80',
              }} />
            )}
          </button>
        ))}
      </div>

      {/* ══════════════════════════════════════════════════════════════════════
          SECTION 0 — Automation Suites (multi-set)
      ══════════════════════════════════════════════════════════════════════ */}
      {activeSection === 'suites' && (
        <div>
          {/* No test cases yet */}
          {scenarioCount === 0 && (
            <div style={{
              display: 'flex', gap: 12, padding: '14px 18px',
              background: 'rgba(59,130,246,0.08)', border: '1px solid rgba(59,130,246,0.25)',
              borderRadius: 8, marginBottom: 20,
            }}>
              <Info size={16} style={{ color: '#60a5fa', flexShrink: 0, marginTop: 1 }} />
              <p style={{ margin: 0, fontSize: 13, color: '#93c5fd' }}>
                No test cases yet. Go to <strong>Test Cases</strong> tab → generate scenarios → come back here to generate automation suites.
              </p>
            </div>
          )}

          {/* Info card */}
          {scenarioCount > 0 && !hasSuites && (
            <div style={{
              background: 'var(--bg-secondary)', border: '1px solid var(--border)',
              borderRadius: 8, padding: '18px 20px', marginBottom: 20,
            }}>
              <div style={{ display: 'flex', gap: 14, alignItems: 'flex-start' }}>
                <FlaskConical size={28} style={{ color: 'var(--primary)', flexShrink: 0, marginTop: 2 }} />
                <div style={{ flex: 1 }}>
                  <h3 style={{ margin: '0 0 6px', fontSize: 15 }}>Automation Suite Generator</h3>
                  <p style={{ margin: '0 0 12px', fontSize: 13, color: 'var(--text-muted)', lineHeight: 1.6 }}>
                    Converts your <strong>{scenarioCount} test scenarios</strong> into multiple independently-executable Playwright suites.
                    Each set contains <strong>~25 logically grouped</strong> tests, organized by feature domain
                    (Auth, Dashboard, Forms, API, Security, etc.) so teams can run only the sets they need.
                  </p>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
                    {[
                      { icon: <Layers size={13} />,       text: 'N sets of ~25 tests each' },
                      { icon: <ListOrdered size={13} />,  text: 'Logically grouped by feature domain' },
                      { icon: <Play size={13} />,         text: 'Each set executes independently' },
                      { icon: <Download size={13} />,     text: 'Download individual .spec.js files' },
                      { icon: <FlaskConical size={13} />, text: 'AI-powered, workable Playwright code' },
                      { icon: <GitBranch size={13} />,    text: 'Push individual sets to GitHub' },
                    ].map((item, i) => (
                      <div key={i} style={{
                        display: 'flex', alignItems: 'center', gap: 7,
                        padding: '6px 10px', borderRadius: 6,
                        background: 'var(--bg)', border: '1px solid var(--border)',
                        fontSize: 11, color: 'var(--text-muted)',
                      }}>
                        <span style={{ color: 'var(--primary)', flexShrink: 0 }}>{item.icon}</span>
                        {item.text}
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Base URL + generate button */}
          <div style={{
            background: 'var(--bg-secondary)', border: '1px solid var(--border)',
            borderRadius: 8, padding: '14px 18px', marginBottom: 18,
          }}>
            <UrlInput
              value={baseUrl}
              onChange={setBaseUrl}
              label="Application Base URL (used in all suite scripts)"
              hint="Each suite uses this as baseURL for page.goto() calls."
            />
          </div>

          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginBottom: 22 }}>
            <button
              className="btn-primary"
              onClick={handleGenerateSuites}
              disabled={isGeneratingSuites || scenarioCount === 0}
              style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '10px 20px', fontSize: 14 }}
            >
              {isGeneratingSuites
                ? <><Loader2 size={16} style={{ animation: 'spin 1s linear infinite' }} /> Generating Suites with Claude AI…</>
                : <><Layers size={16} /> Generate Automation Suites ({scenarioCount} scenarios)</>
              }
            </button>
            {hasSuites && (
              <>
                <button className="btn-secondary" onClick={handleDownloadAllSuites}
                  style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Download size={13} /> Download All Sets
                </button>
                <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                  {playwrightSuites.length} suite sets · {playwrightSuiteMeta?.totalScenarios || scenarioCount} total tests
                </span>
              </>
            )}
          </div>

          {/* Generating spinner */}
          {isGeneratingSuites && (
            <div style={{
              textAlign: 'center', padding: '48px 20px',
              border: '1px dashed var(--border)', borderRadius: 8,
            }}>
              <Loader2 size={36} style={{ color: 'var(--primary)', animation: 'spin 1s linear infinite', marginBottom: 14 }} />
              <p style={{ margin: '0 0 6px', fontSize: 15, fontWeight: 600 }}>Generating Automation Suites…</p>
              <p style={{ margin: 0, fontSize: 12, color: 'var(--text-muted)' }}>
                Claude is analyzing your test cases and writing production-quality Playwright scripts.<br />
                This takes 1–3 minutes depending on the number of scenarios.
              </p>
            </div>
          )}

          {/* Suite cards grid */}
          {hasSuites && (
            <div>
              {/* Summary bar */}
              <div style={{
                display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 20, alignItems: 'center',
              }}>
                <StatCard label="Suite Sets"   value={playwrightSuites.length}                        color="var(--primary)"  icon={<Layers size={13} />} />
                <StatCard label="Total Tests"  value={playwrightSuiteMeta?.totalScenarios || 0}        color="#10b981"         icon={<FlaskConical size={13} />} />
                <StatCard label="Avg / Set"    value={Math.round((playwrightSuiteMeta?.totalScenarios || 0) / playwrightSuites.length)} color="#f59e0b" icon={<ListOrdered size={13} />} />
                <div style={{ marginLeft: 'auto', display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {Object.entries(playwrightSuiteMeta?.typeBreakdown || {}).map(([type, count]) => (
                    <span key={type} style={{
                      padding: '3px 10px', borderRadius: 12, fontSize: 11,
                      background: (TYPE_COLORS[type] || '#6b7280') + '18',
                      color: TYPE_COLORS[type] || '#6b7280',
                      border: `1px solid ${(TYPE_COLORS[type] || '#6b7280')}30`,
                    }}>
                      {type}: {count}
                    </span>
                  ))}
                </div>
              </div>

              {/* Suite cards */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(340px, 1fr))', gap: 16 }}>
                {playwrightSuites.map((suite) => (
                  <SuiteCard
                    key={suite.setNumber}
                    suite={suite}
                    isExpanded={suiteScriptVisible === suite.setNumber}
                    isExecuting={suiteExecutingIdx === suite.setNumber && isRunning}
                    onToggleScript={() => setSuiteScriptVisible(v => v === suite.setNumber ? null : suite.setNumber)}
                    onExecute={() => { handleExecuteSuite(suite); setActiveSection('execute'); }}
                    onDownload={() => handleDownloadSuite(suite)}
                    onPushGitHub={() => {
                      dispatch({ type: 'SET_PLAYWRIGHT_SCRIPT', payload: { scriptContent: suite.scriptContent, scenarioCount: suite.testCount, typeBreakdown: Object.fromEntries(suite.testTypes.map(t => [t, 1])) } });
                      setEditableScript(suite.scriptContent);
                      setActiveSection('github');
                    }}
                  />
                ))}
              </div>

              {/* Execution note */}
              <div style={{
                marginTop: 20, padding: '12px 16px', borderRadius: 8,
                background: 'rgba(59,130,246,0.05)', border: '1px solid rgba(59,130,246,0.2)',
                fontSize: 12, color: 'var(--text-muted)',
              }}>
                <strong style={{ color: 'var(--text)' }}>How to run a specific set:</strong>
                {' '}Click <em>Execute</em> on any card to run that set, or go to{' '}
                <button onClick={() => setActiveSection('execute')} style={{ background: 'none', border: 'none', color: '#60a5fa', cursor: 'pointer', padding: 0, fontSize: 12 }}>
                  Script Execution
                </button>{' '}
                and paste/edit the script manually. Each set is a standalone <code>.spec.js</code> file.
              </div>
            </div>
          )}

          {/* Empty state */}
          {!hasSuites && !isGeneratingSuites && scenarioCount > 0 && (
            <div style={{
              textAlign: 'center', padding: '40px 20px',
              border: '1px dashed var(--border)', borderRadius: 8, color: 'var(--text-muted)',
            }}>
              <Layers size={42} style={{ marginBottom: 14, opacity: 0.3 }} />
              <p style={{ margin: '0 0 6px', fontSize: 14 }}>
                Click <strong>Generate Automation Suites</strong> to create your test sets.
              </p>
              <p style={{ margin: 0, fontSize: 12 }}>
                Each set will contain ~25 logically grouped, executable Playwright tests.
              </p>
            </div>
          )}
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          SECTION 1 — Script Generation
      ══════════════════════════════════════════════════════════════════════ */}
      {activeSection === 'generate' && (
        <div>
          {scenarioCount === 0 && (
            <div style={{
              display: 'flex', gap: 12, padding: '14px 18px',
              background: 'rgba(59,130,246,0.08)', border: '1px solid rgba(59,130,246,0.25)',
              borderRadius: 8, marginBottom: 20,
            }}>
              <Info size={16} style={{ color: '#60a5fa', flexShrink: 0, marginTop: 1 }} />
              <p style={{ margin: 0, fontSize: 13, color: '#93c5fd' }}>
                No test cases yet. Go to <strong>Test Cases</strong> tab → generate scenarios → come back here.
              </p>
            </div>
          )}

          {/* Source test cases summary */}
          {scenarioCount > 0 && (
            <div style={{
              background: 'var(--bg-secondary)', border: '1px solid var(--border)',
              borderRadius: 8, padding: '14px 18px', marginBottom: 18,
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                <Database size={14} style={{ color: 'var(--primary)' }} />
                <span style={{ fontWeight: 600, fontSize: 13 }}>Source: Manual Test Cases</span>
                <span style={{
                  padding: '2px 8px', borderRadius: 10, fontSize: 11,
                  background: 'rgba(59,130,246,0.15)', color: '#60a5fa',
                }}>
                  {scenarioCount} scenarios
                </span>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {Object.entries(byType).map(([type, items]) => (
                  <span key={type} style={{
                    display: 'flex', alignItems: 'center', gap: 5, padding: '3px 10px',
                    borderRadius: 14, fontSize: 11,
                    background: (TYPE_COLORS[type] || '#6b7280') + '18',
                    color: TYPE_COLORS[type] || '#6b7280',
                    border: `1px solid ${(TYPE_COLORS[type] || '#6b7280')}30`,
                  }}>
                    {TYPE_ICONS[type] || <FileCode2 size={11} />}
                    {items.length} {type}
                  </span>
                ))}
              </div>
              {/* First few test case titles */}
              <div style={{ marginTop: 10, display: 'flex', flexDirection: 'column', gap: 3 }}>
                {(synthesisResult?.scenarios || []).slice(0, 4).map(s => (
                  <div key={s.id} style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 11, color: 'var(--text-muted)' }}>
                    <ArrowRight size={10} style={{ flexShrink: 0 }} />
                    <span style={{
                      padding: '1px 6px', borderRadius: 8, fontSize: 10,
                      background: (TYPE_COLORS[s.type] || '#6b7280') + '18',
                      color: TYPE_COLORS[s.type] || '#6b7280',
                    }}>{s.type}</span>
                    {s.title}
                  </div>
                ))}
                {scenarioCount > 4 && (
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', paddingLeft: 17 }}>
                    …and {scenarioCount - 4} more
                  </div>
                )}
              </div>
            </div>
          )}

          {/* Base URL */}
          <div style={{
            background: 'var(--bg-secondary)', border: '1px solid var(--border)',
            borderRadius: 8, padding: '14px 18px', marginBottom: 18,
          }}>
            <UrlInput
              value={baseUrl}
              onChange={setBaseUrl}
              label="Application Base URL"
              hint="Used as baseURL in playwright.config.js and for page.goto() calls. Paste or type the URL directly."
            />
          </div>

          {/* Action row */}
          <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', marginBottom: 20 }}>
            <button
              className="btn-primary"
              onClick={handleGenerate}
              disabled={isGenerating || scenarioCount === 0}
              style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '9px 18px' }}
            >
              {isGenerating
                ? <><Loader2 size={15} style={{ animation: 'spin 1s linear infinite' }} /> Generating with Claude AI…</>
                : <><Zap size={15} /> Generate Playwright Scripts from Test Cases</>
              }
            </button>
            {playwrightScript && (
              <>
                <button className="btn-secondary" onClick={handleDownloadScript}
                  style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Download size={13} /> Download .spec.js
                </button>
                <button className="btn-secondary" onClick={() => setActiveSection('execute')}
                  style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Play size={13} /> Execute Tests <ArrowRight size={12} />
                </button>
              </>
            )}
          </div>

          {/* Generated script */}
          {playwrightScript && (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 10 }}>
                <CheckCircle2 size={15} style={{ color: '#4ade80' }} />
                <h3 style={{ margin: 0, fontSize: 14 }}>Generated Script</h3>
                <span style={{ fontSize: 11, color: 'var(--text-muted)', marginLeft: 'auto' }}>
                  {playwrightScript.split('\n').length} lines · {(playwrightScript.length / 1024).toFixed(1)} KB
                </span>
              </div>
              <ScriptViewer content={playwrightScript} />

              {/* Quick GitHub Push Banner */}
              <div style={{
                marginTop: 14, padding: '12px 16px', borderRadius: 8,
                background: 'rgba(36,41,47,0.8)',
                border: `1px solid ${githubPushStatus === 'success' ? '#238636' : '#30363d'}`,
                display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap',
              }}>
                <GitBranch size={18} color={githubPushStatus === 'success' ? '#4ade80' : '#8b949e'} />
                {githubPushStatus === 'success' && githubPushResult && !githubPushResult.error ? (
                  <>
                    <span style={{ fontSize: 13, color: '#4ade80', flex: 1 }}>
                      ✓ Pushed to <strong>sunilbhushan/TD-Bank-US</strong> → <code style={{ fontSize: 11 }}>{githubPushResult.folderName}</code>
                    </span>
                    <a href={githubPushResult.githubUrl} target="_blank" rel="noreferrer"
                      style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, color: '#58a6ff', textDecoration: 'none' }}>
                      View on GitHub <ExternalLink size={11} />
                    </a>
                    <button className="btn-secondary btn-sm" onClick={() => setActiveSection('github')}
                      style={{ fontSize: 11, display: 'flex', alignItems: 'center', gap: 4 }}>
                      <History size={11} /> History
                    </button>
                  </>
                ) : githubPushStatus === 'pushing' ? (
                  <span style={{ fontSize: 13, color: '#f0a500', flex: 1, display: 'flex', alignItems: 'center', gap: 7 }}>
                    <Loader2 size={13} style={{ animation: 'spin 1s linear infinite' }} /> Pushing to GitHub…
                  </span>
                ) : (
                  <>
                    <span style={{ fontSize: 12, color: '#8b949e', flex: 1 }}>
                      Push this script to <strong style={{ color: '#e6edf3' }}>sunilbhushan/TD-Bank-US</strong> with a timestamped folder
                    </span>
                    {githubTokenValid ? (
                      <button
                        style={{
                          display: 'flex', alignItems: 'center', gap: 6, padding: '6px 14px',
                          background: '#238636', border: '1px solid #2ea043', borderRadius: 6,
                          color: '#fff', cursor: 'pointer', fontSize: 12, fontWeight: 600,
                        }}
                        onClick={handleGithubPush}
                      >
                        <Upload size={13} /> Push to GitHub
                      </button>
                    ) : (
                      <button
                        style={{
                          display: 'flex', alignItems: 'center', gap: 6, padding: '6px 14px',
                          background: 'transparent', border: '1px solid #30363d', borderRadius: 6,
                          color: '#58a6ff', cursor: 'pointer', fontSize: 12,
                        }}
                        onClick={() => setActiveSection('github')}
                      >
                        <Lock size={12} /> Set up GitHub Token <ArrowRight size={11} />
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          SECTION 2 — Script Execution
      ══════════════════════════════════════════════════════════════════════ */}
      {activeSection === 'execute' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 320px', gap: 20, alignItems: 'start' }}>

          {/* Left column */}
          <div>
            {!hasScript && (
              <div style={{
                display: 'flex', gap: 10, padding: '13px 16px',
                background: 'rgba(245,158,11,0.08)', border: '1px solid rgba(245,158,11,0.25)',
                borderRadius: 8, marginBottom: 16,
              }}>
                <AlertCircle size={15} style={{ color: '#f59e0b', flexShrink: 0, marginTop: 1 }} />
                <span style={{ fontSize: 13, color: '#fcd34d' }}>
                  No script yet.{' '}
                  <button onClick={() => setActiveSection('generate')}
                    style={{ background: 'none', border: 'none', color: '#f59e0b', cursor: 'pointer', padding: 0, fontWeight: 700 }}>
                    Generate one first
                  </button>{' '}or paste your own below.
                </span>
              </div>
            )}

            {/* Script textarea */}
            <div style={{
              background: 'var(--bg-secondary)', border: '1px solid var(--border)',
              borderRadius: 8, padding: '14px 16px', marginBottom: 14,
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                <FileCode2 size={14} style={{ color: 'var(--primary)' }} />
                <span style={{ fontWeight: 600, fontSize: 13 }}>Test Script</span>
                {scriptEdited && (
                  <span style={{
                    fontSize: 10, padding: '1px 6px', borderRadius: 8,
                    background: '#f59e0b20', color: '#f59e0b', border: '1px solid #f59e0b44',
                  }}>Modified</span>
                )}
                <div style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
                  {playwrightScript && scriptEdited && (
                    <button className="btn-secondary btn-sm"
                      onClick={() => { setEditableScript(playwrightScript); setScriptEdited(false); }}
                      style={{ fontSize: 11, display: 'flex', alignItems: 'center', gap: 4 }}>
                      <RefreshCw size={11} /> Reset
                    </button>
                  )}
                  <button className="btn-secondary btn-sm" onClick={handleDownloadScript}
                    style={{ fontSize: 11, display: 'flex', alignItems: 'center', gap: 4 }}>
                    <Download size={11} /> Download
                  </button>
                </div>
              </div>
              <textarea
                value={editableScript}
                onChange={e => { setEditableScript(e.target.value); setScriptEdited(true); }}
                onPaste={e => {
                  // Ensure paste works reliably as plain text
                  e.stopPropagation();
                }}
                placeholder="Paste a Playwright .spec.js here, or generate one from the Script Generation tab…"
                style={{
                  width: '100%', minHeight: 260, fontFamily: 'monospace', fontSize: 12,
                  padding: '10px 12px', borderRadius: 6,
                  border: '1px solid var(--border)', background: '#0d1117',
                  color: '#e6edf3', resize: 'vertical', boxSizing: 'border-box', lineHeight: 1.6,
                }}
              />
            </div>

            {/* Run button */}
            <button
              className="btn-primary"
              onClick={handleExecute}
              disabled={isRunning || !editableScript.trim()}
              style={{
                display: 'flex', alignItems: 'center', gap: 8,
                width: '100%', justifyContent: 'center', padding: '12px', fontSize: 14, marginBottom: 16,
              }}
            >
              {isRunning
                ? <><Loader2 size={16} style={{ animation: 'spin 1s linear infinite' }} /> Running Playwright Tests…</>
                : <><Play size={16} /> Run Playwright Tests</>
              }
            </button>

            {/* Execution log */}
            <ExecLog logs={playwrightLogs} />

            {/* Results */}
            {hasResults && (
              <div style={{ marginTop: 20 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                  <BarChart3 size={15} style={{ color: 'var(--primary)' }} />
                  <h3 style={{ margin: 0, fontSize: 14 }}>Test Results</h3>
                  {playwrightResults.failed === 0
                    ? <CheckCircle2 size={14} style={{ color: '#4ade80', marginLeft: 'auto' }} />
                    : <XCircle size={14} style={{ color: '#f87171', marginLeft: 'auto' }} />
                  }
                </div>
                <ResultsPanel results={playwrightResults} />
              </div>
            )}
          </div>

          {/* Right column — options + report */}
          <div style={{ position: 'sticky', top: 20, display: 'flex', flexDirection: 'column', gap: 14 }}>

            {/* Execution options */}
            <div style={{
              background: 'var(--bg-secondary)', border: '1px solid var(--border)', borderRadius: 8, padding: '14px 16px',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 12 }}>
                <Settings2 size={13} style={{ color: 'var(--primary)' }} />
                <span style={{ fontWeight: 600, fontSize: 13 }}>Execution Options</span>
                {/* Saved flash indicator */}
                {optsSaved && (
                  <span style={{
                    fontSize: 10, padding: '2px 8px', borderRadius: 10,
                    background: 'rgba(16,185,129,0.15)', color: '#34d399',
                    border: '1px solid rgba(16,185,129,0.3)',
                    display: 'flex', alignItems: 'center', gap: 3,
                    animation: 'fadeIn 0.2s ease-in',
                  }}>
                    ✓ Saved
                  </span>
                )}
                {/* Reset button */}
                <button
                  onClick={resetExecOptions}
                  title="Reset to defaults"
                  style={{
                    marginLeft: 'auto', fontSize: 10, padding: '2px 8px', borderRadius: 8,
                    border: '1px solid var(--border)', background: 'transparent',
                    color: 'var(--text-muted)', cursor: 'pointer',
                    display: 'flex', alignItems: 'center', gap: 3,
                  }}
                >
                  <RotateCcw size={9} /> Reset
                </button>
              </div>
              {/* Saved info hint */}
              <div style={{
                fontSize: 10, color: 'var(--text-muted)', marginBottom: 10,
                display: 'flex', alignItems: 'center', gap: 4,
              }}>
                <Info size={9} />
                Settings are auto-saved to your browser and restored on next visit.
              </div>

              <UrlInput
                value={baseUrl}
                onChange={setBaseUrl}
                label="Base URL"
                placeholder="https://your-app.com"
              />

              {[
                {
                  label: 'Browser', value: browser, onChange: e => setBrowser(e.target.value),
                  options: [['chromium', 'Chromium (Chrome)'], ['firefox', 'Firefox'], ['webkit', 'WebKit (Safari)']],
                },
                {
                  label: 'Timeout (ms)', value: timeout, onChange: e => setTimeoutVal(Number(e.target.value)),
                  options: [[15000, '15 000 ms'], [30000, '30 000 ms'], [60000, '60 000 ms'], [90000, '90 000 ms']],
                },
                {
                  label: 'Retries on failure', value: retries, onChange: e => setRetries(Number(e.target.value)),
                  options: [[0, '0 (no retry)'], [1, '1 retry'], [2, '2 retries']],
                },
              ].map(({ label, value, onChange, options }) => (
                <div key={label} style={{ marginTop: 10 }}>
                  <label style={{ fontSize: 11, color: 'var(--text-muted)', display: 'block', marginBottom: 4 }}>{label}</label>
                  <select value={value} onChange={onChange} style={{
                    width: '100%', padding: '7px 9px', borderRadius: 5,
                    border: '1px solid var(--border)',
                    background: '#1e293b', color: '#e2e8f0', fontSize: 12,
                    WebkitAppearance: 'menulist',
                  }}>
                    {options.map(([v, l]) => (
                      <option key={v} value={v} style={{ background: '#1e293b', color: '#e2e8f0' }}>{l}</option>
                    ))}
                  </select>
                </div>
              ))}

              {/* Workers — dedicated section with speed guide */}
              <div style={{ marginTop: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 4 }}>
                  <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    Parallel Workers
                  </label>
                  {workers > 1 && (
                    <span style={{
                      fontSize: 10, padding: '1px 7px', borderRadius: 8,
                      background: 'rgba(16,185,129,0.15)', color: '#34d399',
                      border: '1px solid rgba(16,185,129,0.3)',
                    }}>
                      ~{workers}× faster
                    </span>
                  )}
                </div>
                <select
                  value={workers}
                  onChange={e => setWorkers(Number(e.target.value))}
                  style={{
                    width: '100%', padding: '7px 9px', borderRadius: 5,
                    border: `1px solid ${workers > 1 ? 'rgba(16,185,129,0.5)' : 'var(--border)'}`,
                    background: '#1e293b', color: '#e2e8f0', fontSize: 12,
                    WebkitAppearance: 'menulist',
                  }}
                >
                  {[
                    [1,  '1 worker  — Sequential (safe, slow)'],
                    [2,  '2 workers — 2× parallel (recommended)'],
                    [4,  '4 workers — 4× parallel (fast)'],
                    [6,  '6 workers — 6× parallel (very fast)'],
                    [8,  '8 workers — 8× parallel (maximum speed)'],
                  ].map(([v, l]) => (
                    <option key={v} value={v} style={{ background: '#1e293b', color: '#e2e8f0' }}>{l}</option>
                  ))}
                </select>
                {workers > 1 && (
                  <p style={{ margin: '5px 0 0', fontSize: 10, color: '#34d399', lineHeight: 1.4 }}>
                    fullyParallel mode enabled — tests run concurrently across {workers} browser instances.
                    Ensure tests are independent (no shared state).
                  </p>
                )}
                {workers === 1 && (
                  <p style={{ margin: '5px 0 0', fontSize: 10, color: 'var(--text-muted)', lineHeight: 1.4 }}>
                    Increase workers to run tests in parallel and dramatically reduce execution time.
                  </p>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 12 }}>
                <label style={{ fontSize: 11, color: 'var(--text-muted)' }}>Headless</label>
                <button onClick={() => setHeadless(h => !h)} style={{
                  width: 38, height: 20, borderRadius: 10, border: 'none',
                  cursor: 'pointer', background: headless ? 'var(--primary)' : '#374151', position: 'relative',
                }}>
                  <span style={{
                    position: 'absolute', top: 2, width: 16, height: 16,
                    borderRadius: '50%', background: '#fff', transition: 'left .2s',
                    left: headless ? 19 : 2,
                  }} />
                </button>
              </div>
            </div>

            {/* Report panel */}
            <div style={{
              background: 'var(--bg-secondary)', border: '1px solid var(--border)', borderRadius: 8, padding: '14px 16px',
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 12 }}>
                <BarChart3 size={13} style={{ color: 'var(--primary)' }} />
                <span style={{ fontWeight: 600, fontSize: 13 }}>Test Report</span>
              </div>

              {isRunning && (
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, color: '#facc15', fontSize: 13 }}>
                  <Loader2 size={14} style={{ animation: 'spin 1s linear infinite' }} />
                  Tests are running…
                </div>
              )}
              {!isRunning && !hasResults && (
                <p style={{ margin: 0, fontSize: 12, color: 'var(--text-muted)' }}>
                  Run the tests to generate an Allure / Playwright HTML report.
                </p>
              )}
              {hasResults && playwrightReportUrl && (
                <div>
                  <div style={{
                    display: 'flex', alignItems: 'center', gap: 6, padding: '7px 10px', borderRadius: 6,
                    background: playwrightResults.failed === 0 ? '#14301c' : '#3b1111', marginBottom: 10,
                  }}>
                    {playwrightResults.failed === 0
                      ? <CheckCircle2 size={13} style={{ color: '#4ade80' }} />
                      : <AlertTriangle size={13} style={{ color: '#f87171' }} />
                    }
                    <span style={{ fontSize: 12, color: playwrightResults.failed === 0 ? '#4ade80' : '#f87171' }}>
                      {playwrightResults.failed === 0
                        ? `All ${playwrightResults.passed} tests passed`
                        : `${playwrightResults.failed} of ${playwrightResults.total} failed`
                      }
                    </span>
                  </div>
                  <button className="btn-primary" onClick={openReport} style={{
                    width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 7,
                  }}>
                    <BarChart3 size={13} />
                    {playwrightReportUrl.includes('/report/') ? 'Open Allure Report' : 'Open Playwright Report'}
                    <ExternalLink size={12} />
                  </button>
                  <p style={{ margin: '6px 0 0', fontSize: 10, color: 'var(--text-muted)', textAlign: 'center' }}>
                    {playwrightReportUrl.includes('/report/') ? 'Allure interactive HTML report' : 'Playwright built-in HTML report'}
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          SECTION — Execution History
      ══════════════════════════════════════════════════════════════════════ */}
      {activeSection === 'history' && (
        <ExecutionHistorySection
          history={executionHistory}
          onRefresh={handleRefreshHistory}
          onRerun={(entry) => {
            setActiveSection('execute');
          }}
        />
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          SECTION 3 — Framework Repository
      ══════════════════════════════════════════════════════════════════════ */}
      {activeSection === 'framework' && (
        <div>
          {/* Description */}
          <div style={{
            background: 'var(--bg-secondary)', border: '1px solid var(--border)',
            borderRadius: 8, padding: '14px 18px', marginBottom: 18,
          }}>
            <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
              <Package size={20} style={{ color: 'var(--primary)', flexShrink: 0, marginTop: 2 }} />
              <div style={{ flex: 1 }}>
                <h3 style={{ margin: '0 0 6px', fontSize: 14 }}>Playwright Automation Framework</h3>
                <p style={{ margin: 0, fontSize: 12, color: 'var(--text-muted)', lineHeight: 1.6 }}>
                  Generates a production-ready Playwright framework: Page Object Models per discovered page, typed test
                  specs per category (UI, API, Security, Negative, Accessibility), fixtures, utilities, and config —
                  all pre-wired for Allure reporting. Download as a ZIP and run immediately.
                </p>
              </div>
            </div>

            {/* What's included */}
            <div style={{
              display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginTop: 14,
            }}>
              {[
                { icon: <FileCode2 size={13} />, text: 'playwright.config.js (Allure + HTML reporter)' },
                { icon: <FolderOpen size={13} />, text: 'pages/ — Page Object Models per page' },
                { icon: <FileCode2 size={13} />, text: 'tests/ — spec files per test type' },
                { icon: <Settings2 size={13} />, text: 'utils/ — helpers & custom assertions' },
                { icon: <Database size={13} />, text: 'test-data/data.json — test data' },
                { icon: <Package size={13} />, text: 'package.json + README + .env.example' },
              ].map((item, i) => (
                <div key={i} style={{
                  display: 'flex', alignItems: 'center', gap: 7,
                  padding: '6px 10px', borderRadius: 6,
                  background: 'var(--bg)', border: '1px solid var(--border)',
                  fontSize: 11, color: 'var(--text-muted)',
                }}>
                  <span style={{ color: 'var(--primary)', flexShrink: 0 }}>{item.icon}</span>
                  {item.text}
                </div>
              ))}
            </div>
          </div>

          {/* Base URL + generate button */}
          <div style={{
            background: 'var(--bg-secondary)', border: '1px solid var(--border)',
            borderRadius: 8, padding: '14px 18px', marginBottom: 18,
          }}>
            <UrlInput
              value={baseUrl}
              onChange={setBaseUrl}
              label="Application Base URL (used in playwright.config.js)"
              hint="Paste the URL of your application. This becomes the baseURL for all tests."
            />
          </div>

          <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginBottom: 22 }}>
            <button
              className="btn-primary"
              onClick={handleGenerateFramework}
              disabled={isFrameworkGenerating}
              style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '9px 18px' }}
            >
              {isFrameworkGenerating
                ? <><Loader2 size={15} style={{ animation: 'spin 1s linear infinite' }} /> Generating Framework…</>
                : <><Package size={15} /> Generate Playwright Framework</>
              }
            </button>
            {hasFramework && (
              <button
                className="btn-secondary"
                onClick={handleDownloadFramework}
                style={{ display: 'flex', alignItems: 'center', gap: 7, padding: '9px 16px' }}
              >
                <Download size={14} /> Download ZIP
              </button>
            )}
            {hasFramework && frameworkMeta && (
              <div style={{ display: 'flex', gap: 10, marginLeft: 4 }}>
                <StatCard label="Files"     value={frameworkMeta.totalFiles} color="var(--primary)" icon={<File size={13} />} />
                <StatCard label="Pages"     value={frameworkMeta.pages}      color="#f59e0b"         icon={<FolderOpen size={13} />} />
                <StatCard label="Scenarios" value={frameworkMeta.scenarios}  color="#10b981"         icon={<CheckCircle2 size={13} />} />
              </div>
            )}
          </div>

          {/* File tree + viewer */}
          {hasFramework && (
            <div style={{ display: 'grid', gridTemplateColumns: '260px 1fr', gap: 14 }}>
              <div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <FolderOpen size={12} /> Framework Files
                </div>
                <FileTree
                  structure={frameworkStructure}
                  files={frameworkFiles}
                  selectedPath={selectedFile?.path}
                  onSelect={setSelectedFile}
                />
                <button
                  onClick={handleDownloadFramework}
                  className="btn-secondary"
                  style={{
                    width: '100%', marginTop: 10, display: 'flex',
                    alignItems: 'center', justifyContent: 'center', gap: 7, fontSize: 12,
                  }}
                >
                  <Download size={13} /> Download ZIP
                </button>
              </div>
              <div>
                <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <FileCode2 size={12} />
                  {selectedFile ? selectedFile.path : 'File Viewer'}
                </div>
                <FileViewer file={selectedFile} />
              </div>
            </div>
          )}

          {!hasFramework && !isFrameworkGenerating && (
            <div style={{
              textAlign: 'center', padding: '40px 20px',
              border: '1px dashed var(--border)', borderRadius: 8, color: 'var(--text-muted)',
            }}>
              <Package size={40} style={{ marginBottom: 12, opacity: 0.3 }} />
              <p style={{ margin: 0, fontSize: 14 }}>Click <strong>Generate Playwright Framework</strong> to scaffold the full project.</p>
              <p style={{ margin: '6px 0 0', fontSize: 12 }}>It will be saved here and available as a ZIP download.</p>
            </div>
          )}
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════
          SECTION 4 — Push to GitHub
      ══════════════════════════════════════════════════════════════════════ */}
      {activeSection === 'github' && (
        <div>

          {/* Repo info banner */}
          <div style={{
            display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px', marginBottom: 20,
            background: 'rgba(36,41,47,0.9)', border: '1px solid #30363d', borderRadius: 8,
          }}>
            <GitBranch size={22} color="#e6edf3" />
            <div style={{ flex: 1 }}>
              <div style={{ fontWeight: 700, fontSize: 14, color: '#e6edf3' }}>sunilbhushan / TD-Bank-US</div>
              <div style={{ fontSize: 11, color: '#8b949e' }}>
                Each push creates a new timestamped folder: <code style={{ color: '#58a6ff' }}>playwright-scripts/YYYY-MM-DD_HH-MM-SS_Type/</code>
              </div>
            </div>
            <a href="https://github.com/sunilbhushan/TD-Bank-US" target="_blank" rel="noreferrer"
              style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 12, color: '#58a6ff', textDecoration: 'none', flexShrink: 0 }}>
              Open Repo <ExternalLink size={11} />
            </a>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 300px', gap: 20, alignItems: 'start' }}>

            {/* Left: Token + Push config */}
            <div>
              {/* Token card */}
              <div style={{
                background: 'var(--bg-secondary)', border: '1px solid var(--border)',
                borderRadius: 8, padding: '16px 18px', marginBottom: 16,
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 12 }}>
                  <Lock size={14} color="var(--primary)" />
                  <span style={{ fontWeight: 600, fontSize: 13 }}>GitHub Personal Access Token</span>
                  {githubTokenValid && (
                    <span style={{
                      marginLeft: 'auto', fontSize: 10, padding: '2px 8px', borderRadius: 8,
                      background: '#14301c', color: '#4ade80', border: '1px solid #238636',
                    }}>✓ Authenticated</span>
                  )}
                </div>

                <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
                  <div style={{ flex: 1, position: 'relative' }}>
                    <input
                      type={ghTokenVisible ? 'text' : 'password'}
                      value={ghTokenInput}
                      onChange={e => setGhTokenInput(e.target.value)}
                      onKeyDown={e => e.key === 'Enter' && handleValidateToken()}
                      placeholder="ghp_xxxxxxxxxxxxxxxxxxxx"
                      style={{
                        width: '100%', padding: '8px 36px 8px 10px', borderRadius: 6,
                        border: '1px solid var(--border)', background: 'var(--bg)',
                        color: 'var(--text)', fontSize: 13, fontFamily: 'monospace', boxSizing: 'border-box',
                      }}
                    />
                    <button onClick={() => setGhTokenVisible(v => !v)} style={{
                      position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)',
                      background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)',
                    }}>
                      {ghTokenVisible ? <EyeOff size={14} /> : <Eye size={14} />}
                    </button>
                  </div>
                  <button
                    onClick={handleValidateToken}
                    disabled={ghValidating || !ghTokenInput.trim()}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 6, padding: '8px 14px',
                      background: 'var(--primary)', border: 'none', borderRadius: 6,
                      color: '#fff', cursor: 'pointer', fontSize: 12, fontWeight: 600, flexShrink: 0,
                    }}
                  >
                    {ghValidating
                      ? <><Loader2 size={13} style={{ animation: 'spin 1s linear infinite' }} /> Validating…</>
                      : 'Validate'
                    }
                  </button>
                </div>

                {/* Validation result */}
                {ghValidationInfo && (
                  <div style={{
                    padding: '8px 12px', borderRadius: 6, fontSize: 12,
                    background: ghValidationInfo.ok ? '#14301c' : '#3b1111',
                    border: `1px solid ${ghValidationInfo.ok ? '#238636' : '#ef4444'}`,
                    color: ghValidationInfo.ok ? '#4ade80' : '#f87171',
                  }}>
                    {ghValidationInfo.ok ? (
                      <span>
                        ✓ Connected to <strong>{ghValidationInfo.repoFullName}</strong> · Branch: <code>{ghValidationInfo.branch}</code>
                        {ghValidationInfo.permissions?.push ? ' · Push enabled ✓' : ''}
                      </span>
                    ) : (
                      <span>✗ {ghValidationInfo.error}</span>
                    )}
                  </div>
                )}

                <div style={{ marginTop: 10, fontSize: 11, color: 'var(--text-muted)', lineHeight: 1.5 }}>
                  Token needs <code>repo</code> scope (Contents: read &amp; write).
                  Create one at <strong>GitHub → Settings → Developer settings → Personal access tokens</strong>.
                </div>
              </div>

              {/* Push options */}
              <div style={{
                background: 'var(--bg-secondary)', border: '1px solid var(--border)',
                borderRadius: 8, padding: '16px 18px', marginBottom: 16,
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 7, marginBottom: 14 }}>
                  <GitBranch size={14} color="var(--primary)" />
                  <span style={{ fontWeight: 600, fontSize: 13 }}>Push Configuration</span>
                </div>

                {/* What will be pushed */}
                <div style={{ marginBottom: 14 }}>
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 8 }}>Files to push:</div>
                  {[
                    { icon: <FileCode2 size={12} />, label: 'tests/generated.spec.js', desc: 'Main Playwright spec file', always: true },
                    { icon: <File size={12} />,      label: 'README.md',               desc: 'Auto-generated metadata', always: true },
                  ].map(item => (
                    <div key={item.label} style={{
                      display: 'flex', alignItems: 'center', gap: 8, marginBottom: 6,
                      fontSize: 12, color: 'var(--text)',
                    }}>
                      <CheckSquare size={14} color="#4ade80" />
                      <span style={{ color: 'var(--primary)', flexShrink: 0 }}>{item.icon}</span>
                      <code style={{ fontSize: 11 }}>{item.label}</code>
                      <span style={{ color: 'var(--text-muted)', fontSize: 11 }}>— {item.desc}</span>
                    </div>
                  ))}
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12, color: 'var(--text)', cursor: 'pointer' }}
                    onClick={() => setGhPushFramework(v => !v)}>
                    {ghPushFramework
                      ? <CheckSquare size={14} color="#4ade80" />
                      : <Square size={14} color="var(--text-muted)" />
                    }
                    <span style={{ color: 'var(--primary)', flexShrink: 0 }}><Package size={12} /></span>
                    <code style={{ fontSize: 11 }}>framework/**</code>
                    <span style={{ color: 'var(--text-muted)', fontSize: 11 }}>
                      — Full POM framework ({frameworkFiles?.length || 0} files){!frameworkFiles?.length ? ' — generate framework first' : ''}
                    </span>
                  </div>
                </div>

                {/* Folder preview */}
                {(playwrightScriptMeta || synthesisResult) && (
                  <div style={{
                    padding: '8px 12px', background: 'var(--bg)', borderRadius: 6,
                    border: '1px solid var(--border)', fontFamily: 'monospace', fontSize: 11, marginBottom: 14,
                  }}>
                    <div style={{ color: 'var(--text-muted)', marginBottom: 4 }}>Target folder (preview):</div>
                    <div style={{ color: '#58a6ff' }}>
                      playwright-scripts/{new Date().toISOString().slice(0, 10)}_{new Date().toTimeString().slice(0, 8).replace(/:/g, '-')}_{Object.keys(playwrightScriptMeta?.typeBreakdown || {}).join('_') || 'Scripts'}/
                    </div>
                  </div>
                )}

                {/* Push button */}
                <button
                  onClick={handleGithubPush}
                  disabled={githubPushStatus === 'pushing' || !playwrightScript || !ghTokenInput.trim()}
                  style={{
                    width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center',
                    gap: 8, padding: '11px', borderRadius: 6, fontSize: 14, fontWeight: 600, cursor: 'pointer',
                    background: (!playwrightScript || !ghTokenInput.trim()) ? '#1c2128' : '#238636',
                    border: `1px solid ${(!playwrightScript || !ghTokenInput.trim()) ? '#30363d' : '#2ea043'}`,
                    color: (!playwrightScript || !ghTokenInput.trim()) ? '#8b949e' : '#fff',
                  }}
                >
                  {githubPushStatus === 'pushing'
                    ? <><Loader2 size={15} style={{ animation: 'spin 1s linear infinite' }} /> Pushing to GitHub…</>
                    : <><Upload size={15} /> Push Scripts to GitHub</>
                  }
                </button>

                {!playwrightScript && (
                  <div style={{ marginTop: 8, fontSize: 11, color: 'var(--text-muted)', textAlign: 'center' }}>
                    Generate a Playwright script first in the <button
                      onClick={() => setActiveSection('generate')}
                      style={{ background: 'none', border: 'none', color: '#58a6ff', cursor: 'pointer', padding: 0, fontSize: 11 }}>
                      Script Generation
                    </button> tab
                  </div>
                )}
              </div>

              {/* Push result */}
              {githubPushResult && (
                <div style={{
                  padding: '14px 16px', borderRadius: 8,
                  background: githubPushResult.error ? '#3b1111' : '#14301c',
                  border: `1px solid ${githubPushResult.error ? '#ef4444' : '#238636'}`,
                }}>
                  {githubPushResult.error ? (
                    <div style={{ color: '#f87171', fontSize: 13 }}>
                      <strong>Push failed:</strong> {githubPushResult.error}
                    </div>
                  ) : (
                    <>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                        <CheckCircle2 size={16} color="#4ade80" />
                        <span style={{ fontWeight: 600, fontSize: 14, color: '#4ade80' }}>
                          Successfully pushed {githubPushResult.pushedFiles?.length} files!
                        </span>
                      </div>
                      <div style={{ marginBottom: 10 }}>
                        <div style={{ fontSize: 11, color: '#8b949e', marginBottom: 6 }}>Folder:</div>
                        <code style={{ fontSize: 12, color: '#58a6ff' }}>{githubPushResult.folderName}</code>
                      </div>
                      <div style={{ marginBottom: 10 }}>
                        <div style={{ fontSize: 11, color: '#8b949e', marginBottom: 6 }}>Files pushed:</div>
                        {(githubPushResult.pushedFiles || []).map((f, i) => (
                          <div key={i} style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 3 }}>
                            <GitCommit size={11} color="#4ade80" />
                            <a href={f.url} target="_blank" rel="noreferrer"
                              style={{ fontSize: 11, color: '#58a6ff', textDecoration: 'none', fontFamily: 'monospace' }}>
                              {f.path}
                            </a>
                          </div>
                        ))}
                      </div>
                      {githubPushResult.errors?.length > 0 && (
                        <div style={{ fontSize: 11, color: '#f59e0b', marginBottom: 8 }}>
                          {githubPushResult.errors.length} file(s) failed: {githubPushResult.errors.map(e => e.path).join(', ')}
                        </div>
                      )}
                      <a
                        href={githubPushResult.githubUrl}
                        target="_blank" rel="noreferrer"
                        style={{
                          display: 'inline-flex', alignItems: 'center', gap: 6,
                          padding: '7px 14px', borderRadius: 6, fontSize: 12,
                          background: '#21262d', border: '1px solid #30363d',
                          color: '#e6edf3', textDecoration: 'none', fontWeight: 600,
                        }}
                      >
                        <GitBranch size={13} /> View on GitHub <ExternalLink size={11} />
                      </a>
                    </>
                  )}
                </div>
              )}
            </div>

            {/* Right: History */}
            <div>
              <div style={{
                background: 'var(--bg-secondary)', border: '1px solid var(--border)',
                borderRadius: 8, padding: '14px 16px',
              }}>
                <div style={{
                  display: 'flex', alignItems: 'center', justifyContent: 'space-between',
                  marginBottom: 12,
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
                    <History size={14} color="var(--primary)" />
                    <span style={{ fontWeight: 600, fontSize: 13 }}>Push History</span>
                  </div>
                  <button
                    onClick={handleLoadHistory}
                    disabled={ghHistoryLoading || !ghTokenInput.trim()}
                    style={{
                      display: 'flex', alignItems: 'center', gap: 4, padding: '4px 10px',
                      background: 'var(--bg)', border: '1px solid var(--border)', borderRadius: 5,
                      color: 'var(--text-muted)', cursor: 'pointer', fontSize: 11,
                    }}
                  >
                    {ghHistoryLoading
                      ? <Loader2 size={11} style={{ animation: 'spin 1s linear infinite' }} />
                      : <RefreshCw size={11} />
                    } Refresh
                  </button>
                </div>

                {githubHistory.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '24px 0', color: 'var(--text-muted)', fontSize: 12 }}>
                    <GitBranch size={28} style={{ opacity: 0.25, marginBottom: 8 }} />
                    <div>No pushes yet.</div>
                    <div style={{ fontSize: 11, marginTop: 4 }}>Click Refresh after first push.</div>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {githubHistory.map((folder, i) => (
                      <a
                        key={i}
                        href={folder.url}
                        target="_blank" rel="noreferrer"
                        style={{
                          display: 'block', padding: '8px 10px', borderRadius: 6,
                          background: 'var(--bg)', border: '1px solid var(--border)',
                          textDecoration: 'none', transition: 'border-color .15s',
                        }}
                        onMouseEnter={e => (e.currentTarget.style.borderColor = '#58a6ff')}
                        onMouseLeave={e => (e.currentTarget.style.borderColor = 'var(--border)')}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginBottom: 3 }}>
                          <GitBranch size={11} color="#58a6ff" />
                          <span style={{ fontSize: 11, fontFamily: 'monospace', color: '#58a6ff', fontWeight: 600 }}>
                            {folder.name}
                          </span>
                          <ExternalLink size={9} color="#8b949e" style={{ marginLeft: 'auto' }} />
                        </div>
                        <div style={{ fontSize: 10, color: 'var(--text-muted)', fontFamily: 'monospace' }}>
                          {folder.path}
                        </div>
                      </a>
                    ))}
                  </div>
                )}
              </div>
            </div>

          </div>
        </div>
      )}

      <style>{`
        @keyframes spin { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
      `}</style>
    </div>
  );
}
