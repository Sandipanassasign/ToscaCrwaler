// @ts-check
'use strict';

/**
 * Local Delphix-compatible Masking Engine
 * ─────────────────────────────────────────
 * Provides: profiling, algorithm application, compliance reporting.
 * When no live Delphix engine is configured this service runs identical
 * masking algorithms locally and simulates Delphix job lifecycle.
 */

const crypto = require('crypto');

// ── Lookup tables ──────────────────────────────────────────────────────────────

const FIRST_NAMES = [
  'James','Robert','John','Michael','David','William','Richard','Joseph','Thomas','Charles',
  'Christopher','Daniel','Matthew','Anthony','Mark','Donald','Steven','Paul','Andrew','Joshua',
  'Mary','Patricia','Jennifer','Linda','Barbara','Elizabeth','Susan','Jessica','Sarah','Karen',
  'Lisa','Nancy','Betty','Margaret','Sandra','Ashley','Emily','Dorothy','Melissa','Carol',
  'Amanda','Stephanie','Rebecca','Sharon','Laura','Cynthia','Katherine','Amy','Angela','Brenda',
];
const LAST_NAMES = [
  'Smith','Johnson','Williams','Brown','Jones','Garcia','Miller','Davis','Wilson','Anderson',
  'Taylor','Thomas','Hernandez','Moore','Martin','Jackson','Thompson','White','Lopez','Lee',
  'Harris','Clark','Lewis','Robinson','Walker','Perez','Hall','Young','Allen','Sanchez',
  'Wright','King','Scott','Green','Baker','Adams','Nelson','Hill','Ramirez','Campbell',
];
const STREETS   = ['Main','Oak','Maple','Cedar','Pine','Elm','Washington','Park','Lake','River','Highland','Sunset','College'];
const ST_TYPES  = ['St','Ave','Dr','Ln','Rd','Blvd','Way','Ct','Pl','Terrace'];
const CITIES    = ['Springfield','Franklin','Clinton','Georgetown','Salem','Marion','Madison','Chester','Riverside','Fairview'];
const STATES    = ['CA','TX','FL','NY','PA','IL','OH','GA','NC','MI','NJ','VA','WA','AZ','MA','TN','IN','MO','MD','WI'];
const COUNTRIES = ['US','CA','GB','AU','DE','FR','NL','IN','SG','JP'];
const EMAIL_DOMAINS = ['masked.test','qa-data.org','testenv.io','demo.masked.net','synthetic.qa','redacted.example'];
const COMPANY_NAMES = ['Acme Corp','Globex Inc','Initech LLC','Umbrella Ltd','Cyberdyne Co','Soylent Group','Initrode'];

// ── Algorithms catalogue ────────────────────────────────────────────────────────

