# Reverse Engineering Agent

A full-stack web application that helps QA Test Automation teams design UI & API test scenarios by reverse engineering web applications. Built for banking customers who need to generate test cases for applications without access to requirements or source code.

## Features

### Web Crawler Engine
- **Headless browser crawling** using Puppeteer to discover pages, forms, APIs, and interactive elements
- **API interception** - captures XHR/Fetch calls with request/response data
- **Form discovery** - identifies form fields, validation rules, and submission methods
- **Interactive element detection** - buttons, menus, modals, tabs, tables
- **Real-time progress** via WebSocket updates
- Configurable depth, page limits, and timeouts

### Requirements Extraction
- Automatically generates functional requirements from discovered elements
- Categories: Page Structure, Form Handling, Input Validation, Navigation, API Integration, Data Display, Accessibility
- Priority classification (High/Medium/Low)
- Acceptance criteria for each requirement

### Test Case Generator
Generates comprehensive test scenarios across multiple categories:

| Type | Description |
|------|-------------|
| **UI - Page Load** | Verify pages load with correct titles, headings, no JS errors |
| **UI - Form Submission** | Positive and negative form test scenarios |
| **UI - Form Validation** | Required fields, email format, password masking, max length |
| **UI - Navigation** | Link verification, browser back/forward |
| **UI - Interaction** | Button clicks, modal open/close |
| **UI - Responsive** | Multi-viewport testing (desktop, tablet, mobile) |
| **API - Functional** | Endpoint response validation, status codes, content types |
| **API - Negative** | Error handling, authentication, invalid payloads |
| **Integration** | Form-to-API end-to-end flows |
| **Security** | XSS protection, input sanitization |
| **Performance** | Page load times, FCP, TTI, LCP thresholds |

### Simulator
- **One-click full pipeline**: Crawl → Analyze → Generate in a single operation
- Real-time pipeline status with progress logging
- Export all results (crawl data, requirements, test cases) as JSON

### Export Formats
- **JSON** - Full structured data for automation frameworks
- **CSV** - Spreadsheet-compatible format for test management tools
- **Gherkin** - BDD-style feature files for Cucumber/SpecFlow

## Tech Stack

- **Frontend**: React 19, React Router, Lucide Icons, Recharts, Vite
- **Backend**: Node.js, Express, Puppeteer, WebSocket
- **Architecture**: Monorepo with client/server structure

## Getting Started

### Prerequisites
- Node.js 18+ 
- npm 9+

### Installation

```bash
# Install all dependencies
npm run install:all

# Or install individually
npm install
cd server && npm install
cd ../client && npm install
```

### Development

```bash
# Run both frontend and backend
npm run dev

# Or run individually
npm run dev:server   # Backend on port 3001
npm run dev:client   # Frontend on port 5173
```

### Production Build

```bash
# Build the React frontend
npm run build

# Start the production server (serves React build + API)
npm start
```

## Architecture

```
reverse-engineering-agent/
├── client/                  # React Frontend
│   ├── src/
│   │   ├── components/      # Reusable UI components
│   │   ├── context/         # React Context (AppContext)
│   │   ├── pages/           # Page components
│   │   │   ├── Dashboard.jsx
│   │   │   ├── CrawlerPage.jsx
│   │   │   ├── RequirementsPage.jsx
│   │   │   ├── TestCasesPage.jsx
│   │   │   └── SimulatorPage.jsx
│   │   ├── services/        # API client
│   │   └── main.jsx
│   └── vite.config.js
├── server/                  # Node.js Backend
│   └── src/
│       ├── crawlers/        # Web crawler (Puppeteer)
│       ├── routes/          # Express API routes
│       ├── services/        # Business logic
│       │   ├── requirementsExtractor.js
│       │   └── testCaseGenerator.js
│       └── index.js
└── package.json
```

## API Endpoints

| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/crawler/start` | Start a new web crawl |
| GET | `/api/crawler/status/:id` | Get crawl status/results |
| GET | `/api/crawler/sessions` | List all crawl sessions |
| POST | `/api/analysis/requirements` | Extract requirements from crawl data |
| POST | `/api/testgen/generate` | Generate test cases |
| POST | `/api/testgen/export` | Export test cases (JSON/CSV/Gherkin) |
| GET | `/api/health` | Health check |
| WS | `/ws` | WebSocket for real-time crawl progress |

## Usage

1. **Dashboard** - Overview of the reverse engineering workflow
2. **Web Crawler** - Enter URL, configure options, start crawling
3. **Requirements** - Extract and browse requirements from crawl data
4. **Test Cases** - Generate, filter, and export test scenarios
5. **Simulator** - Run the complete pipeline with one click
