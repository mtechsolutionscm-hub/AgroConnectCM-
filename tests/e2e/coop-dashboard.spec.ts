/**
 * Smoke test: cooperative dashboard end-to-end
 *
 * Flow:
 *  1. Provision an admin user + a cooperative via service-role.
 *  2. Admin generates coop credentials (via server function, since UI dialog).
 *  3. Coop logs in on /coop-login with those credentials.
 *  4. Coop dashboard renders with wallets + members sections.
 *
 * Run:
 *   bunx playwright test tests/e2e/coop-dashboard.spec.ts
 */
import { test, expect } from "@playwright/test";
import { createClient } from "@supabase/supabase-js";
import bcrypt from "bcryptjs";
import { randomUUID, randomBytes } from "node:crypto";

const URL = process.env.SUPABASE_URL!;
const SR = process.env.SUPABASE_SERVICE_ROLE_KEY!;
const BASE = process.env.E2E_BASE_URL ?? "http://localhost:8080";

test("coop dashboard smoke: seed → login → render", async ({ page }) => {
  const admin = createClient(URL, SR, { auth: { persistSession: false } });

  // 1. Seed an owner user + coop
  const email = `e2e-coop-owner-${randomUUID()}@agroconnect.test`;
  const { data: user, error: uErr } = await admin.auth.admin.createUser({
    email, password: "e2e-Passw0rd!", email_confirm: true,
  });
  expect(uErr).toBeNull();
  const ownerId = user.user!.id;

  const coopId = randomUUID();
  await admin.from("cooperatives").insert({
    id: coopId, name: `E2E Coop ${coopId.slice(0, 6)}`, owner_id: ownerId, region: "Centre",
  });

  // 2. Seed a coop credential directly (bypasses the admin UI for smoke speed)
  const login_id = `coop-${coopId.replace(/-/g, "").slice(0, 8)}`;
  const password = randomBytes(6).toString("hex");
  const password_hash = await bcrypt.hash(password, 12);
  await admin.from("coop_credentials").insert({
    cooperative_id: coopId, login_id, password_hash,
  });

  // 3. Log in via UI
  await page.goto(`${BASE}/coop-login`);
  await page.getByLabel("Identifiant coopérative").fill(login_id);
  await page.getByLabel("Mot de passe").fill(password);
  await page.getByRole("button", { name: /se connecter/i }).click();

  // 4. Landed on dashboard
  await page.waitForURL(/\/coop-dashboard/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(/E2E Coop/);
  await expect(page.getByText("Solde total")).toBeVisible();
  await expect(page.getByRole("tab", { name: /Membres/ })).toBeVisible();

  // Cleanup
  await admin.from("cooperatives").delete().eq("id", coopId);
  await admin.auth.admin.deleteUser(ownerId);
});
