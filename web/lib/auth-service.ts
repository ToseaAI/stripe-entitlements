import crypto from "node:crypto";
import { createBillingRuntimeFromEnvironment } from "@tosea/stripe-entitlements";

let authDbPromise: ReturnType<typeof createBillingRuntimeFromEnvironment> | null = null;
let tablesInitialized = false;

export async function getAuthDb() {
  if (!authDbPromise) {
    authDbPromise = createBillingRuntimeFromEnvironment(process.env);
  }
  const runtime = await authDbPromise;
  return runtime.kernel.database;
}

export async function ensureAuthTables(): Promise<void> {
  if (tablesInitialized) return;
  const db = await getAuthDb();

  await db.query(`
    CREATE TABLE IF NOT EXISTS app_users (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      email text UNIQUE NOT NULL,
      password_hash text NOT NULL,
      name text,
      company_name text,
      wordpress_site_url text,
      api_key text UNIQUE NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS app_sessions (
      token text PRIMARY KEY,
      user_id uuid NOT NULL REFERENCES app_users(id) ON DELETE CASCADE,
      expires_at timestamptz NOT NULL,
      created_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE INDEX IF NOT EXISTS app_sessions_user_id_idx ON app_sessions(user_id);
    CREATE INDEX IF NOT EXISTS app_sessions_token_expiry_idx ON app_sessions(token, expires_at);

    CREATE TABLE IF NOT EXISTS app_settings (
      key text PRIMARY KEY,
      value text NOT NULL,
      updated_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS catalog_plans (
      key text PRIMARY KEY,
      name text NOT NULL,
      description text NOT NULL DEFAULT '',
      currency text NOT NULL DEFAULT 'usd',
      rank integer NOT NULL UNIQUE,
      monthly_credits integer NOT NULL,
      month_usd integer NOT NULL,
      year_usd integer NOT NULL,
      features jsonb NOT NULL DEFAULT '[]'::jsonb,
      limits jsonb NOT NULL DEFAULT '{}'::jsonb,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    );

    CREATE TABLE IF NOT EXISTS catalog_credit_packs (
      key text PRIMARY KEY,
      name text NOT NULL,
      description text NOT NULL DEFAULT '',
      currency text NOT NULL DEFAULT 'usd',
      rank integer NOT NULL UNIQUE,
      credits integer NOT NULL,
      price_usd integer NOT NULL,
      expires_days integer NOT NULL DEFAULT 365,
      created_at timestamptz NOT NULL DEFAULT now(),
      updated_at timestamptz NOT NULL DEFAULT now()
    );
  `);

  tablesInitialized = true;
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString("hex");
  const derivedKey = crypto.scryptSync(password, salt, 64);
  return `${salt}:${derivedKey.toString("hex")}`;
}

export function verifyPassword(password: string, combinedHash: string): boolean {
  try {
    const parts = combinedHash.split(":");
    if (parts.length !== 2) return false;
    const [salt, key] = parts;
    const keyBuffer = Buffer.from(key, "hex");
    const derivedKey = crypto.scryptSync(password, salt, 64);
    if (keyBuffer.length !== derivedKey.length) return false;
    return crypto.timingSafeEqual(keyBuffer, derivedKey);
  } catch {
    return false;
  }
}

export function generateApiKey(): string {
  return "wn_" + crypto.randomBytes(24).toString("hex");
}

export function generateSessionToken(): string {
  return crypto.randomBytes(32).toString("hex");
}

function toIso(val: unknown): string {
  if (!val) return new Date().toISOString();
  if (val instanceof Date) return val.toISOString();
  if (typeof val === "string") {
    const d = new Date(val);
    return isNaN(d.getTime()) ? val : d.toISOString();
  }
  return String(val);
}

export interface AppUser {
  id: string;
  email: string;
  name: string | null;
  companyName: string | null;
  wordpressSiteUrl: string | null;
  apiKey: string;
  createdAt: string;
}

export interface RegisterInput {
  email: string;
  password: string;
  name?: string;
  companyName?: string;
  wordpressSiteUrl?: string;
}

