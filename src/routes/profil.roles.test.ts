import { describe, it, expect } from "vitest";
import { ROLE_META, FALLBACK_META, getRoleMeta, SELF_ASSIGNABLE_ROLES } from "./profil.roles";

// Must stay in sync with the Postgres `app_role` enum. If you add a value
// there, add it here AND in ROLE_META so /profil renders it correctly.
const APP_ROLES = [
  "customer",
  "farmer",
  "cooperative",
  "admin",
  "transformer",
  "transporter",
] as const;

// UI also uses the alias "coop" (from src/components/app-nav.ts Role type).
const UI_ALIASES = ["coop"] as const;

describe("ROLE_META on /profil", () => {
  it.each([...APP_ROLES, ...UI_ALIASES])(
    "role %s maps to a meta entry with icon + label + color",
    (role) => {
      const m = ROLE_META[role];
      expect(m, `missing ROLE_META["${role}"]`).toBeDefined();
      expect(typeof m.label).toBe("string");
      expect(m.label.length).toBeGreaterThan(0);
      expect(m.icon).toBeTypeOf("function"); // lucide icons are React components
      expect(typeof m.color).toBe("string");
      expect(m.color.length).toBeGreaterThan(0);
    },
  );

  it("labels are unique enough per canonical role (aliases may share)", () => {
    const labels = APP_ROLES.map((r) => ROLE_META[r].label);
    expect(new Set(labels).size).toBe(APP_ROLES.length);
  });

  it("every meta icon renders as a React component (has a callable render path)", () => {
    for (const role of APP_ROLES) {
      const Icon = ROLE_META[role].icon;
      // lucide-react icons are forwardRef objects — either function or object with $$typeof
      expect(Icon).toBeTruthy();
      const isRenderable =
        typeof Icon === "function" ||
        (typeof Icon === "object" && Icon !== null && "$$typeof" in (Icon as object));
      expect(isRenderable).toBe(true);
    }
  });
});

describe("getRoleMeta fallback", () => {
  it("returns FALLBACK_META for unknown role strings instead of throwing", () => {
    const m = getRoleMeta("nonexistent_role_xyz");
    expect(m).toBe(FALLBACK_META);
    expect(m.icon).toBeTruthy();
    expect(m.label).toBe("Rôle");
  });

  it("returns the specific meta for every known app_role (no fallback leak)", () => {
    for (const role of APP_ROLES) {
      expect(getRoleMeta(role)).not.toBe(FALLBACK_META);
    }
  });
});

describe("SELF_ASSIGNABLE_ROLES (Devenir… section on /profil)", () => {
  it("only exposes safe self-claimable roles (never admin)", () => {
    expect(SELF_ASSIGNABLE_ROLES).not.toContain("admin");
    for (const r of SELF_ASSIGNABLE_ROLES) {
      expect(APP_ROLES).toContain(r);
    }
  });

  it("every self-assignable role has ROLE_META so the Devenir button renders", () => {
    for (const r of SELF_ASSIGNABLE_ROLES) {
      const m = ROLE_META[r];
      expect(m, `missing meta for self-assignable role "${r}"`).toBeDefined();
      expect(m.icon).toBeTruthy();
      expect(m.label.length).toBeGreaterThan(0);
    }
  });
});
