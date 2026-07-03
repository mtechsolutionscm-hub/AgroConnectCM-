import { describe, it, expect } from "vitest";
import {
  NAV,
  filterNavForUser,
  bottomNavForUser,
  canShop,
  isAllowed,
  type Role,
  type NavItem,
} from "./app-nav";

/**
 * Role-based access matrix.
 *
 * For every (role, route) pair we assert what the user is allowed to reach.
 * These tests cover:
 *  - sidebar / drawer visibility (filterNavForUser)
 *  - direct URL access intent per route (isAllowed on every NAV entry)
 *  - marketplace buy affordance (canShop)
 *  - mobile bottom bar (bottomNavForUser)
 *
 * Complements the client-side <RoleGuard> and <RedirectRoles> gates:
 * every route wrapped by those components is expected to reject a role
 * whenever isAllowed(nav, true, [role]) is false here.
 */

const ROLES: Role[] = [
  "admin",
  "customer",
  "farmer",
  "transformer",
  "transporter",
  "cooperative",
];

const byPath = (path: string): NavItem => {
  const n = NAV.find((x) => x.to === path);
  if (!n) throw new Error(`NAV entry not found for ${path}`);
  return n;
};

// Expected allow-matrix. true = role may access, false = must be denied.
// Keys are NAV.to paths; every NAV entry must appear.
const ACCESS: Record<string, Partial<Record<Role, boolean>>> = {
  "/":            { admin: false, customer: true,  farmer: true,  transformer: true,  transporter: false, cooperative: true  },
  "/prix":        { admin: true,  customer: true,  farmer: true,  transformer: true,  transporter: true,  cooperative: true  },
  "/agribot":     { admin: false, customer: false, farmer: true,  transformer: true,  transporter: false, cooperative: true  },
  "/alerts":      { admin: true,  customer: false, farmer: true,  transformer: true,  transporter: true,  cooperative: true  },
  "/trainings":   { admin: false, customer: true,  farmer: true,  transformer: true,  transporter: true,  cooperative: true  },
  "/jobs":        { admin: false, customer: true,  farmer: true,  transformer: true,  transporter: true,  cooperative: true  },
  "/cooperatives":{ admin: false, customer: true,  farmer: true,  transformer: true,  transporter: false, cooperative: true  },
  "/credit":      { admin: false, customer: false, farmer: true,  transformer: true,  transporter: false, cooperative: true  },
  "/wallet":      { admin: false, customer: true,  farmer: true,  transformer: true,  transporter: true,  cooperative: true  },
  "/orders":      { admin: false, customer: true,  farmer: true,  transformer: true,  transporter: false, cooperative: true  },
  "/deliveries":  { admin: true,  customer: false, farmer: false, transformer: false, transporter: true,  cooperative: false },
  "/dashboard":   { admin: false, customer: true,  farmer: true,  transformer: true,  transporter: true,  cooperative: true  },
  "/notifications":{admin: true,  customer: true,  farmer: true,  transformer: true,  transporter: true,  cooperative: true  },
  "/cms":         { admin: true,  customer: false, farmer: false, transformer: false, transporter: false, cooperative: false },
  "/admin":       { admin: true,  customer: false, farmer: false, transformer: false, transporter: false, cooperative: false },
};

describe("Access matrix — every NAV route is covered", () => {
  it("declares an expectation for every NAV entry", () => {
    const missing = NAV.map((n) => n.to).filter((p) => !(p in ACCESS));
    expect(missing).toEqual([]);
  });
});

describe("isAllowed — direct URL / nav visibility per role", () => {
  for (const path of Object.keys(ACCESS)) {
    describe(`route ${path}`, () => {
      const nav = byPath(path);
      for (const role of ROLES) {
        const expected = ACCESS[path][role] ?? false;
        it(`${role} → ${expected ? "allowed" : "denied"}`, () => {
          expect(isAllowed(nav, true, [role])).toBe(expected);
        });
      }
    });
  }
});

