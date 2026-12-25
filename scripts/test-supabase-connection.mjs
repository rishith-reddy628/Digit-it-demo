import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

const TEST_TABLE = "connection_test";
const TEST_MESSAGE = "ANTIGRAVITY_CONNECTION_TEST";

function loadEnvLocal() {
  const envPath = path.resolve(process.cwd(), ".env.local");

  if (!fs.existsSync(envPath)) {
    throw new Error("Missing .env.local file in project root.");
  }

  const content = fs.readFileSync(envPath, "utf8");

  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) {
      continue;
    }

    const eqIndex = line.indexOf("=");
    if (eqIndex === -1) {
      continue;
    }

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

function formatSupabaseError(error) {
  if (!error) {
    return "Unknown error";
  }

  const parts = [error.message];
  if (error.code) parts.push(`code=${error.code}`);
  if (error.details) parts.push(`details=${error.details}`);
  if (error.hint) parts.push(`hint=${error.hint}`);
  return parts.join(" | ");
}

function isMissingTableError(error) {
  if (!error) return false;
  return (
    error.code === "PGRST205" ||
    error.code === "42P01" ||
    /could not find the table|relation .* does not exist/i.test(
      error.message || ""
    )
  );
}

async function run() {
  // 1. Load environment variables
  try {
    loadEnvLocal();
  } catch (err) {
    console.error(`[FAIL] ENV: ${err.message}`);
    process.exit(1);
  }

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const supabasePublishableKey =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

  if (!supabaseUrl || !supabasePublishableKey) {
    console.error(
      "[FAIL] ENV: NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY must be set in .env.local."
    );
    process.exit(1);
  }

  let parsedUrl;
  try {
    parsedUrl = new URL(supabaseUrl);
  } catch {
    console.error("[FAIL] ENV: NEXT_PUBLIC_SUPABASE_URL is not a valid URL.");
    process.exit(1);
  }

  if (parsedUrl.protocol !== "https:") {
    console.error("[FAIL] ENV: NEXT_PUBLIC_SUPABASE_URL must use HTTPS.");
    process.exit(1);
  }

  if (
    supabasePublishableKey.startsWith("sb_secret_") ||
    supabasePublishableKey.includes("service_role")
  ) {
    console.error(
      "[FAIL] ENV: Refusing to run with a secret or service role key. Use the publishable key."
    );
    process.exit(1);
  }

  console.log("[PASS] ENV: Required Supabase environment variables loaded.");

  // 2. Initialize Supabase client
  let supabase;
  try {
    supabase = createClient(supabaseUrl, supabasePublishableKey, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    });
    console.log("[PASS] INIT: Supabase client initialized.");
  } catch (err) {
    console.error(`[FAIL] INIT: ${err.message}`);
    process.exit(1);
  }

  let insertedId = null;
  let deleted = false;
  let failed = false;

  try {
    // 3. INSERT test record
    const { data: inserted, error: insertError } = await supabase
      .from(TEST_TABLE)
      .insert({ message: TEST_MESSAGE })
      .select("id, message, created_at")
      .single();

    if (insertError) {
      console.error(`[FAIL] INSERT: ${formatSupabaseError(insertError)}`);
      if (isMissingTableError(insertError)) {
        console.error(
          "[INFO] Table public.connection_test does not exist yet. Run supabase/connection-test.sql in Supabase Dashboard -> SQL Editor, then re-run npm run test:supabase."
        );
      }
      failed = true;
      process.exitCode = 1;
      return;
    }

    if (!inserted?.id) {
      console.error("[FAIL] INSERT: No record ID returned after insert.");
      failed = true;
      process.exitCode = 1;
      return;
    }

    insertedId = inserted.id;
    console.log(`[PASS] INSERT: Inserted test record (id=${insertedId}).`);

    // 4. SELECT test record by ID
    const { data: retrieved, error: selectError } = await supabase
      .from(TEST_TABLE)
      .select("id, message, created_at")
      .eq("id", insertedId)
      .single();

    if (selectError) {
      console.error(`[FAIL] SELECT: ${formatSupabaseError(selectError)}`);
      failed = true;
      process.exitCode = 1;
      return;
    }

    console.log(`[PASS] SELECT: Retrieved test record (id=${retrieved.id}).`);

    // 5. Validate retrieved data
    if (retrieved.id !== insertedId || retrieved.message !== TEST_MESSAGE) {
      console.error(
        `[FAIL] VALIDATE: Retrieved data mismatch (expected message="${TEST_MESSAGE}", got "${retrieved.message}").`
      );
      failed = true;
      process.exitCode = 1;
      return;
    }

    console.log(
      "[PASS] VALIDATE: Retrieved record ID and message match the inserted record."
    );

    // 6. DELETE test record
    const { data: deletedRows, error: deleteError } = await supabase
      .from(TEST_TABLE)
      .delete()
      .eq("id", insertedId)
      .select("id");

    if (deleteError) {
      console.error(`[FAIL] DELETE: ${formatSupabaseError(deleteError)}`);
      failed = true;
      process.exitCode = 1;
      return;
    }

    if (!deletedRows || deletedRows.length !== 1 || deletedRows[0].id !== insertedId) {
      console.error(
        `[FAIL] DELETE: Expected 1 deleted row for id=${insertedId}, got ${deletedRows?.length ?? 0}.`
      );
      failed = true;
      process.exitCode = 1;
      return;
    }

    // Confirm record is no longer readable
    const { data: afterDelete, error: confirmError } = await supabase
      .from(TEST_TABLE)
      .select("id")
      .eq("id", insertedId)
      .maybeSingle();

    if (confirmError) {
      console.error(
        `[FAIL] DELETE_CONFIRM: ${formatSupabaseError(confirmError)}`
      );
      failed = true;
      process.exitCode = 1;
      return;
    }

    if (afterDelete !== null) {
      console.error(
        `[FAIL] DELETE_CONFIRM: Record id=${insertedId} still exists after delete.`
      );
      failed = true;
      process.exitCode = 1;
      return;
    }

    deleted = true;
    console.log(
      `[PASS] DELETE: Deleted test record (id=${insertedId}) and confirmed removal.`
    );
  } finally {
    // Best-effort cleanup if insert succeeded but a later step failed before delete
    if (insertedId && !deleted) {
      const { error: cleanupError } = await supabase
        .from(TEST_TABLE)
        .delete()
        .eq("id", insertedId);

      if (cleanupError) {
        console.error(
          `[WARN] CLEANUP: Failed to delete leftover test record id=${insertedId}: ${formatSupabaseError(cleanupError)}`
        );
      } else {
        console.log(
          `[INFO] CLEANUP: Removed leftover test record (id=${insertedId}).`
        );
      }
    }
  }

  if (failed) {
    process.exitCode = 1;
  } else {
    console.log(
      "[PASS] OVERALL: End-to-end Supabase database CRUD verification succeeded."
    );
  }
}

run().catch((err) => {
  console.error(`[FAIL] UNEXPECTED: ${err.message}`);
  process.exit(1);
});