export async function registerUser(input: RegisterInput): Promise<{ user: AppUser; token: string }> {
  await ensureAuthTables();
  const db = await getAuthDb();

  const email = input.email.trim().toLowerCase();
  if (!email || !email.includes("@")) {
    throw new Error("A valid email address is required.");
  }
  if (!input.password || input.password.length < 8) {
    throw new Error("Password must be at least 8 characters long.");
  }

  // Check existing
  const existing = await db.query<{ id: string }>(
    "SELECT id FROM app_users WHERE email = $1",
    [email]
  );
  if (existing.rows.length > 0) {
    throw new Error("An account with this email address already exists.");
  }

  const passwordHash = hashPassword(input.password);
  const apiKey = generateApiKey();
  const name = input.name?.trim() || null;
  const companyName = input.companyName?.trim() || null;
  const siteUrl = input.wordpressSiteUrl?.trim() || null;

  // Insert user
  const userResult = await db.query<{
    id: string;
    email: string;
    name: string | null;
    company_name: string | null;
    wordpress_site_url: string | null;
    api_key: string;
    created_at: Date;
  }>(
    `INSERT INTO app_users (email, password_hash, name, company_name, wordpress_site_url, api_key)
     VALUES ($1, $2, $3, $4, $5, $6)
     RETURNING id, email, name, company_name, wordpress_site_url, api_key, created_at`,
    [email, passwordHash, name, companyName, siteUrl, apiKey]
  );

  const row = userResult.rows[0];
  const user: AppUser = {
    id: row.id,
    email: row.email,
    name: row.name,
    companyName: row.company_name,
    wordpressSiteUrl: row.wordpress_site_url,
    apiKey: row.api_key,
    createdAt: toIso(row.created_at),
  };

  // Ensure corresponding billing_accounts record exists with external_ref = 'v1:user:<user_id>'
  try {
    const freeTierRaw = await getAppSetting("free_tier_config");
    if (freeTierRaw) {
      const ft = JSON.parse(freeTierRaw) as {
        enabled?: boolean;
        welcome_credits?: number;
      };
      const welcomeCredits = Number(ft.welcome_credits ?? 0);
      if (ft.enabled !== false && Number.isInteger(welcomeCredits) && welcomeCredits > 0) {
        const externalRef = `v1:user:${user.id}`;
        const accountId = await db.createAccount(externalRef);
        const atoms = (BigInt(welcomeCredits) * 1_000_000n).toString();
        await db.transaction(async (tx) => {
          await tx.query(
            `UPDATE billing_accounts
             SET credits_balance = credits_balance + $2::bigint, updated_at = clock_timestamp()
             WHERE id = $1::uuid`,
            [accountId, atoms],
          );
          await tx.query(
            `INSERT INTO credit_ledger (account_id, delta, balance_after, reason, grant_epoch, stripe_event_id)
             SELECT id, $2::bigint, credits_balance, 'welcome_bonus', grant_epoch, $3
             FROM billing_accounts WHERE id = $1::uuid`,
            [accountId, atoms, `welcome:${user.id}`],
          );
        });
      }
    }
  } catch (welcomeErr) {
    console.warn("Welcome credits grant notice:", welcomeErr);
  }
  const externalRef = `v1:user:${user.id}`;
  await db.query(
    `INSERT INTO billing_accounts (id, external_ref)
     VALUES (gen_random_uuid(), $1)
     ON CONFLICT (external_ref) DO NOTHING`,
    [externalRef]
  );

  // Create session (valid 30 days)
  const token = generateSessionToken();
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

  await db.query(
    `INSERT INTO app_sessions (token, user_id, expires_at)
     VALUES ($1, $2, $3)`,
    [token, user.id, expiresAt]
  );

  return { user, token };
}

export async function loginUser(emailInput: string, passwordInput: string): Promise<{ user: AppUser; token: string }> {
  await ensureAuthTables();
  const db = await getAuthDb();

  const email = emailInput.trim().toLowerCase();
  const res = await db.query<{
    id: string;
    email: string;
    password_hash: string;
    name: string | null;
    company_name: string | null;
    wordpress_site_url: string | null;
    api_key: string;
    created_at: Date;
  }>(
    `SELECT id, email, password_hash, name, company_name, wordpress_site_url, api_key, created_at
     FROM app_users
     WHERE email = $1`,
    [email]
  );

  if (res.rows.length === 0) {
    throw new Error("Invalid email or password.");
  }

  const row = res.rows[0];
  const match = verifyPassword(passwordInput, row.password_hash);
  if (!match) {
    throw new Error("Invalid email or password.");
  }

  const user: AppUser = {
    id: row.id,
    email: row.email,
    name: row.name,
    companyName: row.company_name,
    wordpressSiteUrl: row.wordpress_site_url,
    apiKey: row.api_key,
    createdAt: toIso(row.created_at),
  };

  // Create session (valid 30 days)
  const token = generateSessionToken();
  const expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

  await db.query(
    `INSERT INTO app_sessions (token, user_id, expires_at)
     VALUES ($1, $2, $3)`,
    [token, user.id, expiresAt]
  );

  return { user, token };
}

export async function getSessionUser(token: string): Promise<AppUser | null> {
  if (!token) return null;
  await ensureAuthTables();
  const db = await getAuthDb();

  const res = await db.query<{
    id: string;
    email: string;
    name: string | null;
    company_name: string | null;
    wordpress_site_url: string | null;
    api_key: string;
    created_at: Date;
  }>(
    `SELECT u.id, u.email, u.name, u.company_name, u.wordpress_site_url, u.api_key, u.created_at
     FROM app_sessions s
     JOIN app_users u ON s.user_id = u.id
     WHERE s.token = $1 AND s.expires_at > now()`,
    [token]
  );

  if (res.rows.length === 0) return null;

  const row = res.rows[0];
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    companyName: row.company_name,
    wordpressSiteUrl: row.wordpress_site_url,
    apiKey: row.api_key,
    createdAt: toIso(row.created_at),
  };
}

