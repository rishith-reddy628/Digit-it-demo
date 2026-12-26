import assert from "node:assert/strict";
import fs from "node:fs";
import module from "node:module";
import path from "node:path";
import { pathToFileURL } from "node:url";

const ROOT = process.cwd();

// Load .env.local without printing any secrets
function loadEnvLocal() {
  const envPath = path.join(ROOT, ".env.local");
  if (!fs.existsSync(envPath)) return;
  const lines = fs.readFileSync(envPath, "utf8").split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq === -1) continue;
    const key = trimmed.slice(0, eq).trim();
    let val = trimmed.slice(eq + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!(key in process.env)) process.env[key] = val;
  }
}

loadEnvLocal();

// Register @/* -> src/*.js resolver hook and stub Next.js server-only imports for unit testing
module.registerHooks({
  resolve(specifier, context, nextResolve) {
    if (
      specifier === "next/navigation" ||
      specifier === "next/headers" ||
      specifier === "next/server"
    ) {
      return {
        url: `data:text/javascript,export const redirect=()=>{};export const cookies=()=>({});export class NextResponse{static json(d,o){return new Response(JSON.stringify(d),o)}}`,
        shortCircuit: true,
      };
    }
    if (specifier.startsWith("@/")) {
      const targetBase = path.join(ROOT, "src", specifier.slice(2));
      const candidates = [
        targetBase,
        `${targetBase}.js`,
        `${targetBase}.jsx`,
        path.join(targetBase, "index.js"),
      ];
      for (const candidate of candidates) {
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
          return {
            url: pathToFileURL(candidate).href,
            shortCircuit: true,
          };
        }
      }
    }
    if (specifier.startsWith(".") && context.parentURL?.includes("/src/")) {
      const parentDir = path.dirname(new URL(context.parentURL).pathname.replace(/^\/([A-Za-z]:)/, "$1"));
      const targetBase = path.resolve(parentDir, specifier);
      const candidates = [
        targetBase,
        `${targetBase}.js`,
        `${targetBase}.jsx`,
        path.join(targetBase, "index.js"),
      ];
      for (const candidate of candidates) {
        if (fs.existsSync(candidate) && fs.statSync(candidate).isFile()) {
          return {
            url: pathToFileURL(candidate).href,
            shortCircuit: true,
          };
        }
      }
    }
    return nextResolve(specifier, context);
  },
});

const {
  parseJsonFromAiOutput,
  buildMcqPrompt,
  validateAndNormalizeGeneratedQuestions,
} = await import("@/services/ai-question-service");
const { chunkText, extractDocumentTextFromBuffer } = await import(
  "@/services/document-extractor"
);
const { classifyPerformance } = await import("@/services/analytics-service");
const { categorizeScore, aggregateTopicPerformance } = await import(
  "@/services/recommendation-service"
);
const { checkRateLimit } = await import("@/lib/rate-limit");
const { generateAiText, getAiProviderInfo } = await import(
  "@/services/ai-provider"
);

let passed = 0;
let failed = 0;

async function test(name, fn) {
  try {
    await fn();
    passed += 1;
    console.log(`PASS  ${name}`);
  } catch (err) {
    failed += 1;
    console.error(`FAIL  ${name}: ${err.message}`);
  }
}

// 1. JSON Parsing & AI Response Validation
await test("parseJsonFromAiOutput handles raw, fenced, and prose-wrapped JSON", () => {
  assert.deepEqual(parseJsonFromAiOutput('{"a": 1}'), { a: 1 });
  assert.deepEqual(parseJsonFromAiOutput('```json\n{"a": 2}\n```'), { a: 2 });
  assert.deepEqual(parseJsonFromAiOutput('Here you go:\n{"a": 3}\nDone!'), { a: 3 });
  assert.equal(parseJsonFromAiOutput("not json at all"), null);
  assert.equal(parseJsonFromAiOutput(""), null);
});