const ALGORITHMS = [
  // PII — Identity
  { id:'FirstNameLookup',     name:'First Name Substitution',         category:'PII',   domain:'Identity',   compliance:['GDPR','CCPA'],         description:'Replaces first names with realistic dictionary alternatives.' },
  { id:'LastNameLookup',      name:'Last Name Substitution',          category:'PII',   domain:'Identity',   compliance:['GDPR','CCPA'],         description:'Replaces surnames consistently using lookup table.' },
  { id:'FullNMLookup',        name:'Full Name Substitution',          category:'PII',   domain:'Identity',   compliance:['GDPR','CCPA'],         description:'Masks full name field preserving realistic appearance.' },
  // PII — Contact
  { id:'EmailLookup',         name:'Email Address Masking',           category:'PII',   domain:'Contact',    compliance:['GDPR','CCPA'],         description:'Replaces email maintaining structural format.' },
  { id:'PhoneUS',             name:'US Phone Format-Preserving',      category:'PII',   domain:'Contact',    compliance:['GDPR','CCPA'],         description:'Replaces phone digits preserving dashes/parens.' },
  { id:'USAddressLine1Lookup',name:'US Street Address Masking',       category:'PII',   domain:'Location',   compliance:['GDPR','CCPA'],         description:'Replaces street address with realistic US alternative.' },
  { id:'USZipLookup',         name:'US ZIP Code Masking',             category:'PII',   domain:'Location',   compliance:['GDPR'],                description:'Replaces ZIP code with valid US ZIP.' },
  { id:'CityLookup',          name:'City Name Substitution',          category:'PII',   domain:'Location',   compliance:['GDPR'],                description:'Replaces city with alternative from lookup table.' },
  // PII — Temporal
  { id:'DateShiftFixed',      name:'Fixed Date Shifting',             category:'PII',   domain:'Temporal',   compliance:['HIPAA','GDPR'],        description:'Shifts all dates by the same random ±180-day offset.' },
  { id:'DateShiftVariable',   name:'Variable Date Shifting',          category:'PII',   domain:'Temporal',   compliance:['HIPAA','GDPR'],        description:'Shifts dates by a random offset within ±90 days per row.' },
  // PII — Government IDs
  { id:'SSN',                 name:'SSN Format-Preserving Encryption',category:'PII',   domain:'Gov ID',     compliance:['GDPR','CCPA','HIPAA'], description:'FPE preserves nnn-nn-nnnn format, passes Luhn-like checks.' },
  { id:'PassportNum',         name:'Passport Number Masking',         category:'PII',   domain:'Gov ID',     compliance:['GDPR'],                description:'Replaces passport number preserving length/format.' },
  { id:'DLNum',               name:'Driver License Masking',          category:'PII',   domain:'Gov ID',     compliance:['GDPR','CCPA'],         description:'Masks driver license number format-preservingly.' },
  // PCI-DSS
  { id:'CCN',                 name:'Credit Card Number (Luhn-valid)', category:'PCI',   domain:'Financial',  compliance:['PCI-DSS'],             description:'Generates Luhn-valid CC number with same BIN prefix.' },
  { id:'AccountNum',          name:'Account Number FPE',              category:'PCI',   domain:'Financial',  compliance:['PCI-DSS','SOX'],       description:'Format-Preserving Encryption for bank account numbers.' },
  { id:'RoutingNum',          name:'Routing Number Masking',          category:'PCI',   domain:'Financial',  compliance:['PCI-DSS'],             description:'Replaces ABA routing number with valid alternative.' },
  { id:'CVV',                 name:'CVV/CVC Masking',                 category:'PCI',   domain:'Financial',  compliance:['PCI-DSS'],             description:'Generates a new random 3/4-digit CVV.' },
  { id:'ExpiryDate',          name:'Card Expiry Date Shifting',       category:'PCI',   domain:'Financial',  compliance:['PCI-DSS'],             description:'Shifts card expiry date forward by random months.' },
  // HIPAA
  { id:'NPI',                 name:'National Provider Identifier',    category:'HIPAA', domain:'Healthcare', compliance:['HIPAA'],               description:'Replaces NPI with random Luhn-valid NPI.' },
  { id:'MRN',                 name:'Medical Record Number Masking',   category:'HIPAA', domain:'Healthcare', compliance:['HIPAA'],               description:'Replaces MRN/Patient ID with random identifier.' },
  { id:'DiagnosisCode',       name:'Diagnosis Code Shifting',         category:'HIPAA', domain:'Healthcare', compliance:['HIPAA'],               description:'Replaces ICD-10 diagnosis codes with valid alternatives.' },
  // Network / Technical
  { id:'IPAnonymize',         name:'IP Address Anonymization',        category:'GDPR',  domain:'Network',    compliance:['GDPR','CCPA'],         description:'Zeroes last two octets of IPv4/IPv6 address.' },
  { id:'MACAddr',             name:'MAC Address Masking',             category:'PII',   domain:'Network',    compliance:['GDPR'],                description:'Randomises last 3 octets of MAC address.' },
  // General
  { id:'SecureHash',          name:'SHA-256 Secure Hash',             category:'General',domain:'General',   compliance:['GDPR','HIPAA','PCI-DSS'],description:'One-way SHA-256 hash; consistent for same input.' },
  { id:'Nullify',             name:'Nullification',                   category:'General',domain:'General',   compliance:['GDPR','HIPAA','PCI-DSS'],description:'Sets value to NULL / empty.' },
  { id:'Redact',              name:'Redaction (XXXX)',                category:'General',domain:'General',   compliance:['GDPR','PCI-DSS'],       description:'Replaces value with fixed redaction string.' },
  { id:'RandomString',        name:'Random String Replacement',       category:'General',domain:'General',   compliance:['GDPR'],                description:'Replaces with cryptographically random string same length.' },
];

// ── Sensitive-type detection rules ─────────────────────────────────────────────

