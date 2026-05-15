/* eslint-disable react-refresh/only-export-components */
import { createContext, useContext, useReducer } from 'react';

const AppContext = createContext(null);

const initialState = {
  crawlResult: null,
  schemaResult: null,
  requirements: null,
  synthesisResult: null,
  crawlProgress: [],
  crawlStatus: 'idle',
  sessionId: null,
  // Playwright automation
  playwrightScript: null,       // generated .spec.js content
  playwrightScriptMeta: null,   // { scenarioCount, typeBreakdown }
  playwrightExecutionId: null,  // current/last execution id
  playwrightResults: null,      // { total, passed, failed, skipped, suites }
  playwrightReportUrl: null,    // URL to open allure/pw report
  playwrightLogs: [],           // execution log entries
  playwrightStatus: 'idle',     // idle | generating | generated | running | passed | completed_with_failures | error
  // Execution history (persisted on server, loaded on mount)
  executionHistory: [],         // [{ id, suiteName, startTime, endTime, duration, status, results, reportUrl, allureAvailable }]
  // Automation Suite Sets
  playwrightSuites: [],         // [{ setNumber, setName, fileName, testCount, testTypes, scriptContent, scenarios, groups }]
  playwrightSuitesStatus: 'idle', // idle | generating | ready | error
  playwrightSuiteMeta: null,    // { totalScenarios, totalSets, typeBreakdown }
  // Framework repository
  frameworkId: null,
  frameworkFiles: [],           // [{ path, content }]
  frameworkStructure: null,
  frameworkMeta: null,
  frameworkStatus: 'idle',      // idle | generating | ready | error
  // GitHub integration
  githubToken: '',
  githubTokenValid: false,
  githubPushStatus: 'idle',     // idle | pushing | success | error
  githubPushResult: null,       // { folderName, githubUrl, pushedFiles, errors }
  githubHistory: [],
  // Data Masking (Delphix)
  maskingEngineConfig: { host: 'localhost', port: 80, username: 'admin', password: '', simulationMode: true },
  maskingEngineStatus: 'idle',  // idle | connecting | connected | error
  maskingEngineInfo: null,
  maskingProfileResult: null,   // profiling findings
  maskingRulesets: [],
  maskingJobs: [],
  maskingActiveJobId: null,
  maskingJobStatus: 'idle',     // idle | running | succeeded | error
  maskingLogs: [],
  maskingComplianceReport: null,
  maskingTeams: [],
};

