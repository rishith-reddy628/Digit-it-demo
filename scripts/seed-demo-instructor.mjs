import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { createClient } from "@supabase/supabase-js";

const DEMO_EMAIL = "instructor.demo@example.com";
const DEMO_FULL_NAME = "Demo Instructor";
const CREDENTIALS_FILE = ".local-demo-credentials.txt";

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

function generatePassword() {
  return `Inst#${crypto.randomBytes(6).toString("hex")}!9`;
}

function saveCredentialsFile({ email, password, userId }) {
  const filePath = path.resolve(process.cwd(), CREDENTIALS_FILE);
  const content = [
    "# LOCAL DEVELOPMENT DEMO CREDENTIALS (GIT-IGNORED — DO NOT COMMIT)",
    `# Generated: ${new Date().toISOString()}`,
    "",
    "DEMO_INSTRUCTOR_ROLE=instructor",
    `DEMO_INSTRUCTOR_USER_ID=${userId}`,
    `DEMO_INSTRUCTOR_EMAIL=${email}`,
    `DEMO_INSTRUCTOR_PASSWORD=${password}`,
    "",
  ].join("\n");
  fs.writeFileSync(filePath, content, { encoding: "utf8", mode: 0o600 });
}

async function main() {
  if (
    process.env.NODE_ENV === "production" &&
    process.env.ALLOW_DEMO_SEED !== "true"
  ) {
    console.error(
      "[ABORT] Refusing to seed demo Instructor in production. Set ALLOW_DEMO_SEED=true only for an isolated demo environment."
    );
    process.exit(1);
  }

  loadEnvLocal();

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const secretKey = process.env.SUPABASE_SECRET_KEY;

  if (!supabaseUrl || !secretKey) {
    console.error(
      "[FAIL] NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY must be set in .env.local."
    );
    process.exit(1);
  }

  const adminClient = createClient(supabaseUrl, secretKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });

  // 1. Check existing profile first (never overwrite non-instructor accounts)
  const { data: existingProfile, error: profileLookupError } = await adminClient
    .from("profiles")
    .select("id, email, role, status")
    .ilike("email", DEMO_EMAIL)
    .maybeSingle();

  if (profileLookupError) {
    throw new Error(`Profile lookup failed: ${profileLookupError.message}`);
  }

  if (existingProfile && existingProfile.role !== "instructor") {
    console.error(
      `[ABORT] An account for ${DEMO_EMAIL} already exists with role "${existingProfile.role}". Refusing to modify it.`
    );
    process.exit(1);
  }

  // 2. Check existing Auth user
  let authUser = null;
  let page = 1;
  while (!authUser && page <= 10) {
    const { data: listData, error: listError } =
      await adminClient.auth.admin.listUsers({ page, perPage: 100 });
    if (listError) {
      throw new Error(`Auth user lookup failed: ${listError.message}`);
    }
    const users = listData?.users || [];
    authUser = users.find((u) => u.email?.toLowerCase() === DEMO_EMAIL) || null;
    if (users.length < 100) break;
    page += 1;
  }

  const password = process.env.DEMO_INSTRUCTOR_PASSWORD || generatePassword();
  let createdNewAuthUser = false;

  if (!authUser) {
    const { data: created, error: createError } =
      await adminClient.auth.admin.createUser({
        email: DEMO_EMAIL,
        password,
        email_confirm: true,
        user_metadata: { full_name: DEMO_FULL_NAME },
      });

    if (createError || !created?.user) {
      throw new Error(
        `Failed to create demo Auth user: ${createError?.message || "Unknown error"}`
      );
    }

    authUser = created.user;
    createdNewAuthUser = true;
    console.log(`[PASS] Created Auth user (${authUser.id}).`);
  } else {
    console.log(
      `[INFO] Auth user already exists (${authUser.id}); skipping creation.`
    );
  }

  // 3. Ensure matching instructor profile exists (never overwrite another role)
  if (!existingProfile) {
    const { error: insertProfileError } = await adminClient
      .from("profiles")
      .insert({
        id: authUser.id,
        full_name: DEMO_FULL_NAME,
        email: DEMO_EMAIL,
        role: "instructor",
        status: "active",
      });

    if (insertProfileError) {
      if (createdNewAuthUser) {
        await adminClient.auth.admin.deleteUser(authUser.id).catch(() => {});
      }
      throw new Error(
        `Failed to create instructor profile: ${insertProfileError.message}`
      );
    }
    console.log(`[PASS] Created active instructor profile (${authUser.id}).`);
  } else {
    console.log(
      `[INFO] Instructor profile already verified (${existingProfile.id}, status=${existingProfile.status}).`
    );
  }

  if (createdNewAuthUser) {
    saveCredentialsFile({
      email: DEMO_EMAIL,
      password,
      userId: authUser.id,
    });
    console.log(
      `[PASS] Saved generated demo credentials to ${CREDENTIALS_FILE} (git-ignored).`
    );
  } else {
    console.log(
      `[INFO] Existing account preserved; password was not changed. Check ${CREDENTIALS_FILE} for previously saved credentials.`
    );
  }
}

main().catch((err) => {
  console.error(`[FAIL] ${err.message}`);
  process.exit(1);
});
