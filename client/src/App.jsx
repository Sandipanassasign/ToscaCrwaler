import { useState } from 'react';
import { Routes, Route, NavLink } from 'react-router-dom';
import { AppProvider } from './context/AppContext';
import Dashboard from './pages/Dashboard';
import CrawlerPage from './pages/CrawlerPage';
import SchemaPage from './pages/SchemaPage';
import RequirementsPage from './pages/RequirementsPage';
import TestCasesPage from './pages/TestCasesPage';
import SimulatorPage from './pages/SimulatorPage';
import PlaywrightPage from './pages/PlaywrightPage';
import DataMaskingPage from './pages/DataMaskingPage';
import MobileAutomationPage from './pages/MobileAutomationPage';
import LoginPage from './pages/LoginPage';
import {
  LayoutDashboard, Globe, FileText, TestTubes, Play, Settings, Database, LogOut, FileCode2, ShieldCheck, Smartphone, ArrowLeftRight,
} from 'lucide-react';

const navItems = [
  { path: '/', label: 'Dashboard', icon: LayoutDashboard },
  { path: '/crawler', label: 'Web Crawler', icon: Globe },
  { path: '/schema', label: 'API Schema', icon: Database },
  { path: '/requirements', label: 'Requirements', icon: FileText },
  { path: '/test-cases', label: 'Test Cases', icon: TestTubes },
  { path: '/playwright', label: 'Playwright Auto', icon: FileCode2 },
  { path: '/mobile', label: 'Mobile Automation', icon: Smartphone },
  { path: '/masking', label: 'Data Masking', icon: ShieldCheck },
  { path: '/simulator', label: 'Execute', icon: Play },
];

function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(
    () => sessionStorage.getItem('re_agent_auth') === 'true'
  );

  const handleLogout = () => {
    sessionStorage.removeItem('re_agent_auth');
    setIsAuthenticated(false);
  };

  if (!isAuthenticated) {
    return <LoginPage onLogin={() => setIsAuthenticated(true)} />;
  }

  return (
    <AppProvider>
      <div className="layout">
        <aside className="sidebar">
          <div className="sidebar-logo">
            <h2><Settings size={20} color="#FFFFFF" /> TD-Tosca Migration Platform</h2>
          </div>
          <nav className="sidebar-nav">
            {navItems.map(item => (
              <NavLink
                key={item.path}
                to={item.path}
                className={({ isActive }) =>
                  `nav-item ${isActive ? 'active' : ''}`
                }
                end={item.path === '/'}
              >
                <item.icon size={18} />
                {item.label}
              </NavLink>
            ))}
            {/* Compare — external link, opens localhost:6001 in a new tab */}
            <a
              href="http://localhost:6001"
              target="_blank"
              rel="noopener noreferrer"
              className="nav-item"
            >
              <ArrowLeftRight size={18} />
              Compare
            </a>
          </nav>
          <div style={{ padding: '10px 20px', borderTop: '1px solid var(--sidebar-border)', marginTop: 'auto' }}>
            <p style={{ fontSize: '11px', color: 'var(--sidebar-muted)', marginBottom: 8 }}>
              TD-Tosca Migration Platform v2.0
            </p>
            <button
              onClick={handleLogout}
              style={{
                width: '100%', justifyContent: 'center', fontSize: 12,
                background: 'rgba(255,255,255,0.12)', color: '#fff',
                border: '1px solid rgba(255,255,255,0.25)', borderRadius: 6,
                padding: '7px 12px', cursor: 'pointer', display: 'flex',
                alignItems: 'center', gap: 6, fontWeight: 600,
                transition: 'background 0.18s',
              }}
              onMouseOver={e => e.currentTarget.style.background = 'rgba(255,255,255,0.20)'}
              onMouseOut={e  => e.currentTarget.style.background = 'rgba(255,255,255,0.12)'}
            >
              <LogOut size={13} /> Sign Out
            </button>
          </div>
        </aside>

        <main className="main-content">
          <Routes>
            <Route path="/" element={<Dashboard />} />
            <Route path="/crawler" element={<CrawlerPage />} />
            <Route path="/schema" element={<SchemaPage />} />
            <Route path="/requirements" element={<RequirementsPage />} />
            <Route path="/test-cases" element={<TestCasesPage />} />
            <Route path="/playwright" element={<PlaywrightPage />} />
            <Route path="/mobile" element={<MobileAutomationPage />} />
            <Route path="/masking" element={<DataMaskingPage />} />
            <Route path="/simulator" element={<SimulatorPage />} />
          </Routes>
        </main>
      </div>
    </AppProvider>
  );
}

export default App;