export async function logoutUser(token: string): Promise<void> {
  if (!token) return;
  await ensureAuthTables();
  const db = await getAuthDb();
  await db.query("DELETE FROM app_sessions WHERE token = $1", [token]);
}

export async function getAppSetting(key: string): Promise<string | null> {
  await ensureAuthTables();
  const db = await getAuthDb();
  const res = await db.query<{ value: string }>(
    "SELECT value FROM app_settings WHERE key = $1",
    [key]
  );
  return res.rows[0]?.value ?? null;
}

export async function setAppSetting(key: string, value: string): Promise<void> {
  await ensureAuthTables();
  const db = await getAuthDb();
  await db.query(
    `INSERT INTO app_settings (key, value, updated_at) 
     VALUES ($1, $2, now()) 
     ON CONFLICT (key) DO UPDATE SET value = $2, updated_at = now()`,
    [key, value]
  );
}

export const ADMIN_EMAIL = "malik.webcube@gmail.com";

export function isUserAdmin(email: string | null | undefined): boolean {
  if (!email) return false;
  return email.trim().toLowerCase() === ADMIN_EMAIL.toLowerCase();
}

export async function authenticateAdminRequest(request: Request): Promise<AppUser | null> {
  let token: string | null = null;
  const authHeader = request.headers.get("authorization");
  if (authHeader && authHeader.toLowerCase().startsWith("bearer ")) {
    token = authHeader.slice(7).trim();
  }
  if (!token) {
    const cookieHeader = request.headers.get("cookie");
    if (cookieHeader) {
      const match = cookieHeader.match(/wn_session=([a-zA-Z0-9_-]+)/);
      if (match) token = match[1];
    }
  }
  if (!token) return null;
  const user = await getSessionUser(token);
  if (!user || !isUserAdmin(user.email)) return null;
  return user;
}

export async function updateUserProfile(
  userId: string,
  data: { name?: string; companyName?: string; wordpressSiteUrl?: string }
): Promise<AppUser | null> {
  await ensureAuthTables();
  const db = await getAuthDb();
  const res = await db.query<{
    id: string;
    email: string;
    name: string | null;
    company_name: string | null;
    wordpress_site_url: string | null;
    api_key: string;
    created_at: Date;
  }>(
    `UPDATE app_users 
     SET name = COALESCE($2, name), 
         company_name = COALESCE($3, company_name), 
         wordpress_site_url = COALESCE($4, wordpress_site_url), 
         updated_at = now()
     WHERE id = $1::uuid
     RETURNING id, email, name, company_name, wordpress_site_url, api_key, created_at`,
    [userId, data.name !== undefined ? data.name.trim() : null, data.companyName !== undefined ? data.companyName.trim() : null, data.wordpressSiteUrl !== undefined ? data.wordpressSiteUrl.trim() : null]
  );

  if (res.rows.length === 0) return null;
  const row = res.rows[0];
  return {
    id: row.id,
    email: row.email,
    name: row.name,
    companyName: row.company_name,
    wordpressSiteUrl: row.wordpress_site_url,
    apiKey: row.api_key,
    createdAt: toIso(row.created_at),
  };
}

export async function changeUserPassword(
  userId: string,
  currentPass: string,
  newPass: string
): Promise<{ success: boolean; error?: string }> {
  await ensureAuthTables();
  const db = await getAuthDb();

  const userRes = await db.query<{ password_hash: string }>(
    "SELECT password_hash FROM app_users WHERE id = $1::uuid",
    [userId]
  );
  if (userRes.rows.length === 0) {
    return { success: false, error: "User not found" };
  }

  const currentHash = userRes.rows[0].password_hash;
  if (!verifyPassword(currentPass, currentHash)) {
    return { success: false, error: "Current password is incorrect" };
  }

  if (newPass.length < 6) {
    return { success: false, error: "New password must be at least 6 characters" };
  }

  const newHash = hashPassword(newPass);
  await db.query(
    "UPDATE app_users SET password_hash = $2, updated_at = now() WHERE id = $1::uuid",
    [userId, newHash]
  );

  return { success: true };
}

export async function getEffectiveStripeCredentials(): Promise<{
  secretKey: string;
  publishableKey: string;
  webhookSecret: string;
}> {
  const [dbSecret, dbPublishable, dbWebhook] = await Promise.all([
    getAppSetting("stripe_secret_key"),
    getAppSetting("stripe_publishable_key"),
    getAppSetting("stripe_webhook_secret"),
  ]);

  return {
    secretKey: dbSecret || process.env.STRIPE_SECRET_KEY || "",
    publishableKey: dbPublishable || process.env.NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY || "",
    webhookSecret: dbWebhook || process.env.STRIPE_WEBHOOK_SECRET || "",
  };
}
