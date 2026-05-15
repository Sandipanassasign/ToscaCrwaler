import { useState } from 'react';
import { useAppContext } from '../context/AppContext';
import { api } from '../services/api';
import { FileText, Loader, Download, Filter, ChevronDown, ChevronRight } from 'lucide-react';

function RequirementsPage() {
  const { state, dispatch } = useAppContext();
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState('');
  const [filterCategory, setFilterCategory] = useState('all');
  const [filterPriority, setFilterPriority] = useState('all');
  const [expandedReqs, setExpandedReqs] = useState(new Set());

  const handleExtract = async () => {
    if (!state.crawlResult) return;
    setIsLoading(true);
    setError('');
    try {
      const requirements = await api.extractRequirements(state.crawlResult);
      dispatch({ type: 'SET_REQUIREMENTS', payload: requirements });
    } catch (err) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const toggleExpand = (id) => {
    const next = new Set(expandedReqs);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setExpandedReqs(next);
  };

  const requirements = state.requirements;
  const filtered = requirements?.requirements?.filter(req => {
    if (filterCategory !== 'all' && req.category !== filterCategory) return false;
    if (filterPriority !== 'all' && req.priority !== filterPriority) return false;
    return true;
  }) || [];

  const categories = requirements ? Object.keys(requirements.categories) : [];

  const handleExportJSON = () => {
    const blob = new Blob([JSON.stringify(requirements, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'requirements.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div>
      <div className="page-header">
        <h1><FileText size={24} style={{ verticalAlign: 'middle', marginRight: 10 }} />Requirements</h1>
        <p>Extract functional and non-functional requirements from crawl data</p>
      </div>

      {!state.crawlResult ? (
        <div className="card empty-state">
          <FileText size={48} style={{ color: 'var(--text-muted)' }} />
          <h3>No Crawl Data Available</h3>
          <p>Please run the Web Crawler first to discover application elements</p>
        </div>
      ) : (
        <>
          {/* Action Bar */}
          <div className="card" style={{ marginBottom: 24, display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <div>
              <strong>Source:</strong>{' '}
              <span style={{ color: 'var(--primary-light)' }}>{state.crawlResult.startUrl}</span>
              <span style={{ color: 'var(--text-muted)', marginLeft: 12 }}>
                {state.crawlResult.summary.pagesDiscovered} pages |{' '}
                {state.crawlResult.summary.formsDiscovered} forms |{' '}
                {state.crawlResult.summary.apisDiscovered} APIs
              </span>
            </div>
            <div style={{ display: 'flex', gap: 10 }}>
              {requirements && (
                <button className="btn-secondary btn-sm" onClick={handleExportJSON}>
                  <Download size={14} /> Export JSON
                </button>
              )}
              <button className="btn-primary" onClick={handleExtract} disabled={isLoading}>
                {isLoading ? <><Loader size={16} className="animate-spin" /> Extracting...</> : 'Extract Requirements'}
              </button>
            </div>
          </div>

          {error && (
            <div className="card" style={{ marginBottom: 24, borderColor: 'var(--danger)' }}>
              <p style={{ color: 'var(--danger)' }}>{error}</p>
            </div>
          )}

          {requirements && (
            <>
              {/* Summary */}
              <div className="grid-3" style={{ marginBottom: 24 }}>
                <div className="stat-card">
                  <div className="stat-label">Total Requirements</div>
                  <div className="stat-value" style={{ color: 'var(--primary-light)' }}>{requirements.totalRequirements}</div>
                </div>
                <div className="stat-card">
                  <div className="stat-label">Categories</div>
                  <div className="stat-value" style={{ color: 'var(--secondary)' }}>{categories.length}</div>
                </div>
                <div className="stat-card">
                  <div className="stat-label">High Priority</div>
                  <div className="stat-value" style={{ color: 'var(--danger)' }}>
                    {requirements.requirements.filter(r => r.priority === 'High').length}
                  </div>
                </div>
              </div>

              {/* Category Breakdown */}
              <div className="card" style={{ marginBottom: 24 }}>
                <h3 style={{ marginBottom: 16, fontSize: 15 }}>Category Breakdown</h3>
                <div className="grid-3">
                  {Object.entries(requirements.categories).map(([cat, data]) => (
                    <div key={cat} style={{
                      padding: 12, borderRadius: 'var(--radius)',
                      border: '1px solid var(--border)', cursor: 'pointer',
                      background: filterCategory === cat ? 'rgba(37,99,235,0.1)' : undefined
                    }} onClick={() => setFilterCategory(filterCategory === cat ? 'all' : cat)}>
                      <div style={{ fontSize: 13, fontWeight: 500 }}>{cat}</div>
                      <div style={{ fontSize: 24, fontWeight: 700, marginTop: 4 }}>{data.count}</div>
                      <div style={{ display: 'flex', gap: 6, marginTop: 6 }}>
                        {data.priorities.High > 0 && <span className="badge badge-danger">{data.priorities.High} High</span>}
                        {data.priorities.Medium > 0 && <span className="badge badge-warning">{data.priorities.Medium} Med</span>}
                        {data.priorities.Low > 0 && <span className="badge badge-success">{data.priorities.Low} Low</span>}
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Filters */}
              <div className="card" style={{ marginBottom: 24, display: 'flex', gap: 16, alignItems: 'center' }}>
                <Filter size={16} style={{ color: 'var(--text-muted)' }} />
                <div className="form-group" style={{ marginBottom: 0, width: 200 }}>
                  <select value={filterCategory} onChange={(e) => setFilterCategory(e.target.value)}>
                    <option value="all">All Categories</option>
                    {categories.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                </div>
                <div className="form-group" style={{ marginBottom: 0, width: 200 }}>
                  <select value={filterPriority} onChange={(e) => setFilterPriority(e.target.value)}>
                    <option value="all">All Priorities</option>
                    <option value="High">High</option>
                    <option value="Medium">Medium</option>
                    <option value="Low">Low</option>
                  </select>
                </div>
                <span style={{ color: 'var(--text-muted)', fontSize: 13 }}>
                  Showing {filtered.length} of {requirements.totalRequirements}
                </span>
              </div>

              {/* Requirements List */}
              <div>
                {filtered.map(req => (
                  <div key={req.id} className="accordion">
                    <div className="accordion-header" onClick={() => toggleExpand(req.id)}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1 }}>
                        {expandedReqs.has(req.id) ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                        <span className={`badge ${
                          req.priority === 'High' ? 'badge-danger' :
                          req.priority === 'Medium' ? 'badge-warning' : 'badge-success'
                        }`}>{req.priority}</span>
                        <span className="badge badge-purple">{req.category}</span>
                        <span style={{ fontSize: 13 }}>{req.title}</span>
                      </div>
                      <span className="badge badge-primary">{req.type}</span>
                    </div>
                    {expandedReqs.has(req.id) && (
                      <div className="accordion-body">
                        <p style={{ marginBottom: 16, fontSize: 13, color: 'var(--text-secondary)' }}>
                          {req.description}
                        </p>
                        <h4 style={{ fontSize: 13, marginBottom: 8 }}>Acceptance Criteria:</h4>
                        <ul style={{ paddingLeft: 20 }}>
                          {req.acceptance.map((ac, i) => (
                            <li key={i} style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4 }}>{ac}</li>
                          ))}
                        </ul>
                        {req.details && (
                          <details style={{ marginTop: 12 }}>
                            <summary style={{ fontSize: 12, color: 'var(--text-muted)', cursor: 'pointer' }}>
                              Technical Details
                            </summary>
                            <pre style={{
                              background: 'var(--bg-card)', padding: 12, borderRadius: 'var(--radius)',
                              fontSize: 11, marginTop: 8, overflow: 'auto', maxHeight: 200
                            }}>
                              {JSON.stringify(req.details, null, 2)}
                            </pre>
                          </details>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}

export default RequirementsPage;