await test("validateAndNormalizeGeneratedQuestions accepts valid 4-option MCQ", () => {
  const raw = JSON.stringify({
    questions: [
      {
        question: "What does supervised learning require?",
        options: [
          "Unlabeled raw images only",
          "Labeled input-output pairs",
          "No training data",
          "Only reinforcement rewards",
        ],
        correctAnswer: "Labeled input-output pairs",
        explanation: "Supervised learning trains on examples with target labels.",
        topic: "Machine Learning",
        subtopic: "Fundamentals",
        difficulty: "Easy",
      },
    ],
  });
  const res = validateAndNormalizeGeneratedQuestions(raw, {
    topic: "Machine Learning",
    subtopic: "Fundamentals",
    difficulty: "easy",
    existingKeys: new Set(),
    maxCount: 5,
  });
  assert.equal(res.ok, true);
  assert.equal(res.questions.length, 1);
  assert.equal(res.questions[0].correct_option, "B");
  assert.equal(res.questions[0].difficulty, "easy");
});

await test("validateAndNormalizeGeneratedQuestions rejects malformed, duplicate, wrong option count", () => {
  assert.equal(
    validateAndNormalizeGeneratedQuestions("{bad json", {
      topic: "ML",
      difficulty: "medium",
    }).ok,
    false
  );

  // Wrong option count (3 instead of 4)
  const threeOpts = JSON.stringify({
    questions: [
      {
        question: "Incomplete options question here?",
        options: ["A1", "B1", "C1"],
        correctAnswer: "A1",
        explanation: "Short explanation",
        topic: "ML",
        difficulty: "Easy",
      },
    ],
  });
  assert.equal(
    validateAndNormalizeGeneratedQuestions(threeOpts, {
      topic: "ML",
      difficulty: "easy",
    }).ok,
    false
  );

  // Mismatched correctAnswer
  const badAnswer = JSON.stringify({
    questions: [
      {
        question: "Mismatched answer question here?",
        options: ["Alpha", "Beta", "Gamma", "Delta"],
        correctAnswer: "Omega",
        explanation: "Explanation text here",
        topic: "ML",
        difficulty: "Easy",
      },
    ],
  });
  assert.equal(
    validateAndNormalizeGeneratedQuestions(badAnswer, {
      topic: "ML",
      difficulty: "easy",
    }).ok,
    false
  );

  // Duplicate existing question skipped
  const dupRaw = JSON.stringify({
    questions: [
      {
        question: "What is overfitting?",
        options: ["Opt 1", "Opt 2", "Opt 3", "Opt 4"],
        correctAnswer: "Opt 1",
        explanation: "Model memorizes training data.",
        topic: "ML",
        difficulty: "Medium",
      },
    ],
  });
  const dupRes = validateAndNormalizeGeneratedQuestions(dupRaw, {
    topic: "ML",
    difficulty: "medium",
    existingKeys: new Set(["what is overfitting"]),
  });
  assert.equal(dupRes.ok, false);
  assert.match(dupRes.error, /duplicate/i);
});

// 2. Deterministic Performance Categorization (Prompt Spec)
await test("classifyPerformance and categorizeScore enforce 80/60/50 bands", () => {
  for (const fn of [classifyPerformance, categorizeScore]) {
    assert.equal(fn(100).key, "strong");
    assert.equal(fn(80).key, "strong");
    assert.equal(fn(79.9).key, "good");
    assert.equal(fn(60).key, "good");
    assert.equal(fn(59.9).key, "needs_improvement");
    assert.equal(fn(50).key, "needs_improvement");
    assert.equal(fn(49.9).key, "weak");
    assert.equal(fn(0).key, "weak");
  }
});

await test("aggregateTopicPerformance matches prompt example (85/40/35/75)", () => {
  const rows = [
    { course_id: "c1", topic: "Linear Regression", questions_total: 10, questions_attempted: 10, correct_count: 8, incorrect_count: 2, obtained_marks: 85, total_marks: 100 },
    { course_id: "c1", topic: "Logistic Regression", questions_total: 10, questions_attempted: 10, correct_count: 4, incorrect_count: 6, obtained_marks: 40, total_marks: 100 },
    { course_id: "c1", topic: "Decision Trees", questions_total: 10, questions_attempted: 9, correct_count: 3, incorrect_count: 6, obtained_marks: 35, total_marks: 100 },
    { course_id: "c1", topic: "Random Forest", questions_total: 10, questions_attempted: 10, correct_count: 7, incorrect_count: 3, obtained_marks: 75, total_marks: 100 },
  ];
  const agg = aggregateTopicPerformance(rows);
  const byTopic = Object.fromEntries(agg.map((t) => [t.topic, t]));
  assert.equal(byTopic["Linear Regression"].category, "strong");
  assert.equal(byTopic["Random Forest"].category, "good");
  assert.equal(byTopic["Logistic Regression"].category, "weak");
  assert.equal(byTopic["Decision Trees"].category, "weak");
});

