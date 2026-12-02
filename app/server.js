const http = require("http");
const fs = require("fs");
const os = require("os");

const PORT = parseInt(process.env.PORT || "8080", 10);

// Configuration injected via ConfigMap
const APP_NAME = process.env.APP_NAME || "Default WebApp";
const APP_ENV = process.env.APP_ENV || "development";
const WELCOME_MESSAGE = process.env.WELCOME_MESSAGE || "Hello from Kubernetes!";
const LOG_LEVEL = process.env.LOG_LEVEL || "info";
const CONFIG_FILE_PATH = process.env.CONFIG_FILE_PATH || "/etc/webapp-config/app.properties";

// Sensitive data injected via Secret
const API_KEY = process.env.API_KEY;
const DB_USERNAME = process.env.DB_USERNAME;
const DB_PASSWORD = process.env.DB_PASSWORD;

// Deliberate fault trigger for troubleshooting demos
if (process.env.FORCE_STARTUP_ERROR === "true") {
  console.error("[FATAL] FORCE_STARTUP_ERROR=true detected. Failing startup deliberately for troubleshooting demo.");
  process.exit(1);
}

if (!API_KEY || !DB_PASSWORD) {
  console.error("[FATAL] Missing required Secret environment variables (API_KEY or DB_PASSWORD). Exiting.");
  process.exit(1);
}

let requestCount = 0;

function maskSecret(val) {
  if (!val) return "<not set>";
  if (val.length <= 4) return "****";
  return "*".repeat(val.length - 4) + val.slice(-4);
}

function readConfigFile() {
  try {
    return fs.readFileSync(CONFIG_FILE_PATH, "utf8").trim();
  } catch {
    return "(Config file not mounted)";
  }
}

function renderHtml() {
  const configFileContent = readConfigFile();
  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${APP_NAME} - Kubernetes Deployment</title>
  <style>
    :root {
      --bg: #0f172a;
      --card: #1e293b;
      --border: #334155;
      --text: #f8fafc;
      --muted: #94a3b8;
      --accent: #38bdf8;
      --green: #22c55e;
    }
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      background: var(--bg);
      color: var(--text);
      padding: 2rem;
      line-height: 1.6;
    }
    .container { max-width: 860px; margin: 0 auto; }
    .header {
      background: linear-gradient(135deg, #1e293b, #0f172a);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 1.75rem;
      margin-bottom: 1.5rem;
    }
    .badge {
      display: inline-block;
      background: rgba(34, 197, 94, 0.15);
      color: var(--green);
      border: 1px solid rgba(34, 197, 94, 0.4);
      padding: 0.2rem 0.65rem;
      border-radius: 999px;
      font-size: 0.8rem;
      font-weight: 600;
      margin-bottom: 0.75rem;
    }
    h1 { font-size: 1.75rem; color: var(--accent); margin-bottom: 0.35rem; }
    .subtitle { color: var(--muted); }
    .grid {
      display: grid;
      grid-template-columns: repeat(auto-fit, minmax(360px, 1fr));
      gap: 1.25rem;
    }
    .card {
      background: var(--card);
      border: 1px solid var(--border);
      border-radius: 12px;
      padding: 1.35rem;
    }
    .card h2 {
      font-size: 1.05rem;
      color: var(--accent);
      margin-bottom: 0.9rem;
      border-bottom: 1px solid var(--border);
      padding-bottom: 0.5rem;
    }
    .row {
      display: flex;
      justify-content: space-between;
      padding: 0.4rem 0;
      border-bottom: 1px dashed rgba(51, 65, 85, 0.6);
      font-size: 0.92rem;
    }
    .row:last-child { border-bottom: none; }
    .key { color: var(--muted); }
    .val { font-family: ui-monospace, SFMono-Regular, Menlo, monospace; color: var(--text); }
    pre {
      background: #0b1120;
      border: 1px solid var(--border);
      border-radius: 8px;
      padding: 0.75rem;
      font-size: 0.85rem;
      color: #cbd5e1;
      overflow-x: auto;
      margin-top: 0.5rem;
    }
  </style>
</head>
<body>
  <div class="container">
    <div class="header">
      <div class="badge">RUNNING ON KUBERNETES</div>
      <h1>${APP_NAME}</h1>
      <p class="subtitle">${WELCOME_MESSAGE}</p>
    </div>

    <div class="grid">
      <div class="card">
        <h2>Pod & Runtime Info</h2>
        <div class="row"><span class="key">Pod Hostname</span><span class="val">${os.hostname()}</span></div>
        <div class="row"><span class="key">Node.js Version</span><span class="val">${process.version}</span></div>
        <div class="row"><span class="key">Listening Port</span><span class="val">${PORT}</span></div>
        <div class="row"><span class="key">Requests Served</span><span class="val">${requestCount}</span></div>
        <div class="row"><span class="key">Server Time</span><span class="val">${new Date().toISOString()}</span></div>
      </div>

      <div class="card">
        <h2>ConfigMap Configuration</h2>
        <div class="row"><span class="key">APP_NAME</span><span class="val">${APP_NAME}</span></div>
        <div class="row"><span class="key">APP_ENV</span><span class="val">${APP_ENV}</span></div>
        <div class="row"><span class="key">LOG_LEVEL</span><span class="val">${LOG_LEVEL}</span></div>
        <div class="row"><span class="key">WELCOME_MESSAGE</span><span class="val">${WELCOME_MESSAGE}</span></div>
      </div>

      <div class="card">
        <h2>Secret Injection Status (Masked)</h2>
        <div class="row"><span class="key">API_KEY</span><span class="val">${maskSecret(API_KEY)}</span></div>
        <div class="row"><span class="key">DB_USERNAME</span><span class="val">${DB_USERNAME || "<not set>"}</span></div>
        <div class="row"><span class="key">DB_PASSWORD</span><span class="val">${maskSecret(DB_PASSWORD)}</span></div>
        <div class="row"><span class="key">Secrets Loaded</span><span class="val" style="color: #22c55e;">Verified</span></div>
      </div>

      <div class="card">
        <h2>Mounted ConfigMap File</h2>
        <div class="row"><span class="key">Path</span><span class="val">${CONFIG_FILE_PATH}</span></div>
        <pre>${configFileContent}</pre>
      </div>
    </div>
  </div>
</body>
</html>`;
}

const server = http.createServer((req, res) => {
  requestCount++;
  const timestamp = new Date().toISOString();
  if (LOG_LEVEL === "debug" || LOG_LEVEL === "info") {
    console.log(`[${timestamp}] ${req.method} ${req.url} (pod=${os.hostname()})`);
  }

  if (req.url === "/health") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        status: "healthy",
        app: APP_NAME,
        env: APP_ENV,
        pod: os.hostname(),
        secretsLoaded: Boolean(API_KEY && DB_PASSWORD),
        timestamp,
      })
    );
    return;
  }

  if (req.url === "/api/info") {
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(
      JSON.stringify({
        appName: APP_NAME,
        environment: APP_ENV,
        welcomeMessage: WELCOME_MESSAGE,
        logLevel: LOG_LEVEL,
        pod: os.hostname(),
        apiKeyMasked: maskSecret(API_KEY),
        dbUser: DB_USERNAME || null,
        requestCount,
        timestamp,
      })
    );
    return;
  }

  res.writeHead(200, { "Content-Type": "text/html; charset=utf-8" });
  res.end(renderHtml());
});

server.listen(PORT, "0.0.0.0", () => {
  console.log(`[${new Date().toISOString()}] ${APP_NAME} (${APP_ENV}) listening on port ${PORT}`);
});