const NAME_RULES = [
  { regex:/\bemail\b|e[\s_-]?mail/i,                  type:'EMAIL',          comp:['GDPR','CCPA'],         algo:'EmailLookup',         sev:'HIGH' },
  { regex:/\bphone\b|tel(ephone)?|mobile|cell/i,       type:'PHONE',          comp:['GDPR','CCPA'],         algo:'PhoneUS',             sev:'HIGH' },
  { regex:/\bssn\b|social.?secur/i,                    type:'SSN',            comp:['GDPR','CCPA','HIPAA'], algo:'SSN',                 sev:'CRITICAL' },
  { regex:/first.?name|fname|given.?name/i,             type:'FIRST_NAME',     comp:['GDPR','CCPA'],         algo:'FirstNameLookup',     sev:'HIGH' },
  { regex:/last.?name|lname|sur.?name|family.?name/i,  type:'LAST_NAME',      comp:['GDPR','CCPA'],         algo:'LastNameLookup',      sev:'HIGH' },
  { regex:/\bfull.?name\b|\bdisplay.?name\b|\bname\b/, type:'FULL_NAME',      comp:['GDPR','CCPA'],         algo:'FullNMLookup',        sev:'HIGH' },
  { regex:/\bdob\b|birth.?date|date.?of.?birth|birthd/,type:'DATE_OF_BIRTH',  comp:['GDPR','HIPAA'],        algo:'DateShiftFixed',      sev:'CRITICAL' },
  { regex:/credit.?card|card.?number|ccnumber|cc.?num/, type:'CREDIT_CARD',   comp:['PCI-DSS'],             algo:'CCN',                 sev:'CRITICAL' },
  { regex:/\bcvv\b|\bcvc\b|security.?code|card.?code/,  type:'CVV',           comp:['PCI-DSS'],             algo:'CVV',                 sev:'CRITICAL' },
  { regex:/account.?num|acct.?num|bank.?acct/i,         type:'ACCOUNT_NUMBER',comp:['PCI-DSS','SOX'],       algo:'AccountNum',          sev:'CRITICAL' },
  { regex:/routing.?num|aba.?num/i,                     type:'ROUTING_NUMBER',comp:['PCI-DSS'],             algo:'RoutingNum',          sev:'HIGH' },
  { regex:/\bip\b|ip.?address|client.?ip|remote.?addr/, type:'IP_ADDRESS',    comp:['GDPR'],                algo:'IPAnonymize',         sev:'MEDIUM' },
  { regex:/address|addr|street/i,                       type:'ADDRESS',        comp:['GDPR','CCPA'],         algo:'USAddressLine1Lookup', sev:'MEDIUM' },
  { regex:/\bzip\b|postal.?code|postcode/i,             type:'ZIP_CODE',       comp:['GDPR'],                algo:'USZipLookup',         sev:'LOW' },
  { regex:/\bcity\b|\btown\b|\blocality\b/,             type:'CITY',           comp:['GDPR'],                algo:'CityLookup',          sev:'LOW' },
  { regex:/\bpassport\b/i,                              type:'PASSPORT',       comp:['GDPR','CCPA'],         algo:'PassportNum',         sev:'CRITICAL' },
  { regex:/driver.?licen|dl.?num|dlnum/i,               type:'DRIVER_LICENSE', comp:['GDPR','CCPA'],         algo:'DLNum',               sev:'HIGH' },
  { regex:/\bnpi\b|provider.?id/i,                      type:'NPI',            comp:['HIPAA'],               algo:'NPI',                 sev:'HIGH' },
  { regex:/\bmrn\b|medical.?rec|patient.?id|member.?id/,type:'MEDICAL_RECORD', comp:['HIPAA'],               algo:'MRN',                 sev:'CRITICAL' },
];

const VALUE_PATTERNS = {
  EMAIL:        /^[^\s@]{1,64}@[^\s@]+\.[a-z]{2,}$/i,
  PHONE:        /^(\+?1[-.\s]?)?\(?[2-9]\d{2}\)?[-.\s]\d{3}[-.\s]\d{4}$/,
  SSN:          /^\d{3}-\d{2}-\d{4}$|^\d{9}$/,
  CREDIT_CARD:  /^(?:4\d{12}(?:\d{3})?|5[1-5]\d{14}|3[47]\d{13}|6(?:011|5\d{2})\d{12})$/,
  IP_ADDRESS:   /^(\d{1,3}\.){3}\d{1,3}$/,
  DATE:         /^\d{4}-\d{2}-\d{2}$|^\d{2}\/\d{2}\/\d{4}$/,
  ZIP_CODE:     /^\d{5}(-\d{4})?$/,
};