// 3. Document Extraction & Chunking
await test("chunkText splits large content cleanly and bounds max chunks", () => {
  assert.deepEqual(chunkText(""), []);
  assert.equal(chunkText("Short paragraph.").length, 1);
  const longPara = "A".repeat(4000);
  const multi = [longPara, longPara, longPara, longPara, longPara].join("\n\n");
  const chunks = chunkText(multi, 5000);
  assert.ok(chunks.length >= 2 && chunks.length <= 3);
  for (const ch of chunks) assert.ok(ch.length <= 5000);
});

await test("extractDocumentTextFromBuffer rejects unsupported PPTX, empty, and corrupted PDF", async () => {
  const pptx = await extractDocumentTextFromBuffer(
    Buffer.from("dummy"),
    "application/vnd.openxmlformats-officedocument.presentationml.presentation"
  );
  assert.equal(pptx.ok, false);
  assert.equal(pptx.status, "unsupported_type");

  const empty = await extractDocumentTextFromBuffer(Buffer.alloc(0), "application/pdf");
  assert.equal(empty.ok, false);
  assert.equal(empty.status, "failed");

  const corrupt = await extractDocumentTextFromBuffer(
    Buffer.from("not a real pdf"),
    "application/pdf"
  );
  assert.equal(corrupt.ok, false);
  assert.equal(corrupt.status, "failed");
});

// 4. Rate Limiter
await test("checkRateLimit enforces sliding-window per-user limit", () => {
  const key = `test-rl-${Date.now()}`;
  assert.equal(checkRateLimit(key, { limit: 2, windowMs: 10_000 }).allowed, true);
  assert.equal(checkRateLimit(key, { limit: 2, windowMs: 10_000 }).allowed, true);
  const blocked = checkRateLimit(key, { limit: 2, windowMs: 10_000 });
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds >= 1);
});

// 5. Optional Live Ollama MCQ Generation Verification
if (!process.argv.includes("--skip-ollama")) {
  await test("Live Ollama MCQ generation produces valid schema-compliant JSON", async () => {
    const info = getAiProviderInfo();
    console.log(`      Provider: ${info.provider}, Model: ${info.model}`);
    const prompt = buildMcqPrompt({
      subject: "Machine Learning",
      topic: "Linear Regression",
      subtopic: "Cost Function",
      difficulty: "medium",
      count: 1,
      sourceText: "",
      existingQuestions: [],
    });
    const aiRes = await generateAiText({
      system:
        "You are an expert academic assessment author. Output ONLY valid JSON matching the requested schema.",
      prompt,
      think: false,
      options: { temperature: 0.3, num_predict: 800 },
      timeoutMs: 90_000,
    });
    const validated = validateAndNormalizeGeneratedQuestions(aiRes.response, {
      topic: "Linear Regression",
      subtopic: "Cost Function",
      difficulty: "medium",
      existingKeys: new Set(),
      maxCount: 1,
    });
    assert.equal(validated.ok, true, validated.error || "Invalid AI output");
    assert.equal(validated.questions.length, 1);
    const q = validated.questions[0];
    assert.ok(q.question_text.length >= 10);
    assert.ok(["A", "B", "C", "D"].includes(q.correct_option));
    assert.ok(q.explanation.length >= 5);
    console.log(`      Sample generated Q: "${q.question_text}" [Correct: ${q.correct_option}]`);
  });
}

console.log(`\nPhase 4 Test Summary: ${passed} passed, ${failed} failed`);
if (failed > 0) process.exitCode = 1;
