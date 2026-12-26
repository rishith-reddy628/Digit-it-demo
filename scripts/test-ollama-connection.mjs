import fs from "node:fs";
import path from "node:path";
import { checkOllamaHealth, generateText } from "../src/services/ollama-service.js";

const TEST_PROMPT = "Explain supervised learning in three simple points.";

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (!fs.existsSync(envPath)) {
    throw new Error("Missing .env.local in project root.");
  }

  const content = fs.readFileSync(envPath, "utf8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIndex = line.indexOf("=");
    if (eqIndex === -1) continue;
    const key = line.slice(0, eqIndex).trim();
    let value = line.slice(eqIndex + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!(key in process.env)) {
      process.env[key] = value;
    }
  }
}

async function main() {
  loadEnvLocal();

  console.log("--- 1. Ollama Health Check ---");
  const health = await checkOllamaHealth();
  console.log(`HTTP_STATUS=${health.status}`);
  console.log(JSON.stringify(health.payload, null, 2));

  if (!health.payload.success) {
    process.exitCode = 1;
    return;
  }

  console.log("\n--- 2. Actual Generation Test ---");
  console.log(`Prompt: "${TEST_PROMPT}"`);

  const startedAt = Date.now();
  const result = await generateText({
    prompt: TEST_PROMPT,
    think: false,
    options: { num_predict: 300 },
  });
  const wallMs = Date.now() - startedAt;

  console.log(`[PASS] Model: ${result.model}`);
  console.log(`[PASS] Done: ${result.done}`);
  console.log(
    `[PASS] Duration: ${result.totalDurationMs ?? wallMs} ms (wall: ${wallMs} ms)`
  );
  console.log("\nResponse:\n" + result.response);
}

main().catch((err) => {
  console.error(`[FAIL] ${err.name}: ${err.message} (status=${err.status ?? "n/a"})`);
  process.exitCode = 1;
});