describe("Guest (not signed in)", () => {
  it("cannot reach any auth-required route", () => {
    for (const nav of NAV) {
      if (nav.auth) expect(isAllowed(nav, false, [])).toBe(false);
    }
  });
  it("can browse core public marketplace pages", () => {
    for (const p of ["/", "/prix", "/trainings", "/jobs", "/cooperatives"]) {
      expect(isAllowed(byPath(p), false, [])).toBe(true);
    }
  });
});

describe("canShop — buyer affordance", () => {
  it.each<[Role[], boolean]>([
    [["admin"], false],
    [["transporter"], false],
    [["admin", "transporter"], false],
    [["customer"], true],
    [["farmer"], true],
    [["cooperative"], true],
    [["transformer"], true],
    [["admin", "customer"], true], // buyer role wins
    [[], true],                    // signed-in, no role assigned yet
  ])("roles=%j → canShop=%s", (roles, expected) => {
    expect(canShop(roles)).toBe(expected);
  });
});

describe("filterNavForUser — sidebar totals per role", () => {
  it.each(ROLES)("role %s only sees routes the matrix allows", (role) => {
    const visible = new Set(filterNavForUser(NAV, true, [role]).map((n) => n.to));
    for (const path of Object.keys(ACCESS)) {
      const shouldSee = ACCESS[path][role] ?? false;
      expect(visible.has(path), `${role} vs ${path}`).toBe(shouldSee);
    }
  });

  it("admin never sees consumer routes in sidebar", () => {
    const items = filterNavForUser(NAV, true, ["admin"]).map((n) => n.to);
    for (const p of ["/", "/cart", "/agribot", "/credit", "/orders", "/cooperatives", "/trainings", "/jobs", "/wallet", "/dashboard"]) {
      expect(items, `admin should not see ${p}`).not.toContain(p);
    }
  });

  it("transporter never sees buyer/coop routes in sidebar", () => {
    const items = filterNavForUser(NAV, true, ["transporter"]).map((n) => n.to);
    for (const p of ["/", "/agribot", "/credit", "/orders", "/cooperatives"]) {
      expect(items, `transporter should not see ${p}`).not.toContain(p);
    }
  });
});

describe("bottomNavForUser — mobile bar per role", () => {
  it("guest gets the fixed guest set (4 items)", () => {
    const items = bottomNavForUser(false, []).map((n) => n.to);
    expect(items).toHaveLength(4);
    expect(items).toEqual(["/", "/prix", "/cooperatives", "/auth"]);
  });

  it.each(ROLES)("role %s gets exactly 4 unique quick actions", (role) => {
    const items = bottomNavForUser(true, [role]);
    expect(items).toHaveLength(4);
    expect(new Set(items.map((i) => i.to)).size).toBe(4);
  });

  it("admin bottom bar never links to marketplace or cart", () => {
    const items = bottomNavForUser(true, ["admin"]).map((n) => n.to);
    for (const p of ["/", "/cart", "/agribot", "/orders", "/wallet"]) {
      expect(items).not.toContain(p);
    }
  });

  it("transporter bottom bar surfaces deliveries, not marketplace", () => {
    const items = bottomNavForUser(true, ["transporter"]).map((n) => n.to);
    expect(items).toContain("/deliveries");
    expect(items).not.toContain("/");
    expect(items).not.toContain("/cart");
  });
});

describe("Multi-role users — union permissions", () => {
  it("admin + farmer keeps admin surface and grants farmer tools", () => {
    const items = new Set(filterNavForUser(NAV, true, ["admin", "farmer"]).map((n) => n.to));
    expect(items.has("/admin")).toBe(true);
    expect(items.has("/agribot")).toBe(true);
    expect(items.has("/credit")).toBe(true);
  });

  it("customer + transporter can shop AND see deliveries", () => {
    const roles: Role[] = ["customer", "transporter"];
    expect(canShop(roles)).toBe(true);
    const items = new Set(filterNavForUser(NAV, true, roles).map((n) => n.to));
    expect(items.has("/deliveries")).toBe(true);
    expect(items.has("/orders")).toBe(true);
  });
});
