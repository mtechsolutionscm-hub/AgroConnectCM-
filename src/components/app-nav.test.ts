import { describe, it, expect } from "vitest";
import {
  NAV,
  filterNavForUser,
  bottomNavForUser,
  GUEST_BOTTOM,
  type Role,
} from "./app-nav";

const paths = (items: { to: string }[]) => items.map((i) => i.to);

describe("filterNavForUser (sidebar + drawer)", () => {
  it("guest sees only public, non-auth items", () => {
    const items = paths(filterNavForUser(NAV, false, []));
    expect(items).toEqual(["/", "/prix", "/trainings", "/jobs", "/cooperatives"]);
    expect(items).not.toContain("/agribot");
    expect(items).not.toContain("/credit");
    expect(items).not.toContain("/dashboard");
    expect(items).not.toContain("/cms");
  });

  it("customer: no AgriBot, no Credit, no Climat (role-restricted)", () => {
    const items = paths(filterNavForUser(NAV, true, ["customer"]));
    expect(items).toContain("/");
    expect(items).toContain("/prix");
    expect(items).toContain("/dashboard");
    expect(items).toContain("/cms");
    expect(items).not.toContain("/agribot");
    expect(items).not.toContain("/credit");
    expect(items).not.toContain("/alerts");
  });

  it("farmer sees AgriBot, Credit, Climat", () => {
    const items = paths(filterNavForUser(NAV, true, ["farmer"]));
    for (const p of ["/agribot", "/credit", "/alerts", "/dashboard", "/cms"]) {
      expect(items).toContain(p);
    }
  });

  it("transporter sees Climat but NOT AgriBot or Credit", () => {
    const items = paths(filterNavForUser(NAV, true, ["transporter"]));
    expect(items).toContain("/alerts");
    expect(items).toContain("/dashboard");
    expect(items).not.toContain("/agribot");
    expect(items).not.toContain("/credit");
  });

  it("transformer sees AgriBot, Credit, Climat", () => {
    const items = paths(filterNavForUser(NAV, true, ["transformer"]));
    for (const p of ["/agribot", "/credit", "/alerts"]) {
      expect(items).toContain(p);
    }
  });

  it("coop sees AgriBot, Credit, Climat", () => {
    const items = paths(filterNavForUser(NAV, true, ["coop"]));
    for (const p of ["/agribot", "/credit", "/alerts"]) {
      expect(items).toContain(p);
    }
  });

  it("admin sees every nav entry", () => {
    const items = paths(filterNavForUser(NAV, true, ["admin"]));
    for (const n of NAV) expect(items).toContain(n.to);
  });

  it("multiple roles union their permissions", () => {
    const items = paths(filterNavForUser(NAV, true, ["customer", "farmer"]));
    expect(items).toContain("/agribot");
    expect(items).toContain("/credit");
    expect(items).toContain("/alerts");
  });

  it("signed-in with zero roles: only public + auth-only unrestricted items", () => {
    const items = paths(filterNavForUser(NAV, true, []));
    expect(items).toContain("/dashboard");
    expect(items).toContain("/cms");
    expect(items).not.toContain("/agribot");
    expect(items).not.toContain("/credit");
    expect(items).not.toContain("/alerts");
  });
});

describe("bottomNavForUser (mobile bottom bar)", () => {
  it("guest gets the guest bottom set", () => {
    expect(paths(bottomNavForUser(false, []))).toEqual(paths(GUEST_BOTTOM));
  });

  it.each<[Role, string[]]>([
    ["admin", ["/dashboard", "/admin/focal-points", "/prix"]],
    ["farmer", ["/dashboard", "/prix", "/agribot"]],
    ["transformer", ["/dashboard", "/", "/agribot"]],
    ["transporter", ["/dashboard", "/", "/alerts"]],
    ["coop", ["/dashboard", "/cooperatives", "/prix"]],
    ["customer", ["/", "/cart", "/dashboard"]],
  ])("role %s gets its own 3 quick-access slots", (role, expected) => {
    expect(paths(bottomNavForUser(true, [role]))).toEqual(expected);
  });

  it("always returns exactly 3 items and no duplicates", () => {
    const roles: Role[] = ["admin", "customer", "farmer", "transformer", "transporter", "coop"];
    for (const r of roles) {
      const items = bottomNavForUser(true, [r]);
      expect(items).toHaveLength(3);
      expect(new Set(paths(items)).size).toBe(3);
    }
  });
});