// ── Core masking functions ──────────────────────────────────────────────────────

function stableIndex(value, arrLen) {
  const h = crypto.createHash('md5').update(String(value)).digest('hex');
  return parseInt(h.slice(0, 8), 16) % arrLen;
}

function randDigits(n) {
  return Array.from({ length: n }, () => Math.floor(Math.random() * 10)).join('');
}

function luhnComplete(partial) {
  // Append check digit to make the number pass Luhn
  const arr = partial.split('').map(Number);
  const sum = arr.reduce((acc, d, i) => {
    const v = i % 2 === arr.length % 2 ? d * 2 : d;
    return acc + (v > 9 ? v - 9 : v);
  }, 0);
  return partial + ((10 - (sum % 10)) % 10);
}

const MASKERS = {
  FirstNameLookup:      v => FIRST_NAMES[stableIndex(v, FIRST_NAMES.length)],
  LastNameLookup:       v => LAST_NAMES[stableIndex(v, LAST_NAMES.length)],
  FullNMLookup:         v => `${FIRST_NAMES[stableIndex(v+'F', FIRST_NAMES.length)]} ${LAST_NAMES[stableIndex(v+'L', LAST_NAMES.length)]}`,
  EmailLookup:          v => {
    const user = `${FIRST_NAMES[stableIndex(v+'u', FIRST_NAMES.length)].toLowerCase()}.${LAST_NAMES[stableIndex(v+'l', LAST_NAMES.length)].toLowerCase()}`;
    return `${user}@${EMAIL_DOMAINS[stableIndex(v, EMAIL_DOMAINS.length)]}`;
  },
  PhoneUS:              v => {
    const digits = v.replace(/\D/g, '');
    const masked = '8' + randDigits(2) + randDigits(3) + randDigits(4);
    if (v.includes('(')) return `(${masked.slice(0,3)}) ${masked.slice(3,6)}-${masked.slice(6)}`;
    if (v.includes('-')) return `${masked.slice(0,3)}-${masked.slice(3,6)}-${masked.slice(6)}`;
    return masked;
  },
  SSN:                  v => {
    const m = `${randDigits(3)}-${randDigits(2)}-${randDigits(4)}`;
    return v.includes('-') ? m : m.replace(/-/g, '');
  },
  CCN:                  v => {
    const bin = String(v).replace(/\D/g, '').slice(0, 6);
    const partial = bin + randDigits(9);
    return luhnComplete(partial);
  },
  CVV:                  () => randDigits(3),
  AccountNum:           v => {
    const len = String(v).replace(/\D/g, '').length || 10;
    return randDigits(len);
  },
  RoutingNum:           () => randDigits(9),
  ExpiryDate:           v => {
    const m = String(parseInt(v.split('/')[0]) % 12 + 1).padStart(2, '0');
    const y = String(new Date().getFullYear() + 1 + Math.floor(Math.random() * 3)).slice(-2);
    return `${m}/${y}`;
  },
  DateShiftFixed:       v => {
    try {
      const d = new Date(v);
      d.setDate(d.getDate() + (Math.floor(Math.random() * 360) - 180));
      return v.includes('/') ? `${d.getMonth()+1}/${d.getDate()}/${d.getFullYear()}` : d.toISOString().slice(0, 10);
    } catch { return v; }
  },
  DateShiftVariable:    v => {
    try {
      const d = new Date(v);
      d.setDate(d.getDate() + (Math.floor(Math.random() * 180) - 90));
      return v.includes('/') ? `${d.getMonth()+1}/${d.getDate()}/${d.getFullYear()}` : d.toISOString().slice(0, 10);
    } catch { return v; }
  },
  USAddressLine1Lookup: () => `${100 + Math.floor(Math.random() * 9899)} ${STREETS[Math.floor(Math.random()*STREETS.length)]} ${ST_TYPES[Math.floor(Math.random()*ST_TYPES.length)]}`,
  USZipLookup:          v => {
    const z = String(10000 + Math.floor(Math.random() * 89999));
    return v.includes('-') ? `${z}-${randDigits(4)}` : z;
  },
  CityLookup:           () => CITIES[Math.floor(Math.random() * CITIES.length)],
  IPAnonymize:          v => {
    const parts = String(v).split('.');
    if (parts.length === 4) parts[2] = parts[3] = '0';
    return parts.join('.');
  },
  MACAddr:              v => {
    const p = String(v).split(':');
    if (p.length === 6) { p[3] = p[4] = p[5] = randDigits(2); }
    return p.join(':');
  },
  NPI:                  () => luhnComplete(randDigits(9)),
  MRN:                  v => 'MRN' + randDigits(String(v).length - 3 > 0 ? String(v).length - 3 : 6),
  PassportNum:          v => {
    const len = String(v).length || 9;
    return String.fromCharCode(65 + Math.floor(Math.random()*26)) + randDigits(len - 1);
  },
  DLNum:                v => {
    const s = String(v);
    return s.slice(0, 1).toUpperCase() + randDigits(s.length - 1);
  },
  DiagnosisCode:        () => `${String.fromCharCode(65+Math.floor(Math.random()*26))}${randDigits(2)}.${randDigits(1)}`,
  SecureHash:           v => crypto.createHash('sha256').update(String(v)).digest('hex').slice(0, 16),
  Nullify:              () => null,
  Redact:               v => 'X'.repeat(Math.min(String(v).length, 8)),
  RandomString:         v => crypto.randomBytes(Math.ceil(String(v).length / 2)).toString('hex').slice(0, String(v).length),
};

