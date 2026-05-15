import { useAppContext } from '../context/AppContext';
import { Globe, FileText, TestTubes, AlertCircle, Activity, ArrowRight, RotateCcw } from 'lucide-react';
import { useNavigate } from 'react-router-dom';

function Dashboard() {
  const { state, dispatch } = useAppContext();
  const navigate = useNavigate();

  const hasData = state.crawlResult !== null;

  function handleReset() {
    if (window.confirm('Reset all data and start a new session? This will clear all crawl results, requirements, and test cases.')) {
      dispatch({ type: 'RESET' });
      navigate('/crawler');
    }
  }

  return (
    <div>
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <div>
          <h1>Dashboard</h1>
          <p>Reverse Engineering Agent - Discover, Analyze, and Generate Test Scenarios</p>
        </div>
        {hasData && (
          <button
            className="btn-secondary"
            onClick={handleReset}
            style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 }}
          >
            <RotateCcw size={15} />
            Reset & New Session
          </button>
        )}
      </div>

      {/* Quick Stats */}
      <div className="grid-4" style={{ marginBottom: 30 }}>
        <div className="stat-card">
          <div className="stat-label">Pages Discovered</div>
          <div className="stat-value" style={{ color: 'var(--primary-light)' }}>
            {state.crawlResult?.summary?.pagesDiscovered || 0}
          </div>
          <div className="stat-sub">from web crawl</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">APIs Found</div>
          <div className="stat-value" style={{ color: 'var(--secondary)' }}>
            {state.crawlResult?.summary?.apisDiscovered || 0}
          </div>
          <div className="stat-sub">XHR/Fetch calls intercepted</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Requirements</div>
          <div className="stat-value" style={{ color: 'var(--success)' }}>
            {state.requirements?.totalRequirements || 0}
          </div>
          <div className="stat-sub">extracted from analysis</div>
        </div>
        <div className="stat-card">
          <div className="stat-label">Test Cases</div>
          <div className="stat-value" style={{ color: 'var(--warning)' }}>
            {state.synthesisResult?.scenarios?.length || state.synthesisResult?.testCases?.length || 0}
          </div>
          <div className="stat-sub">generated scenarios</div>
        </div>
      </div>

      {/* Workflow Steps */}
      <div className="card" style={{ marginBottom: 30 }}>
        <h3 style={{ marginBottom: 20, fontSize: 16 }}>
          <Activity size={18} style={{ verticalAlign: 'middle', marginRight: 8 }} />
          How It Works
        </h3>
        <div className="grid-4">
          <WorkflowStep
            number={1}
            icon={<Globe size={24} />}
            title="Crawl Application"
            description="Enter the target URL and configure crawler settings. The agent will discover pages, forms, APIs, and interactive elements."
            action={() => navigate('/crawler')}
            active={!hasData}
          />
          <WorkflowStep
            number={2}
            icon={<FileText size={24} />}
            title="Extract Requirements"
            description="Automatically analyze the crawl data to extract functional and non-functional requirements."
            action={() => navigate('/requirements')}
            active={hasData && !state.requirements}
          />
          <WorkflowStep
            number={3}
            icon={<TestTubes size={24} />}
            title="Generate Test Cases"
            description="Generate detailed UI, API, integration, security, and performance test scenarios."
            action={() => navigate('/test-cases')}
            active={hasData && !state.synthesisResult}
          />
          <WorkflowStep
            number={4}
            icon={<AlertCircle size={24} />}
            title="Export & Automate"
            description="Export test cases in JSON, CSV, or Gherkin format for automation frameworks."
            action={() => navigate('/test-cases')}
            active={!!state.synthesisResult}
          />
        </div>
      </div>

      {/* Recent Activity */}
      {state.crawlProgress.length > 0 && (
        <div className="card">
          <h3 style={{ marginBottom: 16, fontSize: 16 }}>Recent Crawl Activity</h3>
          <div className="log-container" style={{ maxHeight: 200 }}>
            {state.crawlProgress.slice(-10).map((log, i) => (
              <div key={i} className="log-entry">
                <span className="log-time">{new Date(log.timestamp).toLocaleTimeString()}</span>
                <span className={`log-msg ${log.type === 'error' ? 'error' : log.type === 'complete' ? 'success' : 'info'}`}>
                  {log.message}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {!hasData && (
        <div className="card" style={{ textAlign: 'center', padding: 40 }}>
          <Globe size={48} style={{ color: 'var(--primary)', marginBottom: 16 }} />
          <h3 style={{ marginBottom: 8 }}>Get Started</h3>
          <p style={{ color: 'var(--text-secondary)', marginBottom: 20 }}>
            Enter a web application URL to begin reverse engineering test scenarios
          </p>
          <button className="btn-primary btn-lg" onClick={() => navigate('/crawler')}>
            Start Crawling <ArrowRight size={18} />
          </button>
        </div>
      )}
    </div>
  );
}

function WorkflowStep({ number, icon, title, description, action, active }) {
  return (
    <div
      onClick={action}
      style={{
        padding: 20,
        borderRadius: 'var(--radius)',
        border: `1px solid ${active ? 'var(--primary)' : 'var(--border)'}`,
        background: active ? 'rgba(37,99,235,0.08)' : 'transparent',
        cursor: 'pointer',
        transition: 'all 0.2s'
      }}
    >
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
        <span style={{
          width: 28, height: 28, borderRadius: '50%',
          background: active ? 'var(--primary)' : 'var(--bg-dark)',
          color: 'white', display: 'flex', alignItems: 'center',
          justifyContent: 'center', fontSize: 13, fontWeight: 600
        }}>{number}</span>
        <span style={{ color: active ? 'var(--primary-light)' : 'var(--text-muted)' }}>{icon}</span>
      </div>
      <h4 style={{ fontSize: 14, marginBottom: 6 }}>{title}</h4>
      <p style={{ fontSize: 12, color: 'var(--text-secondary)', lineHeight: 1.5 }}>{description}</p>
    </div>
  );
}

export default Dashboard;
