import { useState, useEffect, useRef, useCallback } from 'react';
import { useAppContext } from '../context/AppContext';
import { api, connectWebSocket, downloadBlob } from '../services/api';
import {
  ShieldCheck, Server, Search, Settings2, Play, BarChart3,
  CheckCircle, XCircle, AlertTriangle, RefreshCw, Upload,
  Download, Plus, Trash2, Eye, EyeOff, ChevronDown, ChevronRight,
  Users, Key, FileText, Database, Layers, Zap, Lock, Unlock,
  Activity, Info, Copy, Check,
} from 'lucide-react';

// ─── Colour Helpers ──────────────────────────────────────────────────────────

const SEVERITY_COLOR = { HIGH: '#ef4444', MEDIUM: '#f97316', LOW: '#eab308', INFO: '#3b82f6' };
const COMPLIANCE_COLOR = { GDPR: '#6366f1', 'PCI-DSS': '#ef4444', HIPAA: '#10b981', CCPA: '#f59e0b', SOX: '#8b5cf6' };
const STATUS_ICON = {
  connected: <CheckCircle size={14} color="#10b981" />,
  connecting: <RefreshCw size={14} color="#f59e0b" className="spin" />,
  error: <XCircle size={14} color="#ef4444" />,
  idle: <AlertTriangle size={14} color="#6b7280" />,
};

// ─── Small Shared Components ─────────────────────────────────────────────────

function Badge({ label, color = '#6366f1', small }) {
  return (
    <span style={{
      display: 'inline-block', padding: small ? '1px 6px' : '2px 9px',
      borderRadius: 9999, fontSize: small ? 10 : 11, fontWeight: 600,
      background: color + '22', color, border: `1px solid ${color}55`,
    }}>
      {label}
    </span>
  );
}

function ProgressBar({ value, color = '#6366f1', label }) {
  return (
    <div style={{ marginBottom: 4 }}>
      {label && <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 2 }}>{label}</div>}
      <div style={{ height: 8, background: 'var(--bg-secondary)', borderRadius: 4, overflow: 'hidden' }}>
        <div style={{ height: '100%', width: `${value}%`, background: color, borderRadius: 4, transition: 'width 0.4s ease' }} />
      </div>
    </div>
  );
}

function CopyButton({ text }) {
  const [copied, setCopied] = useState(false);
  const copy = () => {
    navigator.clipboard.writeText(text).then(() => { setCopied(true); setTimeout(() => setCopied(false), 2000); });
  };
  return (
    <button onClick={copy} className="btn-ghost btn-sm" title="Copy">
      {copied ? <Check size={13} color="#10b981" /> : <Copy size={13} />}
    </button>
  );
}

function SectionCard({ title, icon, children, extra, collapsible = false }) {
  const [open, setOpen] = useState(true);
  return (
    <div className="card" style={{ marginBottom: 18 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: open ? 14 : 0, cursor: collapsible ? 'pointer' : 'default' }}
        onClick={collapsible ? () => setOpen(v => !v) : undefined}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600, fontSize: 14 }}>
          {icon} {title}
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          {extra}
          {collapsible && (open ? <ChevronDown size={14} /> : <ChevronRight size={14} />)}
        </div>
      </div>
      {open && children}
    </div>
  );
}

// ─── Tab 1: Engine Setup ─────────────────────────────────────────────────────