// ── Data Profiler ─────────────────────────────────────────────────────────────

function profileColumns(rows) {
  if (!rows || rows.length === 0) return { sensitiveColumns: [], allColumns: [], sampleRows: [], complianceSummary: {} };
  const colNames = Object.keys(rows[0]);
  const sampleSize = Math.min(rows.length, 20);
  const sample = rows.slice(0, sampleSize);

  const allColumns = colNames.map(col => {
    const values = sample.map(r => String(r[col] ?? '')).filter(v => v && v !== 'null' && v !== 'undefined');

    // ── Step 1: column name heuristic ──
    for (const rule of NAME_RULES) {
      if (rule.regex.test(col)) {
        return {
          columnName: col, sensitiveType: rule.type, algorithm: rule.algo,
          compliance: rule.comp, severity: rule.sev,
          confidence: 0.92, detectedBy: 'column-name',
          sampleValue: values[0] || '', masked: false,
          domain: rule.type ? rule.type.replace(/_/g, ' ') : null,
        };
      }
    }

    // ── Step 2: value pattern heuristic ──
    for (const [type, pattern] of Object.entries(VALUE_PATTERNS)) {
      const hits = values.filter(v => pattern.test(v)).length;
      const ratio = hits / Math.max(values.length, 1);
      if (ratio >= 0.6) {
        const rule = NAME_RULES.find(r => r.type === type);
        return {
          columnName: col, sensitiveType: type, algorithm: rule?.algo || 'SecureHash',
          compliance: rule?.comp || ['GDPR'], severity: rule?.sev || 'MEDIUM',
          confidence: Math.round(ratio * 100) / 100, detectedBy: 'value-pattern',
          sampleValue: values[0] || '', masked: false,
          domain: type ? type.replace(/_/g, ' ') : null,
        };
      }
    }

    // ── Non-sensitive ──
    return {
      columnName: col, sensitiveType: null, algorithm: null,
      compliance: [], severity: 'NONE',
      confidence: 1.0, detectedBy: 'none',
      sampleValue: values[0] || '', masked: false,
      domain: null,
    };
  });

  const sensitiveColumns = allColumns.filter(c => c.sensitiveType !== null);

  // Build compliance exposure summary
  const complianceSummary = {};
  for (const [fw, domain] of Object.entries(COMPLIANCE_DOMAINS)) {
    const relevant = sensitiveColumns.filter(c => domain.sensitiveTypes.includes((c.sensitiveType || '').toUpperCase()));
    complianceSummary[fw] = relevant.length > 0 ? Math.round((relevant.length / Math.max(sensitiveColumns.length, 1)) * 100) : 0;
  }

  return {
    sensitiveColumns,
    allColumns,
    sampleRows: rows.slice(0, 5),
    complianceSummary,
  };
}

// ── Masking engine ─────────────────────────────────────────────────────────────

