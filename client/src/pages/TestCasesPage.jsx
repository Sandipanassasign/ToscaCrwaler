import { useState } from 'react';
import { useAppContext } from '../context/AppContext';
import { api, downloadBlob, downloadText } from '../services/api';
import {
  TestTubes, Loader, Filter, ChevronDown, ChevronRight,
  FileJson, FileSpreadsheet, FileCode, FileText
} from 'lucide-react';

function TestCasesPage() {
  const { state, dispatch } = useAppContext();
  const [isLoading, setIsLoading] = useState(false);
  const [exportLoading, setExportLoading] = useState('');
  const [error, setError] = useState('');
  const [filterCategory, setFilterCategory] = useState('all');
  const [filterType, setFilterType] = useState('all');
  const [filterPriority, setFilterPriority] = useState('all');
  const [expandedTests, setExpandedTests] = useState(new Set());
  const [searchQuery, setSearchQuery] = useState('');

  const handleGenerate = async () => {
    if (!state.crawlResult) return;
    setIsLoading(true);
    setError('');
    try {
      const result = await api.generateTestCases(state.crawlResult, state.schemaResult, state.requirements);
      dispatch({ type: 'SET_SYNTHESIS_RESULT', payload: result });
    } catch (err) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  const toggleExpand = (id) => {
    const next = new Set(expandedTests);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    setExpandedTests(next);
  };

  const expandAll = () => setExpandedTests(new Set(filtered.map(tc => tc.id)));
  const collapseAll = () => setExpandedTests(new Set());

  // Support both old and new format
  const synthResult = state.synthesisResult;
  const scenarios = synthResult?.scenarios || synthResult?.testCases || [];
  const summary = synthResult?.summary || {};
  const totalCount = scenarios.length || synthResult?.totalTestCases || 0;

  const filtered = scenarios.filter(tc => {
    if (filterCategory !== 'all' && tc.category !== filterCategory) return false;
    if (filterType !== 'all' && tc.type !== filterType) return false;
    if (filterPriority !== 'all' && tc.priority !== filterPriority) return false;
    if (searchQuery && !(tc.title || '').toLowerCase().includes(searchQuery.toLowerCase()) &&
        !(tc.description || '').toLowerCase().includes(searchQuery.toLowerCase())) return false;
    return true;
  });

  const categories = [...new Set(scenarios.map(tc => tc.category))];
  const types = [...new Set(scenarios.map(tc => tc.type))];
  const byCategory = summary.byCategory || {};
  const byType = summary.byType || {};

  const handleExport = async (format) => {
    if (!synthResult) return;
    setExportLoading(format);
    try {
      if (format === 'xlsx') {
        const blob = await api.exportTestCases(synthResult, 'xlsx');
        downloadBlob(blob, `test-scenarios-${Date.now()}.xlsx`);
      } else if (format === 'jira-csv') {
        const data = await api.exportTestCases(synthResult, 'jira-csv');
        downloadText(data, `jira-test-cases-${Date.now()}.csv`, 'text/csv');
      } else if (format === 'playwright') {
        const data = await api.exportTestCases(synthResult, 'playwright');
        downloadText(data, `test-scenarios-${Date.now()}.spec.js`, 'application/javascript');
      } else {
        const data = await api.exportTestCases(synthResult, 'json');
        downloadText(typeof data === 'string' ? data : JSON.stringify(data, null, 2), `test-scenarios-${Date.now()}.json`, 'application/json');
      }
    } catch (err) {
      setError(`Export failed: ${err.message}`);
    } finally {
      setExportLoading('');
    }
  };

  return (
    <div>
      <div className="page-header">
        <h1><TestTubes size={24} style={{ verticalAlign: 'middle', marginRight: 10 }} />Test Cases</h1>
        <p>AI-powered test scenario generation via Synthesis Agent (5 Claude API calls: UI, API, Negative, Security, Accessibility)</p>
      </div>

      {!state.crawlResult ? (
        <div className="card empty-state">
          <TestTubes size={48} style={{ color: 'var(--text-muted)' }} />
          <h3>No Crawl Data Available</h3>
          <p>Please run the Web Crawler first to discover application elements</p>
        </div>
      ) : (
        <>
          {/* Action Bar */}
          <div className="card" style={{ marginBottom: 24, display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 10 }}>
            <div>
              <strong>Source:</strong>{' '}
              <span style={{ color: 'var(--primary-light)' }}>{state.crawlResult.startUrl || state.crawlResult.crawlResult?.startUrl}</span>
              {synthResult?.generatedBy && (
                <span className="badge badge-outline" style={{ marginLeft: 8, fontSize: 11 }}>
                  {synthResult.generatedBy}
                </span>
              )}
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {synthResult && (
                <>
                  <button className="btn-secondary btn-sm" onClick={() => handleExport('xlsx')} disabled={!!exportLoading}>
                    {exportLoading === 'xlsx' ? <Loader size={14} className="spinner" /> : <FileSpreadsheet size={14} />} XLSX
                  </button>
                  <button className="btn-secondary btn-sm" onClick={() => handleExport('jira-csv')} disabled={!!exportLoading}>
                    {exportLoading === 'jira-csv' ? <Loader size={14} className="spinner" /> : <FileText size={14} />} Jira CSV
                  </button>
                  <button className="btn-secondary btn-sm" onClick={() => handleExport('playwright')} disabled={!!exportLoading}>
                    {exportLoading === 'playwright' ? <Loader size={14} className="spinner" /> : <FileCode size={14} />} Playwright
                  </button>
                  <button className="btn-secondary btn-sm" onClick={() => handleExport('json')} disabled={!!exportLoading}>
                    {exportLoading === 'json' ? <Loader size={14} className="spinner" /> : <FileJson size={14} />} JSON
                  </button>
                </>
              )}
              <button className="btn-primary" onClick={handleGenerate} disabled={isLoading}>
                {isLoading ? <><Loader size={16} className="animate-spin" /> Generating (5 phases)...</> : 'Generate Test Cases'}
              </button>
            </div>
          </div>

          {error && (
            <div className="card" style={{ marginBottom: 24, borderColor: 'var(--danger)' }}>
              <p style={{ color: 'var(--danger)' }}>{error}</p>
            </div>
          )}

          {synthResult && (
            <>
              {/* Summary */}
              <div className="grid-4" style={{ marginBottom: 24 }}>
                <div className="stat-card">
                  <div className="stat-label">Total Scenarios</div>
                  <div className="stat-value" style={{ color: 'var(--primary-light)' }}>{totalCount}</div>
                </div>
                <div className="stat-card">
                  <div className="stat-label">UI Tests</div>
                  <div className="stat-value" style={{ color: 'var(--success)' }}>{byType['UI'] || 0}</div>
                </div>
                <div className="stat-card">
                  <div className="stat-label">API Tests</div>
                  <div className="stat-value" style={{ color: 'var(--secondary)' }}>{byType['API'] || 0}</div>
                </div>
                <div className="stat-card">
                  <div className="stat-label">Security + A11y</div>
                  <div className="stat-value" style={{ color: 'var(--warning)' }}>
                    {(byType['Security'] || 0) + (byType['Accessibility'] || 0) + (byType['Negative'] || 0)}
                  </div>
                  <div className="stat-sub">Security + Accessibility + Negative</div>
                </div>
              </div>

              {/* Type Breakdown */}
              <div className="card" style={{ marginBottom: 24 }}>
                <h3 style={{ marginBottom: 16, fontSize: 15 }}>Test Distribution</h3>
                <div style={{ display: 'flex', gap: 16, flexWrap: 'wrap' }}>
                  {Object.entries(byCategory).map(([cat, count]) => (
                    <div key={cat} style={{
                      padding: '8px 16px', borderRadius: 'var(--radius)',
                      border: '1px solid var(--border)', cursor: 'pointer',
                      background: filterCategory === cat ? 'rgba(37,99,235,0.1)' : undefined,
                      fontSize: 13
                    }} onClick={() => setFilterCategory(filterCategory === cat ? 'all' : cat)}>
                      <span style={{ fontWeight: 600 }}>{count}</span>
                      <span style={{ color: 'var(--text-muted)', marginLeft: 8 }}>{cat}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Filters */}
              <div className="card" style={{ marginBottom: 24 }}>
                <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
                  <Filter size={16} style={{ color: 'var(--text-muted)' }} />
                  <input type="text" placeholder="Search test cases..." value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)} style={{ width: 250 }} />
                  <select value={filterCategory} onChange={(e) => setFilterCategory(e.target.value)} style={{ width: 200 }}>
                    <option value="all">All Categories</option>
                    {categories.map(c => <option key={c} value={c}>{c}</option>)}
                  </select>
                  <select value={filterType} onChange={(e) => setFilterType(e.target.value)} style={{ width: 150 }}>
                    <option value="all">All Types</option>
                    {types.map(t => <option key={t} value={t}>{t}</option>)}
                  </select>
                  <select value={filterPriority} onChange={(e) => setFilterPriority(e.target.value)} style={{ width: 150 }}>
                    <option value="all">All Priorities</option>
                    <option value="High">High</option>
                    <option value="Medium">Medium</option>
                    <option value="Low">Low</option>
                  </select>
                  <span style={{ color: 'var(--text-muted)', fontSize: 13 }}>{filtered.length} of {totalCount}</span>
                  <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
                    <button className="btn-secondary btn-sm" onClick={expandAll}>Expand All</button>
                    <button className="btn-secondary btn-sm" onClick={collapseAll}>Collapse All</button>
                  </div>
                </div>
              </div>

              {/* Test Cases List */}
              <div>
                {filtered.map(tc => (
                  <div key={tc.id} className="accordion">
                    <div className="accordion-header" onClick={() => toggleExpand(tc.id)}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flex: 1 }}>
                        {expandedTests.has(tc.id) ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                        <span className={`badge ${
                          tc.priority === 'High' ? 'badge-danger' :
                          tc.priority === 'Medium' ? 'badge-warning' : 'badge-success'
                        }`}>{tc.priority}</span>
                        <span className={`badge ${
                          tc.type === 'UI' ? 'badge-primary' :
                          tc.type === 'API' ? 'badge-purple' :
                          tc.type === 'Security' ? 'badge-danger' :
                          tc.type === 'Accessibility' ? 'badge-info' :
                          tc.type === 'Negative' ? 'badge-warning' : 'badge-success'
                        }`}>{tc.type}</span>
                        <span style={{ fontSize: 13 }}>{tc.title}</span>
                      </div>
                      <div style={{ display: 'flex', gap: 4 }}>
                        {tc.tags?.slice(0, 3).map(tag => (
                          <span key={tag} className="tag">{tag}</span>
                        ))}
                      </div>
                    </div>
                    {expandedTests.has(tc.id) && (
                      <div className="accordion-body">
                        <p style={{ marginBottom: 16, fontSize: 13, color: 'var(--text-secondary)' }}>
                          {tc.description}
                        </p>

                        {tc.preconditions?.length > 0 && (
                          <div style={{ marginBottom: 16 }}>
                            <h4 style={{ fontSize: 13, marginBottom: 8, color: 'var(--text-muted)' }}>Preconditions:</h4>
                            <ul style={{ paddingLeft: 20 }}>
                              {tc.preconditions.map((pc, i) => (
                                <li key={i} style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 2 }}>{pc}</li>
                              ))}
                            </ul>
                          </div>
                        )}

                        {tc.steps?.length > 0 && (
                          <div style={{ marginBottom: 16 }}>
                            <h4 style={{ fontSize: 13, marginBottom: 8, color: 'var(--text-muted)' }}>Test Steps:</h4>
                            <ol className="steps-list">
                              {tc.steps.map(step => (
                                <li key={step.step} className="step-item">
                                  <span className="step-num">{step.step}</span>
                                  <div className="step-content">
                                    <div className="step-action">{step.action}</div>
                                    <div className="step-expected">Expected: {step.expected}</div>
                                    {step.selector && (
                                      <div style={{ fontSize: 11, color: 'var(--primary-light)', marginTop: 2, fontFamily: 'monospace' }}>
                                        Selector: {step.selector}
                                      </div>
                                    )}
                                  </div>
                                </li>
                              ))}
                            </ol>
                          </div>
                        )}

                        {tc.testData && Object.keys(tc.testData).length > 0 && (
                          <details style={{ marginBottom: 12 }}>
                            <summary style={{ fontSize: 12, color: 'var(--text-muted)', cursor: 'pointer' }}>Test Data</summary>
                            <pre style={{ background: 'var(--bg-card)', padding: 12, borderRadius: 'var(--radius)', fontSize: 11, marginTop: 8, overflow: 'auto', maxHeight: 200 }}>
                              {JSON.stringify(tc.testData, null, 2)}
                            </pre>
                          </details>
                        )}

                        {(tc.automationHint || tc.automationNotes) && (
                          <div style={{ marginTop: 12, padding: 12, background: 'rgba(37,99,235,0.08)', borderRadius: 'var(--radius)', borderLeft: '3px solid var(--primary)' }}>
                            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginBottom: 4 }}>Automation Hint:</div>
                            <div style={{ fontSize: 12, color: 'var(--text-secondary)', fontFamily: 'monospace', whiteSpace: 'pre-wrap' }}>
                              {tc.automationHint || tc.automationNotes}
                            </div>
                          </div>
                        )}

                        {tc.owaspCategory && (
                          <div style={{ marginTop: 8 }}>
                            <span className="badge badge-danger" style={{ fontSize: 11 }}>{tc.owaspCategory}</span>
                          </div>
                        )}

                        {tc.wcagCriteria && (
                          <div style={{ marginTop: 8 }}>
                            <span className="badge badge-info" style={{ fontSize: 11 }}>WCAG: {tc.wcagCriteria}</span>
                          </div>
                        )}

                        {tc.tags?.length > 0 && (
                          <div style={{ marginTop: 12, display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                            {tc.tags.map(tag => <span key={tag} className="tag">{tag}</span>)}
                          </div>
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

export default TestCasesPage;