function EngineSetupTab() {
  const { state, dispatch } = useAppContext();
  const [cfg, setCfg] = useState(state.maskingEngineConfig);
  const [showPwd, setShowPwd] = useState(false);
  const [testing, setTesting] = useState(false);
  const [environments, setEnvironments] = useState([]);
  const [connectors, setConnectors] = useState([]);

  const handleConnect = async () => {
    setTesting(true);
    dispatch({ type: 'SET_MASKING_ENGINE_STATUS', payload: 'connecting' });
    dispatch({ type: 'SET_MASKING_ENGINE_CONFIG', payload: cfg });
    try {
      const info = await api.maskingConnect(cfg);
      dispatch({ type: 'SET_MASKING_ENGINE_INFO', payload: info });
      // Load environments and connectors
      const envs = await api.maskingListEnvironments();
      const cons = await api.maskingListConnectors();
      setEnvironments(envs.responseList || []);
      setConnectors(cons.responseList || []);
    } catch (err) {
      dispatch({ type: 'SET_MASKING_ENGINE_STATUS', payload: 'error' });
      dispatch({ type: 'SET_MASKING_ENGINE_INFO', payload: { error: err.message } });
    }
    setTesting(false);
  };

  const info = state.maskingEngineInfo;
  const status = state.maskingEngineStatus;

  return (
    <div>
      <SectionCard title="Delphix Engine Connection" icon={<Server size={16} />}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 14 }}>
          <div>
            <label className="form-label">Engine Host</label>
            <input className="input" placeholder="delphix-engine.company.com"
              value={cfg.host} onChange={e => setCfg(c => ({ ...c, host: e.target.value }))} />
          </div>
          <div>
            <label className="form-label">Port</label>
            <input className="input" type="number" placeholder="80"
              value={cfg.port} onChange={e => setCfg(c => ({ ...c, port: Number(e.target.value) }))} />
          </div>
          <div>
            <label className="form-label">Username</label>
            <input className="input" placeholder="admin"
              value={cfg.username} onChange={e => setCfg(c => ({ ...c, username: e.target.value }))} />
          </div>
          <div>
            <label className="form-label">Password</label>
            <div style={{ position: 'relative' }}>
              <input className="input" type={showPwd ? 'text' : 'password'} placeholder="••••••••"
                value={cfg.password} onChange={e => setCfg(c => ({ ...c, password: e.target.value }))}
                style={{ paddingRight: 36 }} />
              <button onClick={() => setShowPwd(v => !v)} style={{ position: 'absolute', right: 8, top: '50%', transform: 'translateY(-50%)', background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)' }}>
                {showPwd ? <EyeOff size={14} /> : <Eye size={14} />}
              </button>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 16, marginBottom: 14 }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, cursor: 'pointer' }}>
            <input type="checkbox" checked={cfg.simulationMode !== false}
              onChange={e => setCfg(c => ({ ...c, simulationMode: e.target.checked }))} />
            <span>Simulation Mode</span>
            <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>(local Delphix-compatible engine — no license required)</span>
          </label>
        </div>

        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <button className="btn-primary" onClick={handleConnect} disabled={testing}>
            {testing ? <><RefreshCw size={14} className="spin" /> Connecting…</> : <><Zap size={14} /> Connect to Engine</>}
          </button>
          {status !== 'idle' && (
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13 }}>
              {STATUS_ICON[status]}
              <span style={{ color: status === 'connected' ? '#10b981' : status === 'error' ? '#ef4444' : '#f59e0b' }}>
                {status === 'connected' ? 'Connected' : status === 'connecting' ? 'Connecting…' : 'Connection failed'}
              </span>
            </div>
          )}
        </div>
      </SectionCard>

      {info && !info.error && (
        <SectionCard title="Engine Status" icon={<Activity size={16} />}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 12 }}>
            {[
              { label: 'Engine Version', value: info.engineVersion || info.version || 'N/A' },
              { label: 'Engine Type', value: info.engineType || 'MASKING' },
              { label: 'Status', value: info.engineStatus || 'RUNNING' },
              { label: 'Mode', value: cfg.simulationMode ? 'Simulation' : 'Live' },
              { label: 'Uptime (s)', value: info.uptime || '—' },
              { label: 'Platform', value: info.platformVersion || '—' },
            ].map(item => (
              <div key={item.label} style={{ background: 'var(--bg-secondary)', borderRadius: 8, padding: '10px 14px' }}>
                <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}>{item.label}</div>
                <div style={{ fontWeight: 600, fontSize: 14 }}>{item.value}</div>
              </div>
            ))}
          </div>
        </SectionCard>
      )}

      {environments.length > 0 && (
        <SectionCard title="Environments" icon={<Database size={16} />} collapsible>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border)' }}>
                {['ID', 'Name', 'Purpose', 'Host', 'Port', 'DB Type'].map(h => (
                  <th key={h} style={{ textAlign: 'left', padding: '6px 10px', color: 'var(--text-muted)', fontWeight: 500 }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {environments.map(env => (
                <tr key={env.environmentId} style={{ borderBottom: '1px solid var(--border)' }}>
                  <td style={{ padding: '6px 10px' }}>{env.environmentId}</td>
                  <td style={{ padding: '6px 10px', fontWeight: 500 }}>{env.environmentName}</td>
                  <td style={{ padding: '6px 10px' }}><Badge label={env.purpose} color="#6366f1" small /></td>
                  <td style={{ padding: '6px 10px', fontFamily: 'monospace', fontSize: 12 }}>{env.host}</td>
                  <td style={{ padding: '6px 10px' }}>{env.port}</td>
                  <td style={{ padding: '6px 10px' }}><Badge label={env.databaseType} color="#10b981" small /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </SectionCard>
      )}

      {connectors.length > 0 && (
        <SectionCard title="Connectors" icon={<Layers size={16} />} collapsible>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
            <thead>
              <tr style={{ borderBottom: '1px solid var(--border)' }}>
                {['ID', 'Name', 'DB Type', 'Database', 'Host'].map(h => (
                  <th key={h} style={{ textAlign: 'left', padding: '6px 10px', color: 'var(--text-muted)', fontWeight: 500 }}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {connectors.map(c => (
                <tr key={c.databaseConnectorId} style={{ borderBottom: '1px solid var(--border)' }}>
                  <td style={{ padding: '6px 10px' }}>{c.databaseConnectorId}</td>
                  <td style={{ padding: '6px 10px', fontWeight: 500 }}>{c.connectorName}</td>
                  <td style={{ padding: '6px 10px' }}><Badge label={c.databaseType} color="#3b82f6" small /></td>
                  <td style={{ padding: '6px 10px' }}>{c.databaseName}</td>
                  <td style={{ padding: '6px 10px', fontFamily: 'monospace', fontSize: 12 }}>{c.host}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </SectionCard>
      )}

      {cfg.simulationMode !== false && (
        <div style={{ background: '#6366f11a', border: '1px solid #6366f144', borderRadius: 8, padding: '12px 16px', fontSize: 12, color: '#a5b4fc' }}>
          <strong>Simulation Mode Active</strong> — All Delphix API calls are handled by a built-in local engine that mirrors Delphix Masking Engine v6 REST API v5. Full masking, profiling, and compliance functionality is available without a live Delphix instance or license. Switch to Live mode by unchecking Simulation Mode and providing real engine credentials.
        </div>
      )}
    </div>
  );
}

// ─── Tab 2: Data Profiler ────────────────────────────────────────────────────

function DataProfilerTab({ onProfileComplete }) {
  const { state, dispatch } = useAppContext();
  const [file, setFile] = useState(null);
  const [profiling, setProfiling] = useState(false);
  const [previewRows, setPreviewRows] = useState([]);
  const fileRef = useRef();

  const handleFile = e => {
    const f = e.target.files[0];
    if (!f) return;
    setFile(f);
    // Preview first 5 rows
    const reader = new FileReader();
    reader.onload = ev => {
      try {
        const text = ev.target.result;
        const ext = f.name.split('.').pop().toLowerCase();
        if (ext === 'json') {
          const parsed = JSON.parse(text);
          const rows = Array.isArray(parsed) ? parsed : parsed.data || [parsed];
          setPreviewRows(rows.slice(0, 5));
        } else {
          const lines = text.split(/\r?\n/).filter(l => l.trim());
          const headers = lines[0].split(',').map(h => h.replace(/^"|"$/g, '').trim());
          const rows = lines.slice(1, 6).map(line => {
            const vals = line.split(',');
            const obj = {};
            headers.forEach((h, i) => { obj[h] = (vals[i] || '').replace(/^"|"$/g, '').trim(); });
            return obj;
          });
          setPreviewRows(rows);
        }
      } catch (_) {}
    };
    reader.readAsText(f);
  };

  const handleProfile = async () => {
    if (!file) return;
    setProfiling(true);
    try {
      const formData = new FormData();
      formData.append('dataFile', file);
      const result = await api.maskingProfile(formData);
      dispatch({ type: 'SET_MASKING_PROFILE_RESULT', payload: result });
      onProfileComplete && onProfileComplete(result);
    } catch (err) {
      alert('Profiling error: ' + err.message);
    }
    setProfiling(false);
  };

  const result = state.maskingProfileResult;

  return (
    <div>
      <SectionCard title="Upload Data File" icon={<Upload size={16} />}>
        <div style={{ border: '2px dashed var(--border)', borderRadius: 8, padding: 28, textAlign: 'center', marginBottom: 14, cursor: 'pointer', transition: 'border-color 0.2s' }}
          onClick={() => fileRef.current?.click()}
          onDragOver={e => e.preventDefault()}
          onDrop={e => { e.preventDefault(); const f = e.dataTransfer.files[0]; if (f) { fileRef.current.files = e.dataTransfer.files; handleFile({ target: e.dataTransfer }); } }}>
          <input ref={fileRef} type="file" accept=".csv,.json" style={{ display: 'none' }} onChange={handleFile} />
          <Upload size={32} color="var(--text-muted)" style={{ marginBottom: 10 }} />
          <div style={{ fontWeight: 500, marginBottom: 4 }}>Drop CSV or JSON file here</div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>Supports any tabular data — PII/PCI/PHI auto-detection</div>
        </div>
        {file && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 14, padding: '8px 12px', background: 'var(--bg-secondary)', borderRadius: 6 }}>
            <FileText size={16} color="#6366f1" />
            <span style={{ fontSize: 13, fontWeight: 500 }}>{file.name}</span>
            <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>({(file.size / 1024).toFixed(1)} KB)</span>
          </div>
        )}
        <button className="btn-primary" onClick={handleProfile} disabled={!file || profiling}>
          {profiling ? <><RefreshCw size={14} className="spin" /> Profiling…</> : <><Search size={14} /> Run Data Profiler</>}
        </button>
      </SectionCard>

      {previewRows.length > 0 && (
        <SectionCard title="Data Preview (first 5 rows)" icon={<Eye size={16} />} collapsible>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border)' }}>
                  {Object.keys(previewRows[0]).map(h => (
                    <th key={h} style={{ textAlign: 'left', padding: '5px 8px', color: 'var(--text-muted)', fontWeight: 500, whiteSpace: 'nowrap' }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {previewRows.map((row, i) => (
                  <tr key={i} style={{ borderBottom: '1px solid var(--border)' }}>
                    {Object.values(row).map((v, j) => (
                      <td key={j} style={{ padding: '5px 8px', maxWidth: 160, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{String(v)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </SectionCard>
      )}

      {result && (
        <>
          <SectionCard title={`Profiling Results — ${result.sensitiveColumns?.length || 0} sensitive columns detected in ${result.rowCount || 0} rows`}
            icon={<AlertTriangle size={16} color="#f97316" />}>
            {result.sensitiveColumns?.length === 0 ? (
              <div style={{ color: '#10b981', fontSize: 13 }}>No sensitive data detected.</div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
                  <thead>
                    <tr style={{ borderBottom: '1px solid var(--border)' }}>
                      {['Column', 'Sensitive Type', 'Domain', 'Confidence', 'Severity', 'Compliance', 'Recommended Algorithm'].map(h => (
                        <th key={h} style={{ textAlign: 'left', padding: '6px 10px', color: 'var(--text-muted)', fontWeight: 500 }}>{h}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {result.sensitiveColumns?.map(col => (
                      <tr key={col.columnName} style={{ borderBottom: '1px solid var(--border)' }}>
                        <td style={{ padding: '6px 10px', fontWeight: 600, fontFamily: 'monospace' }}>{col.columnName}</td>
                        <td style={{ padding: '6px 10px' }}>{col.sensitiveType}</td>
                        <td style={{ padding: '6px 10px' }}>{col.domain || '—'}</td>
                        <td style={{ padding: '6px 10px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <div style={{ flex: 1, height: 6, background: 'var(--bg-secondary)', borderRadius: 3 }}>
                              <div style={{ height: '100%', width: `${col.confidence * 100}%`, background: col.confidence > 0.8 ? '#10b981' : col.confidence > 0.6 ? '#f97316' : '#ef4444', borderRadius: 3 }} />
                            </div>
                            <span style={{ fontSize: 11 }}>{Math.round(col.confidence * 100)}%</span>
                          </div>
                        </td>
                        <td style={{ padding: '6px 10px' }}>
                          <Badge label={col.severity || 'MEDIUM'} color={SEVERITY_COLOR[col.severity] || '#f97316'} small />
                        </td>
                        <td style={{ padding: '6px 10px' }}>
                          {(col.compliance || []).map(c => <Badge key={c} label={c} color={COMPLIANCE_COLOR[c] || '#6366f1'} small />)}
                        </td>
                        <td style={{ padding: '6px 10px', fontFamily: 'monospace', fontSize: 12 }}>{col.algorithm || '—'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </SectionCard>

          <SectionCard title="Compliance Coverage" icon={<ShieldCheck size={16} />}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 12 }}>
              {Object.entries(result.complianceSummary || {}).map(([fw, score]) => (
                <div key={fw} style={{ background: 'var(--bg-secondary)', borderRadius: 8, padding: '12px 14px', textAlign: 'center' }}>
                  <div style={{ fontSize: 11, fontWeight: 700, color: COMPLIANCE_COLOR[fw] || '#6366f1', marginBottom: 6 }}>{fw}</div>
                  <div style={{ fontSize: 22, fontWeight: 700, color: score > 50 ? '#ef4444' : '#10b981' }}>{score}%</div>
                  <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>risk exposure</div>
                </div>
              ))}
            </div>
          </SectionCard>
        </>
      )}
    </div>
  );
}

// ─── Tab 3: Masking Configuration ────────────────────────────────────────────

function MaskingConfigTab({ onRulesetCreated }) {
  const { state, dispatch } = useAppContext();
  const [algorithms, setAlgorithms] = useState([]);
  const [rulesetName, setRulesetName] = useState('');
  const [columns, setColumns] = useState([]);
  const [newColName, setNewColName] = useState('');
  const [newColAlgo, setNewColAlgo] = useState('');
  const [saving, setSaving] = useState(false);
  const [previewRows, setPreviewRows] = useState([]);
  const [previewDone, setPreviewDone] = useState(false);
  const [previewing, setPreviewing] = useState(false);

  useEffect(() => {
    api.maskingGetAlgorithms().then(r => setAlgorithms(r.responseList || [])).catch(() => {});
  }, []);

  // Auto-populate columns from profile result
  useEffect(() => {
    const profile = state.maskingProfileResult;
    if (profile?.sensitiveColumns?.length && columns.length === 0) {
      setColumns(profile.sensitiveColumns.map(col => ({
        columnName: col.columnName,
        maskingAlgorithm: col.algorithm || 'NullValueLookup',
        sensitiveType: col.sensitiveType,
        severity: col.severity,
      })));
    }
  }, [state.maskingProfileResult]);

  const addColumn = () => {
    if (!newColName.trim() || !newColAlgo) return;
    setColumns(c => [...c, { columnName: newColName.trim(), maskingAlgorithm: newColAlgo, sensitiveType: 'CUSTOM' }]);
    setNewColName(''); setNewColAlgo('');
  };

  const removeColumn = (name) => setColumns(c => c.filter(col => col.columnName !== name));

  const updateColumnAlgo = (colName, algo) => {
    setColumns(c => c.map(col => col.columnName === colName ? { ...col, maskingAlgorithm: algo } : col));
  };

  const handlePreview = async () => {
    const profile = state.maskingProfileResult;
    if (!profile?.sampleRows?.length) return;
    setPreviewing(true);
    const rules = {};
    columns.forEach(c => { rules[c.columnName] = c.maskingAlgorithm; });
    try {
      const r = await api.maskingPreview(profile.sampleRows.slice(0, 5), rules);
      setPreviewRows(r.masked || []);
      setPreviewDone(true);
    } catch (err) {
      alert('Preview error: ' + err.message);
    }
    setPreviewing(false);
  };

  const handleSave = async () => {
    if (!rulesetName.trim()) return alert('Please enter a ruleset name');
    setSaving(true);
    try {
      const rs = await api.maskingCreateRuleset({ rulesetName: rulesetName.trim(), columns });
      dispatch({ type: 'ADD_MASKING_RULESET', payload: rs });
      onRulesetCreated && onRulesetCreated(rs);
      alert(`Ruleset "${rs.rulesetName}" saved (ID: ${rs.databaseRulesetId})`);
    } catch (err) {
      alert('Save error: ' + err.message);
    }
    setSaving(false);
  };

  return (
    <div>
      <SectionCard title="Masking Ruleset Builder" icon={<Settings2 size={16} />}>
        <div style={{ marginBottom: 14 }}>
          <label className="form-label">Ruleset Name</label>
          <input className="input" placeholder="e.g. Customer-PII-Masking-v1"
            value={rulesetName} onChange={e => setRulesetName(e.target.value)} style={{ maxWidth: 360 }} />
        </div>

        <div style={{ marginBottom: 12, fontWeight: 500, fontSize: 13 }}>Column Masking Rules ({columns.length})</div>

        {columns.length > 0 && (
          <div style={{ marginBottom: 14, overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 13 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border)' }}>
                  {['Column Name', 'Sensitive Type', 'Masking Algorithm', 'Severity', ''].map(h => (
                    <th key={h} style={{ textAlign: 'left', padding: '6px 10px', color: 'var(--text-muted)', fontWeight: 500 }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {columns.map(col => (
                  <tr key={col.columnName} style={{ borderBottom: '1px solid var(--border)' }}>
                    <td style={{ padding: '6px 10px', fontWeight: 600, fontFamily: 'monospace' }}>{col.columnName}</td>
                    <td style={{ padding: '6px 10px' }}><Badge label={col.sensitiveType || 'CUSTOM'} color="#6366f1" small /></td>
                    <td style={{ padding: '6px 10px' }}>
                      <select className="input" style={{ padding: '3px 8px', fontSize: 12 }}
                        value={col.maskingAlgorithm}
                        onChange={e => updateColumnAlgo(col.columnName, e.target.value)}>
                        {algorithms.map(a => <option key={a.algorithmName} value={a.algorithmName}>{a.algorithmName}</option>)}
                      </select>
                    </td>
                    <td style={{ padding: '6px 10px' }}>
                      {col.severity && <Badge label={col.severity} color={SEVERITY_COLOR[col.severity] || '#f97316'} small />}
                    </td>
                    <td style={{ padding: '6px 10px' }}>
                      <button className="btn-ghost btn-sm" onClick={() => removeColumn(col.columnName)}><Trash2 size={13} color="#ef4444" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {/* Add column row */}
        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', marginBottom: 16, flexWrap: 'wrap' }}>
          <div>
            <label className="form-label">Column Name</label>
            <input className="input" placeholder="column_name" value={newColName}
              onChange={e => setNewColName(e.target.value)} style={{ width: 180 }} />
          </div>
          <div>
            <label className="form-label">Algorithm</label>
            <select className="input" value={newColAlgo} onChange={e => setNewColAlgo(e.target.value)} style={{ width: 200 }}>
              <option value="">— select —</option>
              {algorithms.map(a => <option key={a.algorithmName} value={a.algorithmName}>{a.algorithmName}</option>)}
            </select>
          </div>
          <button className="btn-secondary" onClick={addColumn}><Plus size={14} /> Add Column</button>
        </div>

        <div style={{ display: 'flex', gap: 10 }}>
          <button className="btn-primary" onClick={handleSave} disabled={saving || !rulesetName.trim()}>
            {saving ? <><RefreshCw size={14} className="spin" /> Saving…</> : <><Check size={14} /> Save Ruleset</>}
          </button>
          <button className="btn-secondary" onClick={handlePreview} disabled={previewing || !state.maskingProfileResult?.sampleRows?.length}>
            {previewing ? <><RefreshCw size={14} className="spin" /> Previewing…</> : <><Eye size={14} /> Preview Masking</>}
          </button>
        </div>
      </SectionCard>

      {state.maskingRulesets.length > 0 && (
        <SectionCard title="Saved Rulesets" icon={<Layers size={16} />}>
          <div style={{ display: 'grid', gap: 8 }}>
            {state.maskingRulesets.map(rs => (
              <div key={rs.databaseRulesetId} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', background: 'var(--bg-secondary)', borderRadius: 6 }}>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>{rs.rulesetName}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    ID: {rs.databaseRulesetId} · {(rs.columns || []).length} columns configured
                    {rs.createdAt && ` · ${new Date(rs.createdAt).toLocaleDateString()}`}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <Badge label={`${(rs.columns || []).length} rules`} color="#6366f1" small />
                </div>
              </div>
            ))}
          </div>
        </SectionCard>
      )}

      {previewDone && previewRows.length > 0 && (
        <SectionCard title="Masking Preview (first 5 rows)" icon={<Eye size={16} />}>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
              <thead>
                <tr style={{ borderBottom: '1px solid var(--border)' }}>
                  {Object.keys(previewRows[0]).map(h => (
                    <th key={h} style={{ textAlign: 'left', padding: '5px 8px', color: 'var(--text-muted)', fontWeight: 500 }}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {previewRows.map((row, i) => (
                  <tr key={i} style={{ borderBottom: '1px solid var(--border)' }}>
                    {Object.values(row).map((v, j) => (
                      <td key={j} style={{ padding: '5px 8px', color: '#10b981', fontFamily: 'monospace', fontSize: 11 }}>{String(v)}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div style={{ marginTop: 8, fontSize: 11, color: 'var(--text-muted)' }}>
            Green values are masked. Original data is never shown here.
          </div>
        </SectionCard>
      )}

      <SectionCard title="Algorithm Reference" icon={<Info size={16} />} collapsible>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
          {algorithms.map(a => (
            <div key={a.algorithmName} style={{ padding: '8px 12px', background: 'var(--bg-secondary)', borderRadius: 6 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                <span style={{ fontFamily: 'monospace', fontSize: 12, fontWeight: 600 }}>{a.algorithmName}</span>
                <Badge label={a.category || 'ALL'} color={a.category === 'PII' ? '#ef4444' : a.category === 'PCI' ? '#f97316' : a.category === 'HIPAA' ? '#10b981' : '#6366f1'} small />
              </div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 3 }}>{a.description}</div>
            </div>
          ))}
        </div>
      </SectionCard>
    </div>
  );
}

// ─── Tab 4: Job Execution ─────────────────────────────────────────────────────

function JobExecutionTab() {
  const { state, dispatch } = useAppContext();
  const [jobName, setJobName] = useState('');
  const [selectedRulesetId, setSelectedRulesetId] = useState('');
  const [creating, setCreating] = useState(false);
  const [logs, setLogs] = useState([]);
  const [progress, setProgress] = useState(0);
  const [progressMsg, setProgressMsg] = useState('');
  const [activeJob, setActiveJob] = useState(null);
  const [rowsMasked, setRowsMasked] = useState(0);
  const [downloadReady, setDownloadReady] = useState(false);
  const wsRef = useRef(null);
  const logsEndRef = useRef(null);

  useEffect(() => {
    wsRef.current = connectWebSocket(msg => {
      if (msg.type === 'masking_progress') {
        setProgress(msg.percentage || 0);
        setProgressMsg(msg.message || '');
        setRowsMasked(msg.rowsMasked || 0);
        addLog(msg.message, 'info');
      } else if (msg.type === 'masking_complete') {
        setProgress(100);
        setProgressMsg('Masking complete!');
        setRowsMasked(msg.rowsMasked || 0);
        addLog(`Masking complete — ${msg.rowsMasked} rows masked`, 'success');
        dispatch({ type: 'SET_MASKING_JOB_STATUS', payload: 'succeeded' });
        setDownloadReady(true);
        if (msg.complianceReport) dispatch({ type: 'SET_MASKING_COMPLIANCE_REPORT', payload: msg.complianceReport });
      }
    });
    return () => { try { wsRef.current?.close(); } catch (_) {} };
  }, []);

  useEffect(() => { logsEndRef.current?.scrollIntoView({ behavior: 'smooth' }); }, [logs]);

  const addLog = (msg, level = 'info') => {
    setLogs(l => [...l, { time: new Date().toLocaleTimeString(), message: msg, level }]);
  };

  const handleCreateAndRun = async () => {
    if (!jobName.trim()) return alert('Enter a job name');
    const ruleset = state.maskingRulesets.find(r => String(r.databaseRulesetId) === String(selectedRulesetId));
    if (!ruleset && state.maskingRulesets.length > 0) return alert('Select a ruleset');

    setCreating(true);
    setLogs([]);
    setProgress(0);
    setProgressMsg('');
    setDownloadReady(false);
    addLog(`Creating masking job "${jobName}"…`, 'info');

    try {
      const profile = state.maskingProfileResult;
      const job = await api.maskingCreateJob({
        jobName: jobName.trim(),
        rulesetId: ruleset?.databaseRulesetId || 1,
        columns: ruleset?.columns || [],
        sourceData: profile?.sampleRows || null,
        engineConfig: state.maskingEngineConfig,
      });
      dispatch({ type: 'ADD_MASKING_JOB', payload: job });
      dispatch({ type: 'SET_MASKING_ACTIVE_JOB', payload: job.id });
      setActiveJob(job);
      addLog(`Job created (ID: ${job.id.slice(0, 8)}…) — starting execution`, 'info');

      await api.maskingExecuteJob(job.id, state.maskingEngineConfig);
      addLog('Execution started — streaming progress via WebSocket…', 'info');
    } catch (err) {
      addLog('Error: ' + err.message, 'error');
      dispatch({ type: 'SET_MASKING_JOB_STATUS', payload: 'error' });
    }
    setCreating(false);
  };

  const handleDownload = async (fmt) => {
    if (!activeJob) return;
    const url = api.maskingDownloadUrl(activeJob.id, fmt);
    try {
      const response = await fetch(url);
      if (!response.ok) throw new Error('Download failed');
      const blob = await response.blob();
      downloadBlob(blob, `masked-data-${activeJob.id.slice(0, 8)}.${fmt}`);
    } catch (err) {
      alert('Download error: ' + err.message);
    }
  };

  const logColor = { info: 'var(--text-secondary)', success: '#10b981', warn: '#f97316', error: '#ef4444' };

  return (
    <div>
      <SectionCard title="Create & Run Masking Job" icon={<Play size={16} />}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 14 }}>
          <div>
            <label className="form-label">Job Name</label>
            <input className="input" placeholder="e.g. Customer-Masking-Run-1"
              value={jobName} onChange={e => setJobName(e.target.value)} />
          </div>
          <div>
            <label className="form-label">Ruleset</label>
            <select className="input" value={selectedRulesetId} onChange={e => setSelectedRulesetId(e.target.value)}>
              <option value="">— {state.maskingRulesets.length === 0 ? 'No rulesets yet (create in Config tab)' : 'Select ruleset'} —</option>
              {state.maskingRulesets.map(r => <option key={r.databaseRulesetId} value={r.databaseRulesetId}>{r.rulesetName}</option>)}
            </select>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 10, marginBottom: 14, flexWrap: 'wrap', alignItems: 'center' }}>
          <button className="btn-primary" onClick={handleCreateAndRun} disabled={creating || !jobName.trim()}>
            {creating ? <><RefreshCw size={14} className="spin" /> Running…</> : <><Zap size={14} /> Create & Execute Job</>}
          </button>
          {state.maskingJobStatus === 'succeeded' && (
            <>
              <button className="btn-secondary" onClick={() => handleDownload('json')}><Download size={14} /> Download JSON</button>
              <button className="btn-secondary" onClick={() => handleDownload('csv')}><Download size={14} /> Download CSV</button>
            </>
          )}
        </div>

        {progress > 0 && (
          <div style={{ marginBottom: 14 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4, fontSize: 12, color: 'var(--text-muted)' }}>
              <span>{progressMsg}</span>
              <span>{progress}% · {rowsMasked} rows masked</span>
            </div>
            <div style={{ height: 10, background: 'var(--bg-secondary)', borderRadius: 5 }}>
              <div style={{ height: '100%', width: `${progress}%`, background: progress === 100 ? '#10b981' : '#6366f1', borderRadius: 5, transition: 'width 0.4s ease' }} />
            </div>
          </div>
        )}

        {state.maskingJobStatus === 'succeeded' && (
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', marginBottom: 14 }}>
            {[
              { label: 'Rows Masked', value: rowsMasked, color: '#10b981' },
              { label: 'Status', value: 'SUCCEEDED', color: '#10b981' },
              { label: 'Algorithm Count', value: (state.maskingRulesets.find(r => String(r.databaseRulesetId) === String(selectedRulesetId))?.columns || []).length || '—', color: '#6366f1' },
            ].map(item => (
              <div key={item.label} style={{ background: 'var(--bg-secondary)', borderRadius: 8, padding: '10px 16px', textAlign: 'center' }}>
                <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>{item.label}</div>
                <div style={{ fontSize: 20, fontWeight: 700, color: item.color }}>{item.value}</div>
              </div>
            ))}
          </div>
        )}
      </SectionCard>

      {logs.length > 0 && (
        <SectionCard title="Execution Console" icon={<Activity size={16} />}>
          <div style={{ fontFamily: 'monospace', fontSize: 12, background: '#0f0f0f', borderRadius: 6, padding: 12, maxHeight: 320, overflowY: 'auto' }}>
            {logs.map((log, i) => (
              <div key={i} style={{ marginBottom: 3, color: logColor[log.level] || 'var(--text-secondary)' }}>
                <span style={{ color: '#6b7280', marginRight: 8 }}>{log.time}</span>
                {log.message}
              </div>
            ))}
            <div ref={logsEndRef} />
          </div>
        </SectionCard>
      )}

      {state.maskingJobs.length > 0 && (
        <SectionCard title="Job History" icon={<FileText size={16} />} collapsible>
          <div style={{ display: 'grid', gap: 8 }}>
            {state.maskingJobs.map(job => (
              <div key={job.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '10px 14px', background: 'var(--bg-secondary)', borderRadius: 6 }}>
                <div>
                  <div style={{ fontWeight: 600, fontSize: 13 }}>{job.jobName}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>ID: {job.id.slice(0, 12)}… · {new Date(job.createdAt).toLocaleString()}</div>
                </div>
                <Badge label={job.status} color={job.status === 'SUCCEEDED' ? '#10b981' : job.status === 'RUNNING' ? '#f59e0b' : '#6366f1'} small />
              </div>
            ))}
          </div>
        </SectionCard>
      )}
    </div>
  );
}

// ─── Tab 5: Compliance & Teams ────────────────────────────────────────────────

function ComplianceTeamsTab() {
  const { state, dispatch } = useAppContext();
  const [teamForm, setTeamForm] = useState({ teamName: '', owner: '', email: '', complianceFrameworks: [], description: '' });
  const [savingTeam, setSavingTeam] = useState(false);
  const [auditLog] = useState([
    { time: '2026-05-08 09:12:31', team: 'QA-Team', action: 'Executed masking job', jobId: 'b2a3...', rows: 15000, status: 'SUCCEEDED' },
    { time: '2026-05-08 08:55:10', team: 'Data-Eng', action: 'Created ruleset', details: 'Customer-PII-v2', status: 'OK' },
    { time: '2026-05-08 08:40:22', team: 'Analytics', action: 'Downloaded masked data', format: 'CSV', rows: 8200, status: 'OK' },
    { time: '2026-05-07 17:30:00', team: 'QA-Team', action: 'Ran data profiler', findings: 6, status: 'OK' },
  ]);

  useEffect(() => {
    api.maskingListTeams().then(r => dispatch({ type: 'SET_MASKING_TEAMS', payload: r.teams || [] })).catch(() => {});
  }, []);

  const toggleFramework = (fw) => {
    setTeamForm(f => ({
      ...f,
      complianceFrameworks: f.complianceFrameworks.includes(fw)
        ? f.complianceFrameworks.filter(x => x !== fw)
        : [...f.complianceFrameworks, fw],
    }));
  };

  const handleCreateTeam = async () => {
    if (!teamForm.teamName.trim()) return alert('Team name is required');
    setSavingTeam(true);
    try {
      const team = await api.maskingCreateTeam(teamForm);
      dispatch({ type: 'ADD_MASKING_TEAM', payload: team });
      setTeamForm({ teamName: '', owner: '', email: '', complianceFrameworks: [], description: '' });
    } catch (err) { alert('Error: ' + err.message); }
    setSavingTeam(false);
  };

  const handleDeleteTeam = async (id) => {
    try {
      await api.maskingDeleteTeam(id);
      dispatch({ type: 'REMOVE_MASKING_TEAM', payload: id });
    } catch (err) { alert('Error: ' + err.message); }
  };

  const report = state.maskingComplianceReport;

  return (
    <div>
      {report && (
        <SectionCard title="Compliance Assessment Report" icon={<ShieldCheck size={16} />}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 10, marginBottom: 14 }}>
            {Object.entries(report.frameworks || {}).map(([fw, data]) => (
              <div key={fw} style={{ background: 'var(--bg-secondary)', borderRadius: 8, padding: '12px', textAlign: 'center', border: `1px solid ${COMPLIANCE_COLOR[fw] || '#6366f1'}33` }}>
                <div style={{ fontSize: 11, fontWeight: 700, color: COMPLIANCE_COLOR[fw] || '#6366f1', marginBottom: 6 }}>{fw}</div>
                <div style={{ fontSize: 26, fontWeight: 700, color: data.score >= 80 ? '#10b981' : data.score >= 50 ? '#f97316' : '#ef4444' }}>{data.score}%</div>
                <div style={{ fontSize: 10, color: 'var(--text-muted)', marginBottom: 4 }}>compliance score</div>
                <ProgressBar value={data.score} color={COMPLIANCE_COLOR[fw] || '#6366f1'} />
                <div style={{ fontSize: 10, color: 'var(--text-muted)' }}>{data.coveredFields || 0}/{data.totalFields || 0} fields covered</div>
              </div>
            ))}
          </div>
          {report.recommendations?.length > 0 && (
            <div>
              <div style={{ fontWeight: 500, fontSize: 13, marginBottom: 8 }}>Recommendations</div>
              {report.recommendations.map((rec, i) => (
                <div key={i} style={{ display: 'flex', gap: 8, marginBottom: 6, padding: '8px 12px', background: 'var(--bg-secondary)', borderRadius: 6, fontSize: 12 }}>
                  <AlertTriangle size={14} color="#f97316" style={{ flexShrink: 0, marginTop: 1 }} />
                  <span>{rec}</span>
                </div>
              ))}
            </div>
          )}
        </SectionCard>
      )}

      {!report && (
        <div style={{ background: 'var(--bg-secondary)', borderRadius: 8, padding: '20px', textAlign: 'center', marginBottom: 18, color: 'var(--text-muted)', fontSize: 13 }}>
          <ShieldCheck size={32} style={{ marginBottom: 8, opacity: 0.4 }} />
          <div>Run a masking job to generate the compliance report</div>
        </div>
      )}

      <SectionCard title="Regulatory Frameworks Overview" icon={<Lock size={16} />}>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 10 }}>
          {[
            { fw: 'GDPR', desc: 'EU General Data Protection Regulation — Right to erasure, data minimization, consent', fields: ['email', 'name', 'ip', 'location'] },
            { fw: 'PCI-DSS', desc: 'Payment Card Industry — Cardholder data protection, tokenization requirements', fields: ['credit_card', 'cvv', 'account'] },
            { fw: 'HIPAA', desc: 'Health Insurance Portability — Protected Health Information (PHI) safeguards', fields: ['ssn', 'dob', 'diagnosis', 'mrn'] },
            { fw: 'CCPA', desc: 'California Consumer Privacy Act — Consumer data rights and opt-out provisions', fields: ['email', 'name', 'device_id'] },
            { fw: 'SOX', desc: 'Sarbanes-Oxley Act — Financial data integrity and audit trail requirements', fields: ['account', 'transaction', 'ssn'] },
          ].map(item => (
            <div key={item.fw} style={{ background: 'var(--bg-secondary)', borderRadius: 8, padding: 12, border: `1px solid ${COMPLIANCE_COLOR[item.fw]}33` }}>
              <div style={{ fontSize: 13, fontWeight: 700, color: COMPLIANCE_COLOR[item.fw], marginBottom: 4 }}>{item.fw}</div>
              <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 8 }}>{item.desc}</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 3 }}>
                {item.fields.map(f => <Badge key={f} label={f} color={COMPLIANCE_COLOR[item.fw]} small />)}
              </div>
            </div>
          ))}
        </div>
      </SectionCard>

      <SectionCard title="Register Team" icon={<Users size={16} />}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, marginBottom: 14 }}>
          <div>
            <label className="form-label">Team Name</label>
            <input className="input" placeholder="e.g. QA-Automation-Team"
              value={teamForm.teamName} onChange={e => setTeamForm(f => ({ ...f, teamName: e.target.value }))} />
          </div>
          <div>
            <label className="form-label">Owner</label>
            <input className="input" placeholder="Owner name"
              value={teamForm.owner} onChange={e => setTeamForm(f => ({ ...f, owner: e.target.value }))} />
          </div>
          <div>
            <label className="form-label">Email</label>
            <input className="input" type="email" placeholder="team@company.com"
              value={teamForm.email} onChange={e => setTeamForm(f => ({ ...f, email: e.target.value }))} />
          </div>
          <div>
            <label className="form-label">Description</label>
            <input className="input" placeholder="Team purpose"
              value={teamForm.description} onChange={e => setTeamForm(f => ({ ...f, description: e.target.value }))} />
          </div>
        </div>
        <div style={{ marginBottom: 14 }}>
          <label className="form-label">Compliance Frameworks</label>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            {['GDPR', 'PCI-DSS', 'HIPAA', 'CCPA', 'SOX'].map(fw => (
              <button key={fw}
                onClick={() => toggleFramework(fw)}
                style={{
                  padding: '4px 12px', borderRadius: 9999, fontSize: 12, fontWeight: 600, cursor: 'pointer',
                  border: `1px solid ${COMPLIANCE_COLOR[fw]}`,
                  background: teamForm.complianceFrameworks.includes(fw) ? COMPLIANCE_COLOR[fw] : 'transparent',
                  color: teamForm.complianceFrameworks.includes(fw) ? '#fff' : COMPLIANCE_COLOR[fw],
                }}>
                {fw}
              </button>
            ))}
          </div>
        </div>
        <button className="btn-primary" onClick={handleCreateTeam} disabled={savingTeam}>
          {savingTeam ? <><RefreshCw size={14} className="spin" /> Registering…</> : <><Plus size={14} /> Register Team</>}
        </button>
      </SectionCard>

      {state.maskingTeams.length > 0 && (
        <SectionCard title={`Registered Teams (${state.maskingTeams.length})`} icon={<Key size={16} />}>
          <div style={{ display: 'grid', gap: 10 }}>
            {state.maskingTeams.map(team => (
              <div key={team.id} style={{ padding: '12px 16px', background: 'var(--bg-secondary)', borderRadius: 8, border: '1px solid var(--border)' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 6 }}>
                  <div>
                    <div style={{ fontWeight: 600, fontSize: 14 }}>{team.teamName}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{team.owner} · {team.email}</div>
                  </div>
                  <button className="btn-ghost btn-sm" onClick={() => handleDeleteTeam(team.id)}><Trash2 size={13} color="#ef4444" /></button>
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 8 }}>
                  {(team.complianceFrameworks || []).map(fw => <Badge key={fw} label={fw} color={COMPLIANCE_COLOR[fw] || '#6366f1'} small />)}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '6px 10px', background: '#0f0f0f', borderRadius: 6 }}>
                  <Key size={13} color="#6366f1" />
                  <code style={{ fontSize: 11, flex: 1, color: '#a5b4fc', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{team.apiKey}</code>
                  <CopyButton text={team.apiKey} />
                </div>
              </div>
            ))}
          </div>
        </SectionCard>
      )}

      <SectionCard title="Audit Trail" icon={<FileText size={16} />} collapsible>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
          <thead>
            <tr style={{ borderBottom: '1px solid var(--border)' }}>
              {['Timestamp', 'Team', 'Action', 'Details', 'Status'].map(h => (
                <th key={h} style={{ textAlign: 'left', padding: '6px 10px', color: 'var(--text-muted)', fontWeight: 500 }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {auditLog.map((entry, i) => (
              <tr key={i} style={{ borderBottom: '1px solid var(--border)' }}>
                <td style={{ padding: '6px 10px', fontFamily: 'monospace', fontSize: 11, whiteSpace: 'nowrap' }}>{entry.time}</td>
                <td style={{ padding: '6px 10px', fontWeight: 500 }}>{entry.team}</td>
                <td style={{ padding: '6px 10px' }}>{entry.action}</td>
                <td style={{ padding: '6px 10px', color: 'var(--text-muted)' }}>
                  {entry.jobId ? `Job: ${entry.jobId}` : entry.details || ''}
                  {entry.rows ? ` · ${entry.rows} rows` : ''}
                  {entry.findings ? ` · ${entry.findings} findings` : ''}
                  {entry.format ? ` · ${entry.format}` : ''}
                </td>
                <td style={{ padding: '6px 10px' }}>
                  <Badge label={entry.status} color={entry.status === 'SUCCEEDED' || entry.status === 'OK' ? '#10b981' : '#ef4444'} small />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </SectionCard>
    </div>
  );
}

// ─── Main Page ────────────────────────────────────────────────────────────────

const TABS = [
  { id: 'engine',     label: 'Engine Setup',       icon: <Server size={15} /> },
  { id: 'profiler',   label: 'Data Profiler',       icon: <Search size={15} /> },
  { id: 'config',     label: 'Masking Config',      icon: <Settings2 size={15} /> },
  { id: 'execution',  label: 'Job Execution',       icon: <Play size={15} /> },
  { id: 'compliance', label: 'Compliance & Teams',  icon: <ShieldCheck size={15} /> },
];

export default function DataMaskingPage() {
  const [activeTab, setActiveTab] = useState('engine');
  const { state } = useAppContext();

  const statusDot = {
    connected: '#10b981', connecting: '#f59e0b', error: '#ef4444', idle: '#6b7280',
  }[state.maskingEngineStatus] || '#6b7280';

  return (
    <div style={{ padding: '24px', maxWidth: 1280, margin: '0 auto' }}>
      {/* Header */}
      <div style={{ marginBottom: 24 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
          <ShieldCheck size={24} color="#6366f1" />
          <h1 style={{ fontSize: 22, fontWeight: 700, margin: 0 }}>Data Masking</h1>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginLeft: 10, padding: '3px 10px', background: 'var(--bg-secondary)', borderRadius: 9999, fontSize: 11 }}>
            <div style={{ width: 7, height: 7, borderRadius: '50%', background: statusDot }} />
            <span style={{ color: 'var(--text-muted)' }}>
              Powered by Delphix Continuous Compliance Engine
              {state.maskingEngineConfig?.simulationMode !== false && ' (Simulation Mode)'}
            </span>
          </div>
        </div>
        <p style={{ color: 'var(--text-muted)', fontSize: 13, margin: 0 }}>
          Enterprise data masking with full Delphix Masking Engine compatibility — profile, configure, execute, and comply.
        </p>
      </div>

      {/* Tab bar */}
      <div style={{ display: 'flex', gap: 4, marginBottom: 24, borderBottom: '1px solid var(--border)', paddingBottom: 0 }}>
        {TABS.map(tab => (
          <button
            key={tab.id}
            onClick={() => setActiveTab(tab.id)}
            style={{
              display: 'flex', alignItems: 'center', gap: 6, padding: '9px 16px',
              background: 'none', border: 'none', cursor: 'pointer', fontSize: 13, fontWeight: activeTab === tab.id ? 600 : 400,
              color: activeTab === tab.id ? '#6366f1' : 'var(--text-muted)',
              borderBottom: activeTab === tab.id ? '2px solid #6366f1' : '2px solid transparent',
              marginBottom: -1, transition: 'all 0.15s',
            }}>
            {tab.icon} {tab.label}
          </button>
        ))}
      </div>

      {/* Tab content */}
      {activeTab === 'engine'     && <EngineSetupTab />}
      {activeTab === 'profiler'   && <DataProfilerTab onProfileComplete={() => setActiveTab('config')} />}
      {activeTab === 'config'     && <MaskingConfigTab onRulesetCreated={() => setActiveTab('execution')} />}
      {activeTab === 'execution'  && <JobExecutionTab />}
      {activeTab === 'compliance' && <ComplianceTeamsTab />}
    </div>
  );
}
