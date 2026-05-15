import { useState, useEffect, useRef, useCallback } from 'react';
import {
  Smartphone, Tablet, Play, Square, Download, GitBranch, Settings2,
  CheckCircle2, XCircle, RefreshCw, Code2,
  ChevronDown, ChevronRight, BarChart3, Shield, CreditCard,
  ArrowLeftRight, Accessibility, Layers, Eye, EyeOff,
  Terminal, FileDown, ListChecks, Activity,
} from 'lucide-react';
import { connectWebSocket } from '../services/api';

const API = import.meta.env.VITE_API_URL || '/api';

// ── TD Bank brand colours ─────────────────────────────────────────────────────
const TD_GREEN       = '#00843D';
const TD_DARK_GREEN  = '#1C4C3B';
const TD_LIGHT_GREEN = '#E8F5EE';
const TD_GRAY        = '#F5F7FA';

// ── Suite meta ────────────────────────────────────────────────────────────────
const SUITE_META = {
  auth:          { color: '#ef4444', bg: 'rgba(239,68,68,0.12)',   icon: Shield         },
  accounts:      { color: '#3b82f6', bg: 'rgba(59,130,246,0.12)',  icon: BarChart3      },
  transfers:     { color: '#10b981', bg: 'rgba(16,185,129,0.12)',  icon: ArrowLeftRight },
  cards:         { color: '#8b5cf6', bg: 'rgba(139,92,246,0.12)', icon: CreditCard     },
  accessibility: { color: '#f59e0b', bg: 'rgba(245,158,11,0.12)', icon: Accessibility  },
};

const IOS_DEVICES = [
  'iPhone 15 Pro', 'iPhone 15', 'iPhone 14 Pro Max', 'iPhone 14',
  'iPhone 13', 'iPhone SE (3rd gen)', 'iPad Pro 12.9"', 'iPad Air 5',
];
const ANDROID_DEVICES = [
  'Pixel 8 Pro', 'Pixel 7', 'Samsung Galaxy S24 Ultra', 'Samsung Galaxy S23',
  'OnePlus 12', 'Xiaomi 14', 'Samsung Galaxy Tab S9', 'Google Pixel Fold',
];

const STATUS_COLORS = {
  idle:                    '#94a3b8',
  running:                 '#3b82f6',
  completed:               '#10b981',
  completed_with_failures: '#f59e0b',
  error:                   '#ef4444',
};