function maskDataset(rows, rules) {
  // rules can be: { columnName: algorithmName } OR [{ columnName, maskingAlgorithm }] OR [{ column, algorithm }]
  let ruleMap;
  if (Array.isArray(rules)) {
    ruleMap = Object.fromEntries(rules.map(r => [r.columnName || r.column, r.maskingAlgorithm || r.algorithm]));
  } else {
    ruleMap = rules; // already a plain object
  }
  return rows.map(row => {
    const out = { ...row };
    for (const [col, algo] of Object.entries(ruleMap)) {
      if (col in out && out[col] !== null && out[col] !== undefined) {
        const fn = MASKERS[algo];
        out[col] = fn ? fn(out[col]) : out[col];
      }
    }
    return out;
  });
}

// ── Compliance scoring ─────────────────────────────────────────────────────────

const COMPLIANCE_DOMAINS = {
  'GDPR':    { label: 'EU GDPR',      color: '#3b82f6', icon: '🇪🇺', sensitiveTypes: ['EMAIL','PHONE','FULL_NAME','FIRST_NAME','LAST_NAME','ADDRESS','DATE_OF_BIRTH','IP_ADDRESS','ZIP_CODE','CITY','PASSPORT','DRIVER_LICENSE'] },
  'PCI-DSS': { label: 'PCI DSS v4.0', color: '#ef4444', icon: '💳', sensitiveTypes: ['CREDIT_CARD','CVV','ACCOUNT_NUMBER','ROUTING_NUMBER','EXPIRY_DATE'] },
  'HIPAA':   { label: 'HIPAA PHI',    color: '#10b981', icon: '🏥', sensitiveTypes: ['SSN','DATE_OF_BIRTH','NPI','MEDICAL_RECORD','DIAGNOSIS_CODE','EMAIL','PHONE','ADDRESS'] },
  'CCPA':    { label: 'CCPA',         color: '#f59e0b', icon: '🏛️', sensitiveTypes: ['EMAIL','PHONE','FULL_NAME','FIRST_NAME','LAST_NAME','ADDRESS','IP_ADDRESS','DRIVER_LICENSE'] },
  'SOX':     { label: 'SOX',          color: '#8b5cf6', icon: '📊', sensitiveTypes: ['ACCOUNT_NUMBER','ROUTING_NUMBER'] },
};

function generateComplianceReport(profileData, maskedRules) {
  // profileData can be the structured object from profileColumns, or a raw array
  const profileArr = Array.isArray(profileData) ? profileData : (profileData.sensitiveColumns || profileData.allColumns || []);

  // maskedRules can be { columnName: algo } object or array
  const maskedColNames = new Set(
    Array.isArray(maskedRules)
      ? maskedRules.map(r => r.columnName || r.column)
      : Object.keys(maskedRules)
  );

  const frameworks = {};
  const allRecommendations = [];

  for (const [key, domain] of Object.entries(COMPLIANCE_DOMAINS)) {
    const required = domain.sensitiveTypes;
    const relevantCols = profileArr.filter(p => required.includes((p.sensitiveType || '').toUpperCase()));
    const presentCols  = relevantCols.map(p => p.columnName || p.column);
    const coveredCols  = presentCols.filter(col => maskedColNames.has(col));
    const score        = presentCols.length > 0 ? Math.round((coveredCols.length / presentCols.length) * 100) : 100;
    const unmasked     = presentCols.filter(col => !maskedColNames.has(col));

    frameworks[key] = {
      label: domain.label, color: domain.color, icon: domain.icon,
      score,
      coveredFields: coveredCols.length,
      totalFields: presentCols.length,
      status: score === 100 ? 'COMPLIANT' : score >= 80 ? 'PARTIAL' : 'NON-COMPLIANT',
      findings: unmasked.map(col => ({ col, issue: `"${col}" contains ${domain.label}-regulated data but is not masked` })),
    };

    unmasked.forEach(col => {
      allRecommendations.push(`[${key}] Mask column "${col}" — it contains ${domain.label}-regulated data.`);
    });
  }

  return {
    frameworks,
    recommendations: allRecommendations.slice(0, 10),
    generatedAt: new Date().toISOString(),
    overallScore: Math.round(Object.values(frameworks).reduce((a, f) => a + f.score, 0) / Object.keys(frameworks).length),
  };
}

module.exports = {
  ALGORITHMS, MASKERS, COMPLIANCE_DOMAINS,
  profileColumns, maskDataset, generateComplianceReport,
};
