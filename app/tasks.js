const http = require("http");
const os = require("os");

const mode = process.argv[2] || "init";
const targetUrl = process.env.TARGET_URL || "http://cia3-webapp-service/health";

function checkEndpoint(url) {
  return new Promise((resolve, reject) => {
    const req = http.get(url, (res) => {
      let body = "";
      res.on("data", (chunk) => (body += chunk));
      res.on("end", () => {
        resolve({ statusCode: res.statusCode, body });
      });
    });
    req.on("error", reject);
    req.setTimeout(5000, () => {
      req.destroy(new Error("Request timed out"));
    });
  });
}

async function main() {
  const now = new Date().toISOString();
  console.log(`[${now}] Running background task mode='${mode}' on pod=${os.hostname()}`);

  if (mode === "init") {
    console.log("Step 1/3: Verifying required environment configuration...");
    console.log(`  APP_NAME=${process.env.APP_NAME || "unset"}`);
    console.log(`  APP_ENV=${process.env.APP_ENV || "unset"}`);
    console.log("Step 2/3: Checking web application service availability...");
    const result = await checkEndpoint(targetUrl);
    console.log(`  GET ${targetUrl} -> HTTP ${result.statusCode}`);
    console.log(`  Response: ${result.body}`);
    if (result.statusCode !== 200) {
      throw new Error(`Unexpected status code: ${result.statusCode}`);
    }
    console.log("Step 3/3: One-time initialization task completed successfully.");
    process.exit(0);
  }

  if (mode === "heartbeat") {
    const result = await checkEndpoint(targetUrl);
    console.log(`[HEARTBEAT] ${targetUrl} -> HTTP ${result.statusCode} | ${result.body}`);
    if (result.statusCode !== 200) {
      throw new Error(`Health check failed with status ${result.statusCode}`);
    }
    process.exit(0);
  }

  console.error(`Unknown task mode: ${mode}`);
  process.exit(1);
}

main().catch((err) => {
  console.error(`[ERROR] Task failed: ${err.message}`);
  process.exit(1);
});