function appReducer(state, action) {
  switch (action.type) {
    case 'SET_CRAWL_STATUS':
      return { ...state, crawlStatus: action.payload };
    case 'SET_SESSION_ID':
      return { ...state, sessionId: action.payload };
    case 'ADD_CRAWL_PROGRESS':
      return { ...state, crawlProgress: [...state.crawlProgress, action.payload] };
    case 'SET_CRAWL_RESULT':
      return { ...state, crawlResult: action.payload, crawlStatus: 'completed' };
    case 'SET_SCHEMA_RESULT':
      return { ...state, schemaResult: action.payload };
    case 'SET_REQUIREMENTS':
      return { ...state, requirements: action.payload };
    case 'SET_SYNTHESIS_RESULT':
      return { ...state, synthesisResult: action.payload };
    case 'SET_TEST_CASES':
      return { ...state, synthesisResult: action.payload };
    case 'SET_PLAYWRIGHT_SCRIPT':
      return {
        ...state,
        playwrightScript: action.payload.scriptContent,
        playwrightScriptMeta: {
          scenarioCount: action.payload.scenarioCount,
          typeBreakdown: action.payload.typeBreakdown,
        },
        playwrightStatus: 'generated',
      };
    case 'SET_PLAYWRIGHT_STATUS':
      return { ...state, playwrightStatus: action.payload };
    case 'SET_PLAYWRIGHT_EXECUTION_ID':
      return { ...state, playwrightExecutionId: action.payload, playwrightLogs: [], playwrightResults: null };
    case 'ADD_PLAYWRIGHT_LOG':
      return { ...state, playwrightLogs: [...state.playwrightLogs, action.payload] };
    case 'SET_FRAMEWORK':
      return {
        ...state,
        frameworkId: action.payload.frameworkId,
        frameworkFiles: action.payload.files || [],
        frameworkStructure: action.payload.structure || null,
        frameworkMeta: action.payload.meta || null,
        frameworkStatus: 'ready',
      };
    case 'SET_FRAMEWORK_STATUS':
      return { ...state, frameworkStatus: action.payload };
    case 'SET_PLAYWRIGHT_RESULTS':
      return {
        ...state,
        playwrightResults: action.payload.results,
        playwrightReportUrl: action.payload.reportUrl,
        playwrightStatus: action.payload.status || 'completed_with_failures',
      };
    case 'SET_PLAYWRIGHT_SUITES':
      return {
        ...state,
        playwrightSuites: action.payload.suites || [],
        playwrightSuiteMeta: {
          totalScenarios: action.payload.totalScenarios,
          totalSets:      action.payload.totalSets,
          typeBreakdown:  action.payload.typeBreakdown,
        },
        playwrightSuitesStatus: 'ready',
      };
    case 'SET_PLAYWRIGHT_SUITES_STATUS':
      return { ...state, playwrightSuitesStatus: action.payload };
    case 'SET_EXECUTION_HISTORY':
      return { ...state, executionHistory: action.payload };
    case 'ADD_EXECUTION_HISTORY':
      // Prepend new entry, keep list unique by id
      return {
        ...state,
        executionHistory: [action.payload, ...state.executionHistory.filter(e => e.id !== action.payload.id)],
      };
    // ── GitHub ────────────────────────────────────────────────────────────────
    case 'SET_GITHUB_TOKEN':
      return { ...state, githubToken: action.payload };
    case 'SET_GITHUB_TOKEN_VALID':
      return { ...state, githubTokenValid: action.payload };
    case 'SET_GITHUB_PUSH_STATUS':
      return { ...state, githubPushStatus: action.payload };
    case 'SET_GITHUB_PUSH_RESULT':
      return { ...state, githubPushResult: action.payload, githubPushStatus: action.payload ? 'success' : 'idle' };
    case 'SET_GITHUB_HISTORY':
      return { ...state, githubHistory: action.payload };
    // ── Data Masking ──────────────────────────────────────────────────────────
    case 'SET_MASKING_ENGINE_CONFIG':
      return { ...state, maskingEngineConfig: { ...state.maskingEngineConfig, ...action.payload } };
    case 'SET_MASKING_ENGINE_STATUS':
      return { ...state, maskingEngineStatus: action.payload };
    case 'SET_MASKING_ENGINE_INFO':
      return { ...state, maskingEngineInfo: action.payload, maskingEngineStatus: 'connected' };
    case 'SET_MASKING_PROFILE_RESULT':
      return { ...state, maskingProfileResult: action.payload };
    case 'SET_MASKING_RULESETS':
      return { ...state, maskingRulesets: action.payload };
    case 'ADD_MASKING_RULESET':
      return { ...state, maskingRulesets: [...state.maskingRulesets, action.payload] };
    case 'UPDATE_MASKING_RULESET':
      return { ...state, maskingRulesets: state.maskingRulesets.map(r => r.databaseRulesetId === action.payload.databaseRulesetId ? action.payload : r) };
    case 'SET_MASKING_JOBS':
      return { ...state, maskingJobs: action.payload };
    case 'ADD_MASKING_JOB':
      return { ...state, maskingJobs: [...state.maskingJobs, action.payload] };
    case 'SET_MASKING_ACTIVE_JOB':
      return { ...state, maskingActiveJobId: action.payload, maskingLogs: [], maskingJobStatus: 'running' };
    case 'ADD_MASKING_LOG':
      return { ...state, maskingLogs: [...state.maskingLogs, action.payload] };
    case 'SET_MASKING_JOB_STATUS':
      return { ...state, maskingJobStatus: action.payload };
    case 'SET_MASKING_COMPLIANCE_REPORT':
      return { ...state, maskingComplianceReport: action.payload };
    case 'SET_MASKING_TEAMS':
      return { ...state, maskingTeams: action.payload };
    case 'ADD_MASKING_TEAM':
      return { ...state, maskingTeams: [...state.maskingTeams, action.payload] };
    case 'REMOVE_MASKING_TEAM':
      return { ...state, maskingTeams: state.maskingTeams.filter(t => t.id !== action.payload) };
    case 'RESET':
      return { ...initialState };
    case 'SET_CRAWL_ERROR':
      return { ...state, crawlStatus: 'error', crawlError: action.payload };
    case 'RESTORE_EXECUTION':
      return {
        ...state,
        crawlResult: action.payload.crawlResult || state.crawlResult,
        schemaResult: action.payload.schemaResult || state.schemaResult,
        requirements: action.payload.requirements || null,
        synthesisResult: action.payload.synthesisResult || null,
        crawlStatus: action.payload.crawlResult ? 'completed' : state.crawlStatus,
      };
    default:
      return state;
  }
}

export function AppProvider({ children }) {
  const [state, dispatch] = useReducer(appReducer, initialState);

  return (
    <AppContext.Provider value={{ state, dispatch }}>
      {children}
    </AppContext.Provider>
  );
}

export function useAppContext() {
  const context = useContext(AppContext);
  if (!context) throw new Error('useAppContext must be used within AppProvider');
  return context;
}