function fmtDuration(ms) {
  if (!ms) return '--';
  const s = Math.round(ms / 1000);
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}m ${s % 60}s`;
}
function fmtTime(ts) {
  if (!ts) return '--';
  return new Date(ts).toLocaleString();
}

async function apiFetch(path, opts = {}) {
  const res = await fetch(`${API}${path}`, {
    headers: { 'Content-Type': 'application/json', ...opts.headers },
    ...opts,
  });
  if (!res.ok) {
    const e = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(e.error || 'Request failed');
  }
  return res.json();
}

// ════════════════════════════════════════════════════════════════════════════
//  TD BANK APP SCREENS
// ════════════════════════════════════════════════════════════════════════════

// TD Logo SVG (simplified maple leaf shield)
function TDLogo({ size = 48, white = false }) {
  const fill = white ? '#fff' : TD_GREEN;
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" style={{ display: 'block' }}>
      <circle cx="50" cy="50" r="48" fill={white ? 'rgba(255,255,255,0.2)' : TD_LIGHT_GREEN} />
      <text x="50" y="62" textAnchor="middle" fontSize="38" fontWeight="900"
        fontFamily="Arial, sans-serif" fill={fill}>TD</text>
      {/* maple leaf accent */}
      <path d="M50 20 L54 28 L63 28 L56 34 L59 43 L50 37 L41 43 L44 34 L37 28 L46 28 Z"
        fill={fill} opacity="0.35" />
    </svg>
  );
}

// ── Screen: Splash ───────────────────────────────────────────────────────────
function SplashScreen() {
  return (
    <div style={{
      flex: 1, background: `linear-gradient(160deg, ${TD_GREEN} 0%, ${TD_DARK_GREEN} 100%)`,
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 16,
    }}>
      <TDLogo size={80} white />
      <div style={{ color: '#fff', fontSize: 26, fontWeight: 800, letterSpacing: 1 }}>TD Bank</div>
      <div style={{ color: 'rgba(255,255,255,0.7)', fontSize: 13 }}>America's Most Convenient Bank®</div>
      <div style={{ marginTop: 40, display: 'flex', gap: 6 }}>
        {[0,1,2].map(i => (
          <div key={i} style={{
            width: 8, height: 8, borderRadius: '50%',
            background: i === 1 ? '#fff' : 'rgba(255,255,255,0.4)',
            animation: `pulse 1.2s ${i * 0.4}s infinite`,
          }} />
        ))}
      </div>
    </div>
  );
}

// ── Screen: Login ────────────────────────────────────────────────────────────
function LoginScreen() {
  return (
    <div style={{ flex: 1, background: '#fff', display: 'flex', flexDirection: 'column' }}>
      {/* Header */}
      <div style={{
        background: `linear-gradient(135deg, ${TD_GREEN}, ${TD_DARK_GREEN})`,
        padding: '28px 20px 24px', display: 'flex', alignItems: 'center', gap: 10,
      }}>
        <TDLogo size={36} white />
        <div>
          <div style={{ color: '#fff', fontWeight: 800, fontSize: 16 }}>TD Bank</div>
          <div style={{ color: 'rgba(255,255,255,0.8)', fontSize: 10 }}>Secure Sign In</div>
        </div>
      </div>

      <div style={{ padding: '24px 18px', flex: 1 }}>
        <div style={{ fontSize: 17, fontWeight: 700, color: '#1a1a1a', marginBottom: 4 }}>Welcome back</div>
        <div style={{ fontSize: 12, color: '#666', marginBottom: 22 }}>Sign in to your TD account</div>

        {/* Username */}
        <div style={{ marginBottom: 14 }}>
          <div style={{ fontSize: 11, color: '#555', marginBottom: 5, fontWeight: 600 }}>Username / Email</div>
          <div style={{
            border: `1.5px solid ${TD_GREEN}`, borderRadius: 8, padding: '9px 12px',
            fontSize: 12, color: '#333', background: TD_LIGHT_GREEN,
          }}>testuser@td.com</div>
        </div>

        {/* Password */}
        <div style={{ marginBottom: 20 }}>
          <div style={{ fontSize: 11, color: '#555', marginBottom: 5, fontWeight: 600 }}>Password</div>
          <div style={{
            border: '1.5px solid #ddd', borderRadius: 8, padding: '9px 12px',
            fontSize: 12, color: '#333', letterSpacing: 4,
          }}>••••••••••</div>
        </div>

        {/* Sign In btn */}
        <div style={{
          background: TD_GREEN, borderRadius: 10, padding: '12px',
          textAlign: 'center', color: '#fff', fontWeight: 700, fontSize: 14, marginBottom: 14,
        }}>Sign In</div>

        {/* Biometric */}
        <div style={{ textAlign: 'center', marginBottom: 14 }}>
          <div style={{ fontSize: 11, color: '#888', marginBottom: 8 }}>or use biometrics</div>
          <div style={{ display: 'flex', gap: 16, justifyContent: 'center' }}>
            <div style={{ textAlign: 'center' }}>
              <div style={{
                width: 44, height: 44, borderRadius: 12, border: `2px solid ${TD_GREEN}`,
                display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 4px',
              }}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                  <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm0 3c1.66 0 3 1.34 3 3s-1.34 3-3 3-3-1.34-3-3 1.34-3 3-3zm0 14.2c-2.5 0-4.71-1.28-6-3.22.03-1.99 4-3.08 6-3.08 1.99 0 5.97 1.09 6 3.08-1.29 1.94-3.5 3.22-6 3.22z"
                    fill={TD_GREEN}/>
                </svg>
              </div>
              <div style={{ fontSize: 9, color: '#666' }}>Face ID</div>
            </div>
            <div style={{ textAlign: 'center' }}>
              <div style={{
                width: 44, height: 44, borderRadius: 12, border: `2px solid ${TD_GREEN}`,
                display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 4px',
              }}>
                <svg width="22" height="22" viewBox="0 0 24 24" fill="none">
                  <path d="M17.81 4.47c-.08 0-.16-.02-.23-.06C15.66 3.42 14 3 12.01 3c-1.98 0-3.86.47-5.57 1.41-.24.13-.54.04-.68-.2-.13-.24-.04-.55.2-.68C7.82 2.52 9.86 2 12.01 2c2.13 0 3.99.47 6.03 1.52.25.13.34.43.21.67-.09.18-.26.28-.44.28zM3.5 9.72c-.1 0-.2-.03-.29-.09-.23-.16-.28-.47-.12-.7.87-1.25 1.98-2.23 3.31-2.93C8.44 5.02 10.21 4.5 12 4.5c1.79 0 3.56.52 5.59 1.5 1.33.7 2.44 1.68 3.31 2.93.16.23.11.54-.12.7-.23.16-.54.11-.7-.12-.8-1.14-1.8-2.03-3.01-2.66C15.34 5.99 13.72 5.5 12 5.5c-1.72 0-3.34.49-5.07 1.35-1.21.63-2.21 1.52-3.01 2.66-.09.14-.25.21-.42.21zm6.89 7.1c-.15 0-.31-.06-.41-.2-.16-.22-.1-.54.12-.7.4-.28.7-.67.89-1.1.19-.42.28-.91.28-1.41 0-.28.22-.5.5-.5s.5.22.5.5c0 .61-.12 1.21-.38 1.75-.25.54-.65 1.01-1.14 1.37-.09.06-.2.09-.36.09zM12 22c-.93 0-1.78-.31-2.49-.86-.25-.19-.31-.56-.11-.81.19-.25.56-.3.81-.11.5.38 1.09.58 1.79.58 1.73 0 3.12-1.39 3.12-3.11 0-.28.22-.5.5-.5s.5.22.5.5c0 2.27-1.85 4.11-4.12 4.11z"
                    fill={TD_GREEN}/>
                </svg>
              </div>
              <div style={{ fontSize: 9, color: '#666' }}>Touch ID</div>
            </div>
          </div>
        </div>

        <div style={{ textAlign: 'center', fontSize: 11, color: TD_GREEN }}>Forgot Username or Password?</div>
      </div>

      {/* Bottom nav */}
      <TDBottomNav active="home" />
    </div>
  );
}

// ── Screen: Dashboard ────────────────────────────────────────────────────────
function DashboardScreen({ testTitle }) {
  return (
    <div style={{ flex: 1, background: TD_GRAY, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
      {/* Header */}
      <div style={{
        background: `linear-gradient(135deg, ${TD_GREEN}, ${TD_DARK_GREEN})`,
        padding: '16px 16px 20px',
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <div>
            <div style={{ color: 'rgba(255,255,255,0.8)', fontSize: 11 }}>Good morning,</div>
            <div style={{ color: '#fff', fontWeight: 700, fontSize: 16 }}>John Doe</div>
          </div>
          <div style={{
            width: 36, height: 36, borderRadius: '50%',
            background: 'rgba(255,255,255,0.2)', display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <TDLogo size={28} white />
          </div>
        </div>
        {/* Net Worth card */}
        <div style={{
          background: 'rgba(255,255,255,0.15)', borderRadius: 10, padding: '10px 14px',
        }}>
          <div style={{ color: 'rgba(255,255,255,0.75)', fontSize: 10, marginBottom: 2 }}>Total Balance</div>
          <div style={{ color: '#fff', fontSize: 22, fontWeight: 800 }}>$57,686.78</div>
          <div style={{ color: 'rgba(255,255,255,0.7)', fontSize: 10 }}>↑ 2.4% this month</div>
        </div>
      </div>

      {/* Account cards */}
      <div style={{ padding: '12px 14px 0', overflowY: 'auto', flex: 1 }}>
        <div style={{ fontSize: 12, fontWeight: 700, color: '#333', marginBottom: 8 }}>My Accounts</div>

        {[
          { label: 'TD Chequing', num: '****1234', bal: '$12,456.78', type: 'CHQ' },
          { label: 'TD Savings',  num: '****5678', bal: '$45,230.00', type: 'SAV' },
        ].map(acc => (
          <div key={acc.num} style={{
            background: '#fff', borderRadius: 10, padding: '10px 12px', marginBottom: 8,
            boxShadow: '0 1px 4px rgba(0,0,0,0.08)',
            display: 'flex', alignItems: 'center', gap: 10,
          }}>
            <div style={{
              width: 34, height: 34, borderRadius: 8,
              background: acc.type === 'CHQ' ? TD_LIGHT_GREEN : 'rgba(59,130,246,0.12)',
              display: 'flex', alignItems: 'center', justifyContent: 'center',
              fontSize: 11, fontWeight: 800, color: acc.type === 'CHQ' ? TD_GREEN : '#3b82f6',
            }}>{acc.type}</div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 12, fontWeight: 600, color: '#222' }}>{acc.label}</div>
              <div style={{ fontSize: 10, color: '#888' }}>{acc.num}</div>
            </div>
            <div style={{ textAlign: 'right' }}>
              <div style={{ fontSize: 14, fontWeight: 700, color: '#1a1a1a' }}>{acc.bal}</div>
              <div style={{ fontSize: 9, color: TD_GREEN }}>Available</div>
            </div>
          </div>
        ))}

        {/* Quick actions */}
        <div style={{ fontSize: 12, fontWeight: 700, color: '#333', margin: '10px 0 8px' }}>Quick Actions</div>
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 8, marginBottom: 10 }}>
          {[
            { label: 'Transfer', emoji: '↔️' },
            { label: 'Pay Bills', emoji: '📄' },
            { label: 'Deposit', emoji: '📷' },
            { label: 'ATM', emoji: '📍' },
          ].map(a => (
            <div key={a.label} style={{
              background: '#fff', borderRadius: 10, padding: '10px 4px', textAlign: 'center',
              boxShadow: '0 1px 4px rgba(0,0,0,0.06)',
            }}>
              <div style={{ fontSize: 18, marginBottom: 3 }}>{a.emoji}</div>
              <div style={{ fontSize: 9, color: '#555', fontWeight: 600 }}>{a.label}</div>
            </div>
          ))}
        </div>

        {/* Test indicator */}
        {testTitle && (
          <div style={{
            background: '#fff3cd', borderRadius: 8, padding: '6px 10px',
            border: '1px solid #f59e0b', fontSize: 9, color: '#92400e',
            display: 'flex', alignItems: 'center', gap: 4,
          }}>
            <div style={{ width: 6, height: 6, borderRadius: '50%', background: '#f59e0b', flexShrink: 0 }} />
            {testTitle}
          </div>
        )}
      </div>

      <TDBottomNav active="home" />
    </div>
  );
}

// ── Screen: Transactions ─────────────────────────────────────────────────────
function TransactionsScreen() {
  const txns = [
    { merchant: 'Starbucks Coffee', cat: '☕', amount: '-$6.75', date: 'Today',     color: '#ef4444' },
    { merchant: 'Amazon.com',       cat: '📦', amount: '-$89.99', date: 'Yesterday', color: '#ef4444' },
    { merchant: 'Direct Deposit',   cat: '💰', amount: '+$3,200.00', date: 'May 5',  color: '#10b981' },
    { merchant: 'Netflix',          cat: '🎬', amount: '-$15.99', date: 'May 4',    color: '#ef4444' },
    { merchant: 'Shell Gas',        cat: '⛽', amount: '-$58.42', date: 'May 3',    color: '#ef4444' },
    { merchant: 'TD e-Transfer',    cat: '↔️', amount: '+$500.00', date: 'May 2',   color: '#10b981' },
  ];
  return (
    <div style={{ flex: 1, background: TD_GRAY, display: 'flex', flexDirection: 'column' }}>
      <div style={{
        background: `linear-gradient(135deg, ${TD_GREEN}, ${TD_DARK_GREEN})`,
        padding: '16px 16px 14px',
        display: 'flex', alignItems: 'center', gap: 10,
      }}>
        <div style={{ color: '#fff', fontSize: 8, opacity: 0.8 }}>‹</div>
        <div style={{ flex: 1 }}>
          <div style={{ color: '#fff', fontWeight: 700, fontSize: 14 }}>TD Chequing ****1234</div>
          <div style={{ color: 'rgba(255,255,255,0.8)', fontSize: 11 }}>Balance: $12,456.78</div>
        </div>
      </div>

      <div style={{ padding: '10px 14px', flex: 1, overflowY: 'auto' }}>
        <div style={{ fontSize: 11, fontWeight: 700, color: '#444', marginBottom: 8 }}>Recent Transactions</div>
        {txns.map((t, i) => (
          <div key={i} style={{
            background: '#fff', borderRadius: 8, padding: '8px 10px', marginBottom: 6,
            display: 'flex', alignItems: 'center', gap: 8,
            boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
          }}>
            <div style={{
              width: 30, height: 30, borderRadius: 8, background: TD_LIGHT_GREEN,
              display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14,
            }}>{t.cat}</div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: '#222' }}>{t.merchant}</div>
              <div style={{ fontSize: 9, color: '#999' }}>{t.date}</div>
            </div>
            <div style={{ fontSize: 12, fontWeight: 700, color: t.color }}>{t.amount}</div>
          </div>
        ))}
      </div>

      <TDBottomNav active="accounts" />
    </div>
  );
}

// ── Screen: Transfer ─────────────────────────────────────────────────────────
function TransferScreen() {
  return (
    <div style={{ flex: 1, background: TD_GRAY, display: 'flex', flexDirection: 'column' }}>
      <div style={{
        background: `linear-gradient(135deg, ${TD_GREEN}, ${TD_DARK_GREEN})`,
        padding: '16px 16px 14px',
      }}>
        <div style={{ color: '#fff', fontWeight: 700, fontSize: 15 }}>Move Money</div>
        <div style={{ color: 'rgba(255,255,255,0.8)', fontSize: 10 }}>Transfer & Payments</div>
      </div>

      <div style={{ padding: '14px 14px', flex: 1 }}>
        {/* From */}
        <div style={{ marginBottom: 12 }}>
          <div style={{ fontSize: 10, color: '#666', fontWeight: 600, marginBottom: 5 }}>FROM</div>
          <div style={{
            background: '#fff', borderRadius: 10, padding: '10px 12px',
            border: `1.5px solid ${TD_GREEN}`, display: 'flex', justifyContent: 'space-between',
          }}>
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: '#222' }}>TD Chequing</div>
              <div style={{ fontSize: 9, color: '#888' }}>****1234 • $12,456.78</div>
            </div>
            <div style={{ fontSize: 12, color: '#999' }}>▾</div>
          </div>
        </div>

        {/* Arrow */}
        <div style={{ textAlign: 'center', fontSize: 18, color: TD_GREEN, marginBottom: 8 }}>⇅</div>

        {/* To */}
        <div style={{ marginBottom: 14 }}>
          <div style={{ fontSize: 10, color: '#666', fontWeight: 600, marginBottom: 5 }}>TO</div>
          <div style={{
            background: '#fff', borderRadius: 10, padding: '10px 12px',
            border: '1.5px solid #ddd', display: 'flex', justifyContent: 'space-between',
          }}>
            <div>
              <div style={{ fontSize: 11, fontWeight: 700, color: '#222' }}>TD Savings</div>
              <div style={{ fontSize: 9, color: '#888' }}>****5678 • $45,230.00</div>
            </div>
            <div style={{ fontSize: 12, color: '#999' }}>▾</div>
          </div>
        </div>

        {/* Amount */}
        <div style={{ marginBottom: 14 }}>
          <div style={{ fontSize: 10, color: '#666', fontWeight: 600, marginBottom: 5 }}>AMOUNT</div>
          <div style={{
            background: '#fff', borderRadius: 10, padding: '12px',
            border: `1.5px solid ${TD_GREEN}`, textAlign: 'center',
          }}>
            <div style={{ fontSize: 24, fontWeight: 800, color: '#1a1a1a' }}>$500.00</div>
            <div style={{ fontSize: 9, color: '#888' }}>Enter amount</div>
          </div>
        </div>

        {/* Date */}
        <div style={{ marginBottom: 18 }}>
          <div style={{ fontSize: 10, color: '#666', fontWeight: 600, marginBottom: 5 }}>TRANSFER DATE</div>
          <div style={{
            background: '#fff', borderRadius: 10, padding: '10px 12px',
            border: '1.5px solid #ddd', fontSize: 12, color: '#444',
          }}>Today — Immediate</div>
        </div>

        <div style={{
          background: TD_GREEN, borderRadius: 10, padding: '12px',
          textAlign: 'center', color: '#fff', fontWeight: 700, fontSize: 14,
        }}>Transfer Now</div>
      </div>

      <TDBottomNav active="transfer" />
    </div>
  );
}

// ── Screen: Card Management ──────────────────────────────────────────────────
function CardScreen({ testTitle }) {
  const [locked, setLocked] = useState(false);
  return (
    <div style={{ flex: 1, background: TD_GRAY, display: 'flex', flexDirection: 'column' }}>
      <div style={{
        background: `linear-gradient(135deg, ${TD_GREEN}, ${TD_DARK_GREEN})`,
        padding: '16px 16px 14px',
      }}>
        <div style={{ color: '#fff', fontWeight: 700, fontSize: 15 }}>Card Management</div>
        <div style={{ color: 'rgba(255,255,255,0.8)', fontSize: 10 }}>Controls &amp; Settings</div>
      </div>

      <div style={{ padding: '14px', flex: 1 }}>
        {/* Card visual */}
        <div style={{
          background: `linear-gradient(135deg, ${TD_DARK_GREEN} 0%, ${TD_GREEN} 100%)`,
          borderRadius: 14, padding: '18px 18px', marginBottom: 14,
          boxShadow: '0 6px 20px rgba(0,132,61,0.3)',
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 18 }}>
            <TDLogo size={32} white />
            <div style={{ color: 'rgba(255,255,255,0.9)', fontSize: 10 }}>VISA</div>
          </div>
          <div style={{ color: 'rgba(255,255,255,0.6)', fontSize: 11, letterSpacing: 3, marginBottom: 4 }}>
            •••• •••• •••• 1234
          </div>
          <div style={{ display: 'flex', justifyContent: 'space-between' }}>
            <div>
              <div style={{ color: 'rgba(255,255,255,0.5)', fontSize: 8 }}>CARD HOLDER</div>
              <div style={{ color: '#fff', fontSize: 11, fontWeight: 700 }}>JOHN DOE</div>
            </div>
            <div>
              <div style={{ color: 'rgba(255,255,255,0.5)', fontSize: 8 }}>EXPIRES</div>
              <div style={{ color: '#fff', fontSize: 11, fontWeight: 700 }}>12/27</div>
            </div>
          </div>
          {locked && (
            <div style={{
              position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.6)',
              borderRadius: 14, display: 'flex', alignItems: 'center', justifyContent: 'center',
            }}>
              <div style={{ color: '#fff', fontSize: 11, fontWeight: 700 }}>🔒 CARD LOCKED</div>
            </div>
          )}
        </div>

        {/* Controls */}
        {[
          { icon: locked ? '🔓' : '🔒', label: locked ? 'Unlock Card' : 'Lock Card',  sub: locked ? 'Card is locked' : 'Temporarily disable' },
          { icon: '✈️',  label: 'Travel Notification', sub: 'Set travel plans'    },
          { icon: '📍',  label: 'ATM Limits',           sub: 'Daily: $1,000'       },
          { icon: '🛡️',  label: 'Fraud Alerts',         sub: 'Enabled'             },
        ].map((ctrl, i) => (
          <div key={i} style={{
            background: '#fff', borderRadius: 10, padding: '10px 12px', marginBottom: 8,
            display: 'flex', alignItems: 'center', gap: 10,
            boxShadow: '0 1px 4px rgba(0,0,0,0.06)',
            cursor: 'pointer',
          }} onClick={() => i === 0 && setLocked(l => !l)}>
            <div style={{ fontSize: 18 }}>{ctrl.icon}</div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: '#222' }}>{ctrl.label}</div>
              <div style={{ fontSize: 9, color: '#888' }}>{ctrl.sub}</div>
            </div>
            <div style={{ fontSize: 12, color: '#ccc' }}>›</div>
          </div>
        ))}
      </div>

      <TDBottomNav active="more" />
    </div>
  );
}

// ── Screen: Accessibility ────────────────────────────────────────────────────
function AccessibilityScreen() {
  return (
    <div style={{ flex: 1, background: TD_GRAY, display: 'flex', flexDirection: 'column' }}>
      <div style={{
        background: `linear-gradient(135deg, ${TD_GREEN}, ${TD_DARK_GREEN})`,
        padding: '16px 16px 14px',
      }}>
        <div style={{ color: '#fff', fontWeight: 700, fontSize: 15 }}>Accessibility Settings</div>
        <div style={{ color: 'rgba(255,255,255,0.8)', fontSize: 10 }}>ADA / WCAG 2.1 AA Compliance</div>
      </div>
      <div style={{ padding: '14px', flex: 1 }}>
        {[
          { label: 'VoiceOver Support',      on: true,  icon: '🔊' },
          { label: 'Large Text Mode',        on: true,  icon: 'A+' },
          { label: 'High Contrast Mode',     on: false, icon: '🌓' },
          { label: 'Reduce Motion',          on: false, icon: '🎯' },
          { label: 'Screen Curtain',         on: false, icon: '🖥️' },
          { label: 'Color Blind Assist',     on: true,  icon: '🎨' },
        ].map((s, i) => (
          <div key={i} style={{
            background: '#fff', borderRadius: 10, padding: '10px 12px', marginBottom: 8,
            display: 'flex', alignItems: 'center', gap: 10,
            boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
          }}>
            <div style={{
              width: 32, height: 32, borderRadius: 8, background: TD_LIGHT_GREEN,
              display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: 14, fontWeight: 700,
              color: TD_GREEN,
            }}>{s.icon}</div>
            <div style={{ flex: 1 }}>
              <div style={{ fontSize: 11, fontWeight: 600, color: '#222' }}>{s.label}</div>
            </div>
            {/* toggle */}
            <div style={{
              width: 36, height: 20, borderRadius: 10,
              background: s.on ? TD_GREEN : '#ccc',
              position: 'relative',
            }}>
              <div style={{
                position: 'absolute', top: 2, left: s.on ? 18 : 2,
                width: 16, height: 16, borderRadius: '50%', background: '#fff',
                transition: 'left 0.2s',
              }} />
            </div>
          </div>
        ))}
      </div>
      <TDBottomNav active="more" />
    </div>
  );
}

// ── Screen: Pass ─────────────────────────────────────────────────────────────
function PassScreen({ message }) {
  return (
    <div style={{
      flex: 1,
      background: 'linear-gradient(160deg, #065f46 0%, #10b981 100%)',
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12,
    }}>
      <div style={{
        width: 70, height: 70, borderRadius: '50%',
        background: 'rgba(255,255,255,0.2)', border: '3px solid rgba(255,255,255,0.6)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        animation: 'popIn 0.3s ease-out',
      }}>
        <svg width="36" height="36" viewBox="0 0 24 24" fill="none">
          <path d="M9 12l2 2 4-4" stroke="#fff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round"/>
          <circle cx="12" cy="12" r="9" stroke="#fff" strokeWidth="2"/>
        </svg>
      </div>
      <div style={{ color: '#fff', fontSize: 18, fontWeight: 800 }}>TEST PASSED</div>
      <div style={{ color: 'rgba(255,255,255,0.8)', fontSize: 11, textAlign: 'center', padding: '0 20px' }}>
        {message || 'Verification successful'}
      </div>
      <TDLogo size={40} white />
    </div>
  );
}

// ── Screen: Fail ─────────────────────────────────────────────────────────────
function FailScreen({ message }) {
  return (
    <div style={{
      flex: 1,
      background: 'linear-gradient(160deg, #7f1d1d 0%, #ef4444 100%)',
      display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 12,
    }}>
      <div style={{
        width: 70, height: 70, borderRadius: '50%',
        background: 'rgba(255,255,255,0.2)', border: '3px solid rgba(255,255,255,0.6)',
        display: 'flex', alignItems: 'center', justifyContent: 'center',
      }}>
        <svg width="36" height="36" viewBox="0 0 24 24" fill="none">
          <path d="M15 9l-6 6M9 9l6 6" stroke="#fff" strokeWidth="2.5" strokeLinecap="round"/>
          <circle cx="12" cy="12" r="9" stroke="#fff" strokeWidth="2"/>
        </svg>
      </div>
      <div style={{ color: '#fff', fontSize: 18, fontWeight: 800 }}>TEST FAILED</div>
      <div style={{ color: 'rgba(255,255,255,0.8)', fontSize: 11, textAlign: 'center', padding: '0 20px' }}>
        {message || 'Assertion failed'}
      </div>
      <TDLogo size={40} white />
    </div>
  );
}

// ── TD Bottom Navigation Bar ──────────────────────────────────────────────────
function TDBottomNav({ active }) {
  const items = [
    { id: 'home',     emoji: '🏠', label: 'Home'      },
    { id: 'transfer', emoji: '↔️', label: 'Move Money' },
    { id: 'pay',      emoji: '📄', label: 'Pay Bills'  },
    { id: 'accounts', emoji: '📊', label: 'Accounts'   },
    { id: 'more',     emoji: '⋯',  label: 'More'       },
  ];
  return (
    <div style={{
      display: 'flex', borderTop: '1px solid #e8e8e8', background: '#fff',
      paddingBottom: 4,
    }}>
      {items.map(it => (
        <div key={it.id} style={{
          flex: 1, textAlign: 'center', paddingTop: 8,
          borderTop: active === it.id ? `2px solid ${TD_GREEN}` : '2px solid transparent',
        }}>
          <div style={{ fontSize: 16, marginBottom: 2 }}>{it.emoji}</div>
          <div style={{
            fontSize: 8, fontWeight: active === it.id ? 700 : 400,
            color: active === it.id ? TD_GREEN : '#999',
          }}>{it.label}</div>
        </div>
      ))}
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════════
//  PHONE FRAME
// ════════════════════════════════════════════════════════════════════════════

function iOSStatusBar(time) {
  return (
    <div style={{
      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
      padding: '4px 18px 0', background: 'transparent', zIndex: 10, position: 'relative',
    }}>
      <div style={{ fontSize: 10, fontWeight: 700, color: '#fff' }}>{time}</div>
      {/* Dynamic Island */}
      <div style={{
        position: 'absolute', left: '50%', transform: 'translateX(-50%)',
        width: 80, height: 22, background: '#000',
        borderRadius: 11, top: 4,
      }} />
      <div style={{ display: 'flex', gap: 5, alignItems: 'center' }}>
        <div style={{ fontSize: 9, color: '#fff' }}>●●●●</div>
        <div style={{ fontSize: 9, color: '#fff' }}>WiFi</div>
        <div style={{
          width: 20, height: 10, border: '1.5px solid #fff', borderRadius: 2.5,
          display: 'flex', alignItems: 'center', padding: '1.5px',
        }}>
          <div style={{ width: '75%', height: '100%', background: '#4ade80', borderRadius: 1 }} />
        </div>
      </div>
    </div>
  );
}

function AndroidStatusBar(time) {
  return (
    <div style={{
      display: 'flex', justifyContent: 'space-between', alignItems: 'center',
      padding: '6px 14px 2px', background: 'transparent',
    }}>
      <div style={{ fontSize: 10, fontWeight: 700, color: '#fff' }}>{time}</div>
      {/* Punch hole */}
      <div style={{
        position: 'absolute', left: '50%', transform: 'translateX(-50%)',
        width: 14, height: 14, background: '#000', borderRadius: '50%', top: 8,
      }} />
      <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
        <div style={{ fontSize: 9, color: '#fff' }}>WiFi</div>
        <div style={{ fontSize: 9, color: '#fff' }}>75%</div>
      </div>
    </div>
  );
}

function PhoneMockup({ platform, screen, testTitle, currentTest, passCount, failCount, totalCount }) {
  const [time, setTime] = useState(() => new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
  useEffect(() => {
    const id = setInterval(() => {
      setTime(new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }));
    }, 30000);
    return () => clearInterval(id);
  }, []);

  const isIOS = platform === 'iOS';

  const screenMap = {
    splash:          <SplashScreen />,
    login:           <LoginScreen />,
    dashboard:       <DashboardScreen testTitle={testTitle} />,
    transactions:    <TransactionsScreen />,
    transfer:        <TransferScreen />,
    card:            <CardScreen testTitle={testTitle} />,
    accessibility:   <AccessibilityScreen />,
    pass:            <PassScreen message={testTitle} />,
    fail:            <FailScreen message={testTitle} />,
  };

  const screenEl = screenMap[screen] || <DashboardScreen testTitle={testTitle} />;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16 }}>
      {/* Phone outer shell */}
      <div style={{
        width: 235,
        background: isIOS ? 'linear-gradient(145deg, #2a2a2a, #1a1a1a)' : 'linear-gradient(145deg, #1e1e1e, #111)',
        borderRadius: isIOS ? 44 : 36,
        padding: isIOS ? '12px 6px' : '10px 6px',
        boxShadow: '0 30px 60px rgba(0,0,0,0.5), 0 0 0 1px rgba(255,255,255,0.08), inset 0 1px 1px rgba(255,255,255,0.1)',
        position: 'relative',
      }}>
        {/* Side buttons — volume (left) */}
        <div style={{
          position: 'absolute', left: -3, top: isIOS ? 80 : 70,
          width: 3, borderRadius: '3px 0 0 3px',
          background: 'linear-gradient(180deg, #3a3a3a, #222)',
        }}>
          <div style={{ height: isIOS ? 30 : 0, background: 'transparent' }} />
          <div style={{ height: 26, background: '#3a3a3a', borderRadius: '2px 0 0 2px', marginBottom: 6 }} />
          <div style={{ height: 26, background: '#3a3a3a', borderRadius: '2px 0 0 2px', marginBottom: 6 }} />
          {isIOS && <div style={{ height: 40, background: '#3a3a3a', borderRadius: '2px 0 0 2px' }} />}
        </div>
        {/* Side button — power (right) */}
        <div style={{
          position: 'absolute', right: -3, top: 100,
          width: 3, height: isIOS ? 60 : 50, background: '#3a3a3a', borderRadius: '0 2px 2px 0',
        }} />

        {/* Screen bezel */}
        <div style={{
          background: '#000',
          borderRadius: isIOS ? 36 : 28,
          overflow: 'hidden',
          position: 'relative',
        }}>
          {/* Status bar (inside screen, over first content) */}
          <div style={{ position: 'relative', background: 'transparent', zIndex: 10 }}>
            {isIOS ? iOSStatusBar(time) : AndroidStatusBar(time)}
          </div>

          {/* App content */}
          <div style={{
            height: 490,
            display: 'flex', flexDirection: 'column',
            overflowY: 'hidden',
            position: 'relative',
          }}>
            {screenEl}
          </div>

          {/* Home indicator (iOS) */}
          {isIOS && (
            <div style={{
              background: '#000', padding: '8px 0 6px', display: 'flex', justifyContent: 'center',
            }}>
              <div style={{
                width: 90, height: 4, borderRadius: 2,
                background: 'rgba(255,255,255,0.3)',
              }} />
            </div>
          )}
          {/* Nav bar (Android) */}
          {!isIOS && (
            <div style={{
              background: '#000', padding: '6px 0', display: 'flex',
              justifyContent: 'center', gap: 28, alignItems: 'center',
            }}>
              {['‹', '○', '■'].map((c, i) => (
                <div key={i} style={{ color: 'rgba(255,255,255,0.4)', fontSize: 14 }}>{c}</div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Live test stats below phone */}
      <div style={{ width: 235 }}>
        {currentTest && (
          <div style={{
            background: '#0f172a', borderRadius: 10, padding: '10px 12px',
            border: '1px solid #1e293b', marginBottom: 8,
          }}>
            <div style={{ fontSize: 9, color: '#64748b', marginBottom: 3, fontFamily: 'monospace' }}>RUNNING TEST</div>
            <div style={{ fontSize: 11, color: '#e2e8f0', fontWeight: 600, lineHeight: 1.3 }}>{currentTest}</div>
          </div>
        )}
        <div style={{ display: 'flex', gap: 6 }}>
          <div style={{
            flex: 1, background: '#052e16', borderRadius: 8, padding: '6px 8px', textAlign: 'center',
            border: '1px solid #14532d',
          }}>
            <div style={{ fontSize: 18, fontWeight: 800, color: '#4ade80' }}>{passCount}</div>
            <div style={{ fontSize: 9, color: '#4ade80' }}>PASS</div>
          </div>
          <div style={{
            flex: 1, background: '#450a0a', borderRadius: 8, padding: '6px 8px', textAlign: 'center',
            border: '1px solid #7f1d1d',
          }}>
            <div style={{ fontSize: 18, fontWeight: 800, color: '#f87171' }}>{failCount}</div>
            <div style={{ fontSize: 9, color: '#f87171' }}>FAIL</div>
          </div>
          <div style={{
            flex: 1, background: '#0c1222', borderRadius: 8, padding: '6px 8px', textAlign: 'center',
            border: '1px solid #1e293b',
          }}>
            <div style={{ fontSize: 18, fontWeight: 800, color: '#94a3b8' }}>{totalCount}</div>
            <div style={{ fontSize: 9, color: '#94a3b8' }}>TOTAL</div>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Screen inference from log message ────────────────────────────────────────
function logToScreen(message) {
  const m = (message || '').toLowerCase();
  if (m.includes('launching') || m.includes('launch') || m.includes('app launched') || m.includes('splash')) return 'splash';
  if (m.includes('sign in') || m.includes('login') || m.includes('credential') || m.includes('password') || m.includes('auth') || m.includes('biometric') || m.includes('face id') || m.includes('touch id') || m.includes('otp') || m.includes('mfa')) return 'login';
  if (m.includes('transfer') || m.includes('payment') || m.includes('bill pay') || m.includes('zelle') || m.includes('deposit') || m.includes('wire')) return 'transfer';
  if (m.includes('card') || m.includes('lock') || m.includes('unlock') || m.includes('pin') || m.includes('apple pay') || m.includes('google pay')) return 'card';
  if (m.includes('transaction') || m.includes('history') || m.includes('statement') || m.includes('balance') || m.includes('account')) return 'transactions';
  if (m.includes('accessib') || m.includes('wcag') || m.includes('voiceover') || m.includes('talkback') || m.includes('contrast') || m.includes('compliance') || m.includes('gdpr') || m.includes('ccpa')) return 'accessibility';
  if (m.includes('dashboard') || m.includes('home screen') || m.includes('home page') || m.includes('overview')) return 'dashboard';
  if (m.includes('✅') || (m.includes('pass') && !m.includes('password'))) return 'pass';
  if (m.includes('✗') || m.includes('failed') || m.includes('error:')) return 'fail';
  return null;
}

// ════════════════════════════════════════════════════════════════════════════
//  SUITE CARD
// ════════════════════════════════════════════════════════════════════════════
function SuiteCard({ suite, selected, onToggle, onGenerateScript, generatingScript, scriptReady, scriptLines }) {
  const [expanded, setExpanded] = useState(false);
  const meta = SUITE_META[suite.id] || { color: '#64748b', bg: 'rgba(100,116,139,0.12)', icon: Layers };
  const Icon = meta.icon;

  const typeCounts = {};
  suite.scenarios.forEach(s => { typeCounts[s.type] = (typeCounts[s.type] || 0) + 1; });

  return (
    <div style={{
      border: `2px solid ${selected ? meta.color : 'var(--border)'}`,
      borderRadius: 12, background: selected ? meta.bg : 'var(--card)',
      transition: 'all 0.2s', overflow: 'hidden',
    }}>
      <div style={{ padding: '16px 20px', display: 'flex', alignItems: 'center', gap: 12 }}>
        <div style={{ cursor: 'pointer' }} onClick={() => onToggle(suite.id)}>
          <div style={{
            width: 44, height: 44, borderRadius: 10, background: meta.bg,
            border: `2px solid ${meta.color}`,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <Icon size={22} color={meta.color} />
          </div>
        </div>
        <div style={{ flex: 1, cursor: 'pointer' }} onClick={() => onToggle(suite.id)}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 2 }}>
            <strong style={{ fontSize: 15, color: 'var(--text)' }}>{suite.name}</strong>
            <span style={{
              fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 20,
              background: meta.color, color: '#fff',
            }}>{suite.scenarios.length} tests</span>
            {scriptReady && (
              <span style={{ fontSize: 11, padding: '2px 8px', borderRadius: 20, background: '#10b981', color: '#fff' }}>
                Script ready • {scriptLines}L
              </span>
            )}
          </div>
          <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>{suite.description}</div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <input type="checkbox" checked={selected} onChange={() => onToggle(suite.id)}
            style={{ width: 18, height: 18, cursor: 'pointer', accentColor: meta.color }} />
          <button onClick={() => setExpanded(e => !e)}
            style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted)', padding: 4 }}>
            {expanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
          </button>
        </div>
      </div>

      <div style={{ padding: '0 20px 12px', display: 'flex', gap: 6, flexWrap: 'wrap' }}>
        {Object.entries(typeCounts).map(([type, count]) => (
          <span key={type} style={{
            fontSize: 11, padding: '2px 8px', borderRadius: 20,
            background: 'var(--bg)', border: '1px solid var(--border)', color: 'var(--text-muted)',
          }}>{type}: {count}</span>
        ))}
        <span style={{ fontSize: 11, padding: '2px 6px', color: 'var(--text-muted)' }}>
          ~{Math.round(suite.estimatedDurationSec / 60)}m est.
        </span>
      </div>

      <div style={{ padding: '0 20px 14px', display: 'flex', gap: 8 }}>
        <button className="btn-secondary btn-sm" onClick={() => onGenerateScript(suite.id)}
          disabled={generatingScript} style={{ fontSize: 12 }}>
          {generatingScript
            ? <><RefreshCw size={12} className="spin" /> Generating…</>
            : <><Code2 size={12} /> Generate Appium Script</>}
        </button>
      </div>

      {expanded && (
        <div style={{ borderTop: '1px solid var(--border)', maxHeight: 300, overflowY: 'auto' }}>
          {suite.scenarios.map((s, i) => (
            <div key={s.id} style={{
              display: 'flex', alignItems: 'center', gap: 10, padding: '6px 20px', fontSize: 12,
              background: i % 2 === 0 ? 'transparent' : 'rgba(0,0,0,0.03)',
            }}>
              <span style={{ minWidth: 72, fontFamily: 'monospace', fontWeight: 700, color: meta.color, fontSize: 11 }}>{s.id}</span>
              <span style={{ flex: 1, color: 'var(--text)' }}>{s.title}</span>
              <span style={{
                fontSize: 10, padding: '1px 6px', borderRadius: 10,
                background: s.priority === 'Critical' ? '#ef444433' : s.priority === 'High' ? '#f59e0b33' : '#94a3b833',
                color: s.priority === 'Critical' ? '#ef4444' : s.priority === 'High' ? '#f59e0b' : '#94a3b8',
              }}>{s.priority}</span>
              <span style={{ fontSize: 10, padding: '1px 6px', borderRadius: 10, background: 'var(--bg)', color: 'var(--text-muted)' }}>
                {s.type}
              </span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

// ── LogEntry ──────────────────────────────────────────────────────────────────
function LogEntry({ entry }) {
  const colors = { success: '#10b981', error: '#ef4444', warn: '#f59e0b', info: '#94a3b8' };
  return (
    <div style={{ display: 'flex', gap: 10, padding: '2px 0', fontFamily: 'monospace', fontSize: 12, lineHeight: 1.5 }}>
      <span style={{ color: '#4a5568', minWidth: 80 }}>
        {new Date(entry.ts || Date.now()).toLocaleTimeString()}
      </span>
      <span style={{ color: colors[entry.level] || '#94a3b8' }}>{entry.message}</span>
    </div>
  );
}

function StatBox({ label, value, color }) {
  return (
    <div style={{
      textAlign: 'center', padding: '14px 20px', borderRadius: 10,
      background: 'var(--bg)', border: '1px solid var(--border)',
    }}>
      <div style={{ fontSize: 28, fontWeight: 800, color: color || 'var(--text)' }}>{value ?? '--'}</div>
      <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>{label}</div>
    </div>
  );
}

function HistoryCard({ exec, onDownloadReport }) {
  const [open, setOpen] = useState(false);
  const statusColor = STATUS_COLORS[exec.status] || '#94a3b8';
  const passRate = exec.summary?.total
    ? Math.round((exec.summary.passed / exec.summary.total) * 100) : 0;

  return (
    <div style={{ border: '1px solid var(--border)', borderRadius: 10, overflow: 'hidden', background: 'var(--card)', marginBottom: 8 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12, padding: '12px 16px', cursor: 'pointer' }}
        onClick={() => setOpen(o => !o)}>
        <div style={{ width: 10, height: 10, borderRadius: '50%', background: statusColor, flexShrink: 0 }} />
        <div style={{ flex: 1 }}>
          <div style={{ fontWeight: 600, fontSize: 13, color: 'var(--text)', marginBottom: 2 }}>
            {exec.platform} • {exec.deviceName || '--'} • v{exec.appVersion || '--'}
          </div>
          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            {fmtTime(exec.startTime)} | {fmtDuration(exec.duration)} | {exec.suiteNames?.join(', ') || '--'}
          </div>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <div style={{ width: 80, height: 6, borderRadius: 3, background: 'var(--bg)', overflow: 'hidden' }}>
            <div style={{ height: '100%', width: `${passRate}%`, borderRadius: 3,
              background: passRate >= 80 ? '#10b981' : passRate >= 60 ? '#f59e0b' : '#ef4444' }} />
          </div>
          <span style={{ fontSize: 12, fontWeight: 700, color: passRate >= 80 ? '#10b981' : '#f59e0b' }}>{passRate}%</span>
        </div>
        <div style={{ fontSize: 11, color: 'var(--text-muted)', minWidth: 70, textAlign: 'right' }}>
          {exec.summary?.total || 0} tests
        </div>
        {open ? <ChevronDown size={14} /> : <ChevronRight size={14} />}
      </div>

      {open && (
        <div style={{ borderTop: '1px solid var(--border)', padding: '12px 16px' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 8, marginBottom: 12 }}>
            <StatBox label="Total"   value={exec.summary?.total}   color="var(--text)" />
            <StatBox label="Passed"  value={exec.summary?.passed}  color="#10b981" />
            <StatBox label="Failed"  value={exec.summary?.failed}  color="#ef4444" />
            <StatBox label="Skipped" value={exec.summary?.skipped} color="#f59e0b" />
            <StatBox label="Blocked" value={exec.summary?.blocked} color="#8b5cf6" />
          </div>
          {exec.suiteResults?.map(sr => (
            <div key={sr.suiteId} style={{ padding: '8px 12px', borderRadius: 8, background: 'var(--bg)', marginBottom: 6 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                <span style={{ fontWeight: 600, fontSize: 13 }}>{sr.suiteName}</span>
                <span style={{ fontSize: 12, color: 'var(--text-muted)' }}>{sr.passed}/{sr.total} passed</span>
              </div>
              <div style={{ height: 6, borderRadius: 3, background: 'rgba(0,0,0,0.1)', overflow: 'hidden' }}>
                <div style={{ height: '100%', borderRadius: 3, background: '#10b981',
                  width: sr.total ? `${Math.round((sr.passed / sr.total) * 100)}%` : '0%' }} />
              </div>
            </div>
          ))}
          <div style={{ display: 'flex', gap: 8, marginTop: 10 }}>
            {exec.reportUrl && (
              <a href={exec.reportUrl} target="_blank" rel="noreferrer" className="btn-secondary btn-sm" style={{ fontSize: 12 }}>
                <Activity size={12} /> View Report
              </a>
            )}
            <button className="btn-secondary btn-sm" style={{ fontSize: 12 }} onClick={() => onDownloadReport(exec)}>
              <FileDown size={12} /> Download JSON
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

// ════════════════════════════════════════════════════════════════════════════
//  MAIN PAGE
// ════════════════════════════════════════════════════════════════════════════
export default function MobileAutomationPage() {
  const [activeTab, setActiveTab] = useState('suites');

  // Device config
  const [platform,   setPlatform]   = useState('Android');
  const [deviceName, setDeviceName] = useState('Pixel 7');
  const [osVersion,  setOsVersion]  = useState('14');
  const [appVersion, setAppVersion] = useState('15.3.2');
  const [passRate,   setPassRate]   = useState(88);
  const [appiumHost, setAppiumHost] = useState('127.0.0.1');
  const [appiumPort, setAppiumPort] = useState('4723');

  // Suites
  const [suites,          setSuites]          = useState([]);
  const [suitesLoading,   setSuitesLoading]   = useState(false);
  const [selectedSuites,  setSelectedSuites]  = useState(new Set());
  const [generatedScripts, setGeneratedScripts] = useState({});
  const [generatingScript, setGeneratingScript] = useState(null);
  const [scriptVisible,   setScriptVisible]   = useState(null);

  // Execution
  const [simStatus,   setSimStatus]   = useState('idle');
  const [executionId, setExecutionId] = useState(null);
  const [logs,        setLogs]        = useState([]);
  const [simResult,   setSimResult]   = useState(null);
  const logsEndRef      = useRef(null);
  const logsContainerRef = useRef(null);

  // Phone simulator state
  const [phoneScreen,   setPhoneScreen]   = useState('splash');
  const [phoneTestTitle, setPhoneTestTitle] = useState('');
  const [phoneCurrentTest, setPhoneCurrentTest] = useState('');
  const [phonePassed,   setPhonePassed]   = useState(0);
  const [phoneFailed,   setPhoneFailed]   = useState(0);
  const [phoneTotal,    setPhoneTotal]    = useState(0);
  const screenTimeoutRef  = useRef(null);
  const executionPanelRef = useRef(null); // scroll anchor for the Execution tab

  // History
  const [history,        setHistory]        = useState([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  // GitHub
  const [ghToken,      setGhToken]      = useState('');
  const [ghOwner,      setGhOwner]      = useState('');
  const [ghRepo,       setGhRepo]       = useState('');
  const [ghPushStatus, setGhPushStatus] = useState('idle');
  const [ghPushResult, setGhPushResult] = useState(null);
  const [showGhToken,  setShowGhToken]  = useState(false);

  const wsRef = useRef(null);

  // ── Load suites ───────────────────────────────────────────────────────────
  useEffect(() => {
    (async () => {
      setSuitesLoading(true);
      try {
        const data = await apiFetch('/mobile/suites');
        setSuites(data.suites || []);
        setSelectedSuites(new Set((data.suites || []).map(s => s.id)));
      } catch (err) {
        console.error(err);
      } finally {
        setSuitesLoading(false);
      }
    })();
  }, []);

  // ── Load history ──────────────────────────────────────────────────────────
  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    try {
      const data = await apiFetch('/mobile/executions');
      setHistory(Array.isArray(data) ? data : []);
    } catch (err) {
      console.error(err);
    } finally {
      setHistoryLoading(false);
    }
  }, []);

  useEffect(() => { loadHistory(); }, [loadHistory]);

  // ── Auto-scroll logs — scroll the terminal container, not the page ─────────
  useEffect(() => {
    const el = logsContainerRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [logs]);

  // ── Platform → device reset ───────────────────────────────────────────────
  useEffect(() => {
    const devices = platform === 'iOS' ? IOS_DEVICES : ANDROID_DEVICES;
    setDeviceName(devices[1]);
    setOsVersion(platform === 'iOS' ? '17.0' : '14');
  }, [platform]);

  // ── WebSocket ─────────────────────────────────────────────────────────────
  const connectWs = useCallback(() => {
    if (wsRef.current) { try { wsRef.current.close(); } catch (_) {} }
    wsRef.current = connectWebSocket((data) => {
      if (data.type === 'mobile_started') {
        setSimStatus('running');
        setLogs([]);
        setPhoneScreen('splash');
        setPhonePassed(0); setPhoneFailed(0); setPhoneTotal(0);
        setPhoneCurrentTest(''); setPhoneTestTitle('');
      } else if (data.type === 'mobile_log') {
        const entry = { ts: Date.now(), message: data.message, level: data.level };
        setLogs(prev => [...prev, entry]);

        // Infer phone screen from message
        const inferred = logToScreen(data.message);
        if (inferred) {
          if (inferred === 'pass') {
            setPhoneScreen('pass');
            setPhonePassed(p => p + 1);
            setPhoneTotal(t => t + 1);
            // Return to previous content screen after 1s
            if (screenTimeoutRef.current) clearTimeout(screenTimeoutRef.current);
            screenTimeoutRef.current = setTimeout(() => setPhoneScreen('dashboard'), 1000);
          } else if (inferred === 'fail') {
            setPhoneScreen('fail');
            setPhoneFailed(f => f + 1);
            setPhoneTotal(t => t + 1);
            if (screenTimeoutRef.current) clearTimeout(screenTimeoutRef.current);
            screenTimeoutRef.current = setTimeout(() => setPhoneScreen('dashboard'), 1200);
          } else {
            setPhoneScreen(inferred);
          }
          setPhoneTestTitle(data.message.replace(/^[^\w]*/,'').slice(0, 60));
        }
        // Extract current test name from log
        if (data.message.includes('Running:') || data.message.includes('▶')) {
          const match = data.message.match(/(?:Running:|▶)\s*(.+)/);
          if (match) setPhoneCurrentTest(match[1].trim().slice(0, 55));
        }
      } else if (data.type === 'mobile_complete') {
        setSimStatus(data.summary?.failed > 0 ? 'completed_with_failures' : 'completed');
        setSimResult(data);
        setPhoneScreen('dashboard');
        setPhoneCurrentTest('');
        loadHistory();
      } else if (data.type === 'mobile_error') {
        setSimStatus('error');
        setLogs(prev => [...prev, { ts: Date.now(), message: `ERROR: ${data.error}`, level: 'error' }]);
        setPhoneScreen('fail');
      }
    });
  }, [loadHistory]);

  // ── Handlers ──────────────────────────────────────────────────────────────
  const toggleSuite = (id) => {
    setSelectedSuites(prev => {
      const next = new Set(prev);
      next.has(id) ? next.delete(id) : next.add(id);
      return next;
    });
  };

  const handleGenerateScript = async (suiteId) => {
    setGeneratingScript(suiteId);
    try {
      const data = await apiFetch('/mobile/generate-script', {
        method: 'POST',
        body: JSON.stringify({ suiteId, platform: platform.toLowerCase() }),
      });
      setGeneratedScripts(prev => ({ ...prev, [suiteId]: data }));
    } catch (err) {
      alert(`Script generation failed: ${err.message}`);
    } finally {
      setGeneratingScript(null);
    }
  };

  const handleRunSimulation = async () => {
    const suiteIds = [...selectedSuites];
    if (!suiteIds.length) return alert('Please select at least one suite.');
    connectWs();
    setSimStatus('running');
    setLogs([{ ts: Date.now(), message: '⏳ Sending execution request…', level: 'info' }]);
    setPhoneScreen('splash');
    setPhonePassed(0); setPhoneFailed(0); setPhoneTotal(0);
    setPhoneCurrentTest(''); setPhoneTestTitle('');
    setSimResult(null);
    setActiveTab('console');
    // Scroll execution panel into view after React has painted the tab
    setTimeout(() => {
      executionPanelRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }, 80);
    try {
      const data = await apiFetch('/mobile/run-simulation', {
        method: 'POST',
        body: JSON.stringify({ suiteIds, platform, deviceName, osVersion, appVersion, passRate }),
      });
      setExecutionId(data.executionId);
    } catch (err) {
      setSimStatus('error');
      setLogs(prev => [...prev, { ts: Date.now(), message: `Failed: ${err.message}`, level: 'error' }]);
    }
  };

  const handleDownloadScript = (suiteId) => {
    const script = generatedScripts[suiteId];
    if (!script) return;
    const blob = new Blob([script.scriptContent], { type: 'text/javascript' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${suiteId}-${platform.toLowerCase()}.spec.js`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handleDownloadAllScripts = () => {
    Object.entries(generatedScripts).forEach(([id, script]) => {
      const blob = new Blob([script.scriptContent], { type: 'text/javascript' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url; a.download = `${id}-${platform.toLowerCase()}.spec.js`; a.click();
      URL.revokeObjectURL(url);
    });
  };

  const handleDownloadReport = (exec) => {
    const blob = new Blob([JSON.stringify(exec, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url; a.download = `mobile-report-${exec.id || Date.now()}.json`; a.click();
    URL.revokeObjectURL(url);
  };

  const handleGhPush = async () => {
    const scripts = Object.entries(generatedScripts).map(([suiteId, s]) => ({
      suiteId, suiteName: suites.find(x => x.id === suiteId)?.name || suiteId,
      fileName: `${suiteId}-${platform.toLowerCase()}.spec.js`,
      scriptContent: s.scriptContent, scenarioCount: s.scenarioCount,
    }));
    if (!scripts.length) return alert('No generated scripts. Generate scripts first.');
    if (!ghToken)        return alert('GitHub token is required.');

    setGhPushStatus('pushing'); setGhPushResult(null);
    try {
      const data = await apiFetch('/mobile/push-github', {
        method: 'POST',
        body: JSON.stringify({ token: ghToken, owner: ghOwner || undefined, repo: ghRepo || undefined,
          scripts, executionId, platform: platform.toLowerCase() }),
      });
      setGhPushResult(data);
      setGhPushStatus(data.success ? 'success' : 'error');
    } catch (err) {
      setGhPushResult({ success: false, message: err.message });
      setGhPushStatus('error');
    }
  };

  // ── Derived ───────────────────────────────────────────────────────────────
  const selectedCount  = selectedSuites.size;
  const generatedCount = Object.keys(generatedScripts).length;
  const totalSelected  = suites.filter(s => selectedSuites.has(s.id)).reduce((n, s) => n + s.scenarios.length, 0);

  const TAB_STYLE = (t) => ({
    padding: '8px 18px', borderRadius: 8, border: 'none', cursor: 'pointer',
    fontWeight: 600, fontSize: 13, transition: 'all 0.15s',
    background: activeTab === t ? 'var(--primary)' : 'var(--card)',
    color: activeTab === t ? '#fff' : 'var(--text-muted)',
  });

  return (
    <div style={{ padding: '24px 28px', maxWidth: 1300, margin: '0 auto' }}>

      {/* ── Page header ── */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 24 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <div style={{
            width: 52, height: 52, borderRadius: 14,
            background: `linear-gradient(135deg, ${TD_GREEN}, ${TD_DARK_GREEN})`,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            <TDLogo size={36} white />
          </div>
          <div>
            <h1 style={{ margin: 0, fontSize: 22, fontWeight: 800, color: 'var(--text)' }}>
              TD Bank Mobile Automation
            </h1>
            <p style={{ margin: 0, fontSize: 13, color: 'var(--text-muted)' }}>
              Appium WebdriverIO • Native iOS &amp; Android • 5 Test Suites • 125 Scenarios
            </p>
          </div>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button className="btn-secondary btn-sm" onClick={loadHistory} style={{ fontSize: 12 }}>
            <RefreshCw size={13} /> Refresh
          </button>
          <button
            className="btn-primary"
            onClick={handleRunSimulation}
            disabled={simStatus === 'running' || !selectedCount}
            style={{ display: 'flex', alignItems: 'center', gap: 6 }}
          >
            {simStatus === 'running'
              ? <><RefreshCw size={14} className="spin" /> Executing…</>
              : <><Play size={14} /> Execute {selectedCount} Suite{selectedCount !== 1 ? 's' : ''}</>}
          </button>
        </div>
      </div>

      {/* ── Summary bar ── */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 12, marginBottom: 20 }}>
        {[
          { label: 'Total Suites',    value: suites.length,  color: TD_GREEN  },
          { label: 'Selected',        value: selectedCount,  color: '#8b5cf6' },
          { label: 'Tests Selected',  value: totalSelected,  color: '#10b981' },
          { label: 'Scripts Ready',   value: generatedCount, color: '#f59e0b' },
          { label: 'Past Executions', value: history.length, color: '#94a3b8' },
        ].map(item => (
          <div key={item.label} style={{
            background: 'var(--card)', borderRadius: 10, padding: '12px 16px',
            border: '1px solid var(--border)', textAlign: 'center',
          }}>
            <div style={{ fontSize: 24, fontWeight: 800, color: item.color }}>{item.value}</div>
            <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>{item.label}</div>
          </div>
        ))}
      </div>

      {/* ── Tabs ── */}
      <div style={{ display: 'flex', gap: 6, marginBottom: 20, flexWrap: 'wrap' }}>
        {[
          { id: 'suites',  label: 'Test Suites',      icon: ListChecks  },
          { id: 'device',  label: 'Device Config',    icon: Settings2   },
          { id: 'console', label: 'Execution',         icon: Smartphone  },
          { id: 'results', label: 'Results',          icon: BarChart3   },
          { id: 'github',  label: 'GitHub Push',      icon: GitBranch   },
        ].map(t => {
          const Icon = t.icon;
          return (
            <button key={t.id} style={TAB_STYLE(t.id)} onClick={() => setActiveTab(t.id)}>
              <Icon size={14} style={{ marginRight: 5, verticalAlign: 'middle' }} />
              {t.label}
            </button>
          );
        })}
      </div>

      {/* ════════════════════════════════════════════════════════════════════
           TAB: TEST SUITES
         ════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'suites' && (
        <div>
          <div style={{ display: 'flex', gap: 8, marginBottom: 16, alignItems: 'center' }}>
            <button className="btn-secondary btn-sm" style={{ fontSize: 12 }}
              onClick={() => setSelectedSuites(new Set(suites.map(s => s.id)))}>Select All</button>
            <button className="btn-secondary btn-sm" style={{ fontSize: 12 }}
              onClick={() => setSelectedSuites(new Set())}>Deselect All</button>
            {generatedCount > 0 && (
              <button className="btn-secondary btn-sm" style={{ fontSize: 12, marginLeft: 'auto' }}
                onClick={handleDownloadAllScripts}>
                <Download size={12} /> Download All ({generatedCount})
              </button>
            )}
          </div>

          {suitesLoading ? (
            <div style={{ textAlign: 'center', padding: 60, color: 'var(--text-muted)' }}>
              <RefreshCw size={32} className="spin" style={{ display: 'block', margin: '0 auto 12px' }} />
              <p>Loading TD Bank test suites…</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {suites.map(suite => (
                <SuiteCard
                  key={suite.id} suite={suite}
                  selected={selectedSuites.has(suite.id)} onToggle={toggleSuite}
                  onGenerateScript={handleGenerateScript}
                  generatingScript={generatingScript === suite.id}
                  scriptReady={!!generatedScripts[suite.id]}
                  scriptLines={generatedScripts[suite.id]?.linesOfCode}
                />
              ))}
            </div>
          )}

          {/* Script modal */}
          {scriptVisible && generatedScripts[scriptVisible] && (
            <div style={{
              position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.7)', zIndex: 1000,
              display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20,
            }} onClick={() => setScriptVisible(null)}>
              <div style={{
                background: '#0f172a', borderRadius: 12, width: '85vw', maxHeight: '80vh',
                overflow: 'hidden', display: 'flex', flexDirection: 'column',
              }} onClick={e => e.stopPropagation()}>
                <div style={{
                  display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                  padding: '12px 20px', borderBottom: '1px solid #1e293b',
                }}>
                  <span style={{ color: '#e2e8f0', fontWeight: 600 }}>
                    {scriptVisible}-{platform.toLowerCase()}.spec.js • {generatedScripts[scriptVisible].linesOfCode} lines
                  </span>
                  <div style={{ display: 'flex', gap: 8 }}>
                    <button className="btn-secondary btn-sm" style={{ fontSize: 12 }}
                      onClick={() => handleDownloadScript(scriptVisible)}>
                      <Download size={12} /> Download
                    </button>
                    <button className="btn-secondary btn-sm" style={{ fontSize: 12 }}
                      onClick={() => setScriptVisible(null)}>Close</button>
                  </div>
                </div>
                <pre style={{
                  flex: 1, overflowY: 'auto', padding: '16px 20px', margin: 0,
                  color: '#e2e8f0', fontSize: 12, fontFamily: 'monospace', lineHeight: 1.6,
                }}>{generatedScripts[scriptVisible].scriptContent}</pre>
              </div>
            </div>
          )}

          {generatedCount > 0 && (
            <div style={{ marginTop: 20 }}>
              <h3 style={{ fontSize: 14, fontWeight: 700, color: 'var(--text)', marginBottom: 10 }}>
                Generated Scripts
              </h3>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {Object.keys(generatedScripts).map(id => (
                  <button key={id} className="btn-secondary btn-sm" style={{ fontSize: 12 }}
                    onClick={() => setScriptVisible(id)}>
                    <Eye size={12} /> {id}.spec.js ({generatedScripts[id].linesOfCode}L)
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════
           TAB: DEVICE CONFIG
         ════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'device' && (
        <div style={{ maxWidth: 680 }}>
          <div className="card" style={{ marginBottom: 16 }}>
            <h3 style={{ fontSize: 15, fontWeight: 700, marginBottom: 16, color: 'var(--text)' }}>
              <Smartphone size={16} style={{ marginRight: 6, verticalAlign: 'middle' }} />
              Device Configuration
            </h3>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}>
              {/* Platform */}
              <div>
                <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 6 }}>Platform</label>
                <div style={{ display: 'flex', gap: 8 }}>
                  {['Android', 'iOS'].map(p => (
                    <button key={p} onClick={() => setPlatform(p)} style={{
                      flex: 1, padding: '8px 12px', borderRadius: 8, cursor: 'pointer', fontWeight: 600, fontSize: 13,
                      border: `2px solid ${platform === p ? 'var(--primary)' : 'var(--border)'}`,
                      background: platform === p ? 'rgba(99,102,241,0.15)' : 'var(--card)',
                      color: platform === p ? 'var(--primary)' : 'var(--text-muted)',
                      display: 'flex', alignItems: 'center', gap: 6, justifyContent: 'center',
                    }}>
                      {p === 'iOS' ? <Tablet size={14} /> : <Smartphone size={14} />} {p}
                    </button>
                  ))}
                </div>
              </div>
              {/* Device */}
              <div>
                <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 6 }}>Device</label>
                <select value={deviceName} onChange={e => setDeviceName(e.target.value)} style={{
                  width: '100%', padding: '8px 10px', borderRadius: 8,
                  border: '1px solid var(--border)', background: '#1e293b', color: '#e2e8f0', fontSize: 13,
                }}>
                  {(platform === 'iOS' ? IOS_DEVICES : ANDROID_DEVICES).map(d => (
                    <option key={d} value={d} style={{ background: '#1e293b', color: '#e2e8f0' }}>{d}</option>
                  ))}
                </select>
              </div>
              {/* OS */}
              <div>
                <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 6 }}>OS Version</label>
                <input type="text" value={osVersion} onChange={e => setOsVersion(e.target.value)}
                  style={{ width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border)',
                    background: 'var(--card)', color: 'var(--text)', fontSize: 13, boxSizing: 'border-box' }} />
              </div>
              {/* App */}
              <div>
                <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 6 }}>App Version</label>
                <input type="text" value={appVersion} onChange={e => setAppVersion(e.target.value)}
                  style={{ width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border)',
                    background: 'var(--card)', color: 'var(--text)', fontSize: 13, boxSizing: 'border-box' }} />
              </div>
              {/* Appium Host */}
              <div>
                <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 6 }}>Appium Host</label>
                <input type="text" value={appiumHost} onChange={e => setAppiumHost(e.target.value)}
                  style={{ width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border)',
                    background: 'var(--card)', color: 'var(--text)', fontSize: 13, boxSizing: 'border-box' }} />
              </div>
              {/* Appium Port */}
              <div>
                <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 6 }}>Appium Port</label>
                <input type="text" value={appiumPort} onChange={e => setAppiumPort(e.target.value)}
                  style={{ width: '100%', padding: '8px 10px', borderRadius: 8, border: '1px solid var(--border)',
                    background: 'var(--card)', color: 'var(--text)', fontSize: 13, boxSizing: 'border-box' }} />
              </div>
            </div>
            {/* Pass rate */}
            <div style={{ marginTop: 20 }}>
              <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 8 }}>
                Simulation Pass Rate: <strong style={{ color: 'var(--text)' }}>{passRate}%</strong>
                &nbsp;<span style={{ fontSize: 11, color: 'var(--text-muted)' }}>(simulation mode)</span>
              </label>
              <input type="range" min={50} max={100} value={passRate} onChange={e => setPassRate(Number(e.target.value))}
                style={{ width: '100%', accentColor: passRate >= 80 ? '#10b981' : '#f59e0b' }} />
              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text-muted)' }}>
                <span>50% — high failure</span><span>88% — realistic</span><span>100% — all pass</span>
              </div>
            </div>
          </div>

          {/* Capabilities preview */}
          <div className="card">
            <h3 style={{ fontSize: 14, fontWeight: 700, marginBottom: 12, color: 'var(--text)' }}>
              <Code2 size={14} style={{ marginRight: 6, verticalAlign: 'middle' }} />Capabilities Preview
            </h3>
            <pre style={{
              background: '#0f172a', borderRadius: 8, padding: '14px 16px',
              color: '#e2e8f0', fontSize: 12, fontFamily: 'monospace', overflowX: 'auto', margin: 0,
            }}>
{`const capabilities = {
  platformName: '${platform}',
  'appium:automationName': '${platform === 'iOS' ? 'XCUITest' : 'UiAutomator2'}',
  ${platform === 'iOS'
    ? `'appium:bundleId': 'com.tdbank.ios.mobile',`
    : `'appium:appPackage': 'com.tdbank.android.mobile',\n  'appium:appActivity': '.MainActivity',`}
  'appium:deviceName': '${deviceName}',
  'appium:platformVersion': '${osVersion}',
  'appium:noReset': true,
};

const wdioOptions = {
  hostname: '${appiumHost}',
  port: ${appiumPort},
  path: '/wd/hub',
  capabilities,
};`}
            </pre>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════
           TAB: EXECUTION (Phone Mockup + Live Log)
         ════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'console' && (
        /* Outer wrapper: scroll anchor at top, no overflow on the wrapper itself */
        <div ref={executionPanelRef} style={{ scrollMarginTop: 8 }}>
          <div style={{
            display: 'flex', gap: 24,
            /* Keep phone column sticky so it stays visible while the log scrolls */
            alignItems: 'flex-start',
          }}>

            {/* ── Left: Phone Mockup (sticky) ── */}
            <div style={{
              flexShrink: 0,
              position: 'sticky',
              top: 16,           /* stick 16 px from the top of the scrollable viewport */
              alignSelf: 'flex-start',
            }}>
              {/* Status row */}
              <div style={{ marginBottom: 12, display: 'flex', alignItems: 'center', gap: 8 }}>
                <div style={{
                  width: 10, height: 10, borderRadius: '50%',
                  background: STATUS_COLORS[simStatus] || '#94a3b8',
                  animation: simStatus === 'running' ? 'blink 1s infinite' : 'none',
                  flexShrink: 0,
                }} />
                <span style={{ fontSize: 12, fontWeight: 600, color: 'var(--text)', textTransform: 'capitalize' }}>
                  {simStatus.replace(/_/g, ' ')}
                </span>
                {simStatus === 'running' && (
                  <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                    • {platform} • {deviceName}
                  </span>
                )}
              </div>

              <PhoneMockup
                platform={platform}
                screen={phoneScreen}
                testTitle={phoneTestTitle}
                currentTest={phoneCurrentTest}
                passCount={phonePassed}
                failCount={phoneFailed}
                totalCount={phoneTotal}
              />

              {/* Execute + Compare buttons below phone */}
              <div style={{ width: 235, marginTop: 14 }}>
                <button
                  className="btn-primary"
                  onClick={handleRunSimulation}
                  disabled={simStatus === 'running' || !selectedCount}
                  style={{ width: '100%', justifyContent: 'center', fontSize: 13 }}
                >
                  {simStatus === 'running'
                    ? <><RefreshCw size={14} className="spin" /> Executing…</>
                    : <><Play size={14} /> Execute</>}
                </button>
                {selectedCount > 0 && (
                  <div style={{ fontSize: 11, color: 'var(--text-muted)', textAlign: 'center', marginTop: 6 }}>
                    {selectedCount} suite{selectedCount !== 1 ? 's' : ''} • {totalSelected} tests selected
                  </div>
                )}
              </div>
            </div>

            {/* ── Right: Execution log (scrolls internally, page stays put) ── */}
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--text)', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Terminal size={16} /> Execution Log
                  {executionId && (
                    <span style={{ fontSize: 11, fontFamily: 'monospace', color: 'var(--text-muted)', fontWeight: 400 }}>
                      #{executionId.slice(0, 8)}
                    </span>
                  )}
                  {simStatus === 'running' && (
                    <span style={{
                      fontSize: 10, padding: '2px 8px', borderRadius: 10,
                      background: 'rgba(59,130,246,0.15)', color: '#60a5fa',
                      border: '1px solid rgba(59,130,246,0.3)',
                    }}>
                      ● Live
                    </span>
                  )}
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <span style={{ fontSize: 11, color: 'var(--text-muted)', alignSelf: 'center' }}>
                    {logs.length} lines
                  </span>
                  <button className="btn-secondary btn-sm" style={{ fontSize: 11 }} onClick={() => setLogs([])}>
                    Clear
                  </button>
                </div>
              </div>

              {/* Terminal box — ONLY this element scrolls, not the page */}
              <div ref={logsContainerRef} style={{
                background: '#0a0f1a', borderRadius: 10, border: '1px solid #1e293b',
                /* Fixed height so the box never grows and pushes the page down */
                height: 520,
                overflowY: 'auto',
                overflowX: 'hidden',
                padding: '14px 18px',
                fontFamily: 'monospace',
              }}>
                {logs.length === 0 ? (
                  <div style={{ color: '#4a5568', textAlign: 'center', paddingTop: 80 }}>
                    <Terminal size={28} style={{ display: 'block', margin: '0 auto 10px' }} />
                    <p>No execution started yet.</p>
                    <p style={{ fontSize: 12 }}>Click <strong style={{ color: '#94a3b8' }}>Execute</strong> to begin.</p>
                  </div>
                ) : (
                  logs.map((log, i) => <LogEntry key={i} entry={log} />)
                )}
                <div ref={logsEndRef} />
              </div>

              {/* Results summary — appears below the fixed-height terminal */}
              {simResult && (
                <div style={{ marginTop: 14, display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 8 }}>
                  <StatBox label="Total"   value={simResult.summary?.total}   color="var(--text)" />
                  <StatBox label="Passed"  value={simResult.summary?.passed}  color="#10b981" />
                  <StatBox label="Failed"  value={simResult.summary?.failed}  color="#ef4444" />
                  <StatBox label="Skipped" value={simResult.summary?.skipped} color="#f59e0b" />
                  <StatBox label="Blocked" value={simResult.summary?.blocked} color="#8b5cf6" />
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════
           TAB: RESULTS
         ════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'results' && (
        <div>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 }}>
            <h3 style={{ margin: 0, fontSize: 15, fontWeight: 700, color: 'var(--text)' }}>
              Execution History ({history.length})
            </h3>
            <button className="btn-secondary btn-sm" onClick={loadHistory} style={{ fontSize: 12 }}>
              <RefreshCw size={13} /> Refresh
            </button>
          </div>

          {historyLoading ? (
            <div style={{ textAlign: 'center', padding: 60, color: 'var(--text-muted)' }}>
              <RefreshCw size={28} className="spin" />
              <p>Loading…</p>
            </div>
          ) : history.length === 0 ? (
            <div style={{
              textAlign: 'center', padding: 60, color: 'var(--text-muted)',
              background: 'var(--card)', borderRadius: 12, border: '1px dashed var(--border)',
            }}>
              <Activity size={32} style={{ display: 'block', margin: '0 auto 12px' }} />
              <p>No mobile test executions yet.</p>
            </div>
          ) : (
            <>
              {(() => {
                const agg = history.reduce((acc, e) => ({
                  total:   acc.total   + (e.summary?.total   || 0),
                  passed:  acc.passed  + (e.summary?.passed  || 0),
                  failed:  acc.failed  + (e.summary?.failed  || 0),
                  skipped: acc.skipped + (e.summary?.skipped || 0),
                }), { total: 0, passed: 0, failed: 0, skipped: 0 });
                const rate = agg.total ? Math.round((agg.passed / agg.total) * 100) : 0;
                return (
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(5, 1fr)', gap: 10, marginBottom: 20 }}>
                    <StatBox label="All-time Tests" value={agg.total}   color="var(--text)" />
                    <StatBox label="Total Passed"   value={agg.passed}  color="#10b981" />
                    <StatBox label="Total Failed"   value={agg.failed}  color="#ef4444" />
                    <StatBox label="Total Skipped"  value={agg.skipped} color="#f59e0b" />
                    <StatBox label="Overall Pass %"  value={`${rate}%`}  color={rate >= 80 ? '#10b981' : '#f59e0b'} />
                  </div>
                );
              })()}
              {history.map(exec => (
                <HistoryCard key={exec.id} exec={exec} onDownloadReport={handleDownloadReport} />
              ))}
            </>
          )}
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════
           TAB: GITHUB
         ════════════════════════════════════════════════════════════════════ */}
      {activeTab === 'github' && (
        <div style={{ maxWidth: 720 }}>
          <div className="card" style={{ marginBottom: 16 }}>
            <h3 style={{ fontSize: 15, fontWeight: 700, marginBottom: 16, color: 'var(--text)' }}>
              <GitBranch size={16} style={{ marginRight: 6, verticalAlign: 'middle' }} />
              Push Appium Scripts to GitHub
            </h3>

            <div style={{ marginBottom: 14 }}>
              <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 6 }}>
                GitHub Personal Access Token *
              </label>
              <div style={{ display: 'flex', gap: 8 }}>
                <input type={showGhToken ? 'text' : 'password'} value={ghToken}
                  onChange={e => setGhToken(e.target.value)} placeholder="ghp_xxxxx…"
                  style={{ flex: 1, padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border)',
                    background: 'var(--card)', color: 'var(--text)', fontSize: 13, boxSizing: 'border-box' }} />
                <button className="btn-secondary btn-sm" onClick={() => setShowGhToken(s => !s)} style={{ padding: '8px 10px' }}>
                  {showGhToken ? <EyeOff size={14} /> : <Eye size={14} />}
                </button>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 14 }}>
              <div>
                <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 6 }}>
                  Owner <span style={{ fontSize: 11 }}>(optional)</span>
                </label>
                <input type="text" value={ghOwner} onChange={e => setGhOwner(e.target.value)} placeholder="github-username"
                  style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border)',
                    background: 'var(--card)', color: 'var(--text)', fontSize: 13, boxSizing: 'border-box' }} />
              </div>
              <div>
                <label style={{ fontSize: 12, color: 'var(--text-muted)', display: 'block', marginBottom: 6 }}>
                  Repository <span style={{ fontSize: 11 }}>(optional)</span>
                </label>
                <input type="text" value={ghRepo} onChange={e => setGhRepo(e.target.value)} placeholder="automation-repo"
                  style={{ width: '100%', padding: '8px 12px', borderRadius: 8, border: '1px solid var(--border)',
                    background: 'var(--card)', color: 'var(--text)', fontSize: 13, boxSizing: 'border-box' }} />
              </div>
            </div>

            <div style={{
              padding: '10px 14px', borderRadius: 8, background: 'var(--bg)', border: '1px solid var(--border)',
              marginBottom: 16, fontSize: 13, color: 'var(--text-muted)',
            }}>
              {generatedCount === 0
                ? '⚠️ No generated scripts — generate Appium scripts from Test Suites tab first.'
                : `✅ ${generatedCount} script${generatedCount !== 1 ? 's' : ''} ready to push`
                  + (executionId ? ` • Execution: ${executionId.slice(0, 8)}` : '')}
            </div>

            <button
              className="btn-primary"
              onClick={handleGhPush}
              disabled={ghPushStatus === 'pushing' || !generatedCount || !ghToken}
              style={{ display: 'flex', alignItems: 'center', gap: 6 }}
            >
              {ghPushStatus === 'pushing'
                ? <><RefreshCw size={14} className="spin" /> Pushing…</>
                : <><GitBranch size={14} /> Push {generatedCount} Script{generatedCount !== 1 ? 's' : ''}</>}
            </button>
          </div>

          {ghPushResult && (
            <div style={{
              borderRadius: 12, padding: 20,
              background: ghPushResult.success ? 'rgba(16,185,129,0.1)' : 'rgba(239,68,68,0.1)',
              border: `1px solid ${ghPushResult.success ? '#10b981' : '#ef4444'}`,
              marginBottom: 16,
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 10 }}>
                {ghPushResult.success
                  ? <CheckCircle2 size={20} color="#10b981" />
                  : <XCircle size={20} color="#ef4444" />}
                <strong style={{ color: ghPushResult.success ? '#10b981' : '#ef4444', fontSize: 15 }}>
                  {ghPushResult.success ? 'Push Successful' : 'Push Failed'}
                </strong>
              </div>
              <p style={{ margin: '0 0 10px', fontSize: 13, color: 'var(--text)' }}>{ghPushResult.message}</p>
              {ghPushResult.githubUrl && (
                <a href={ghPushResult.githubUrl} target="_blank" rel="noreferrer" style={{ color: '#3b82f6', fontSize: 13 }}>
                  View on GitHub →
                </a>
              )}
              {ghPushResult.pushedFiles?.length > 0 && (
                <div style={{ marginTop: 12 }}>
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', marginBottom: 6 }}>
                    Files pushed ({ghPushResult.pushedFiles.length}):
                  </div>
                  {ghPushResult.pushedFiles.map(f => (
                    <div key={f} style={{ fontSize: 12, fontFamily: 'monospace', color: '#10b981', padding: '1px 0' }}>✓ {f}</div>
                  ))}
                </div>
              )}
              {ghPushResult.errors?.length > 0 && (
                <div style={{ marginTop: 10 }}>
                  <div style={{ fontSize: 12, color: '#ef4444', marginBottom: 4 }}>Errors:</div>
                  {ghPushResult.errors.map((e, i) => (
                    <div key={i} style={{ fontSize: 12, color: '#ef4444', fontFamily: 'monospace' }}>✗ {e}</div>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="card">
            <h4 style={{ fontSize: 13, fontWeight: 700, marginBottom: 10, color: 'var(--text)' }}>
              Run pushed scripts locally
            </h4>
            <pre style={{
              background: '#0f172a', borderRadius: 8, padding: '12px 16px',
              color: '#e2e8f0', fontSize: 12, fontFamily: 'monospace', margin: 0, overflowX: 'auto',
            }}>
{`# 1. Install dependencies
npm install webdriverio @wdio/appium-service appium

# 2. Install Appium driver
npx appium driver install ${platform === 'iOS' ? 'xcuitest' : 'uiautomator2'}

# 3. Start Appium server
npx appium server --host 127.0.0.1 --port 4723

# 4. Run a specific suite
npx wdio run wdio.conf.js --spec auth-${platform.toLowerCase()}.spec.js

# 5. Run all suites
npx wdio run wdio.conf.js`}
            </pre>
          </div>
        </div>
      )}

      {/* Animations */}
      <style>{`
        @keyframes spin   { from { transform: rotate(0deg); } to { transform: rotate(360deg); } }
        @keyframes blink  { 0%,100%{opacity:1} 50%{opacity:0.3} }
        @keyframes pulse  { 0%,100%{transform:scale(1);opacity:0.6} 50%{transform:scale(1.3);opacity:1} }
        @keyframes popIn  { from{transform:scale(0.5);opacity:0} to{transform:scale(1);opacity:1} }
        .spin { animation: spin 1s linear infinite; }
      `}</style>
    </div>
  );
}
