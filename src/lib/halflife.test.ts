import { describe, expect, it } from "vitest";
import { fakeSupabase } from "../../test/fakes/supabase";
import { exciteParticle, exciteState, freshness, isDecaying, listDecaying, touchParticle } from "./halflife";

const DAY = 86_400_000;
const NOW = new Date("2026-12-05T12:00:00Z");
const ago = (days: number) => new Date(NOW.getTime() - days * DAY).toISOString();
const later = (days: number) => new Date(NOW.getTime() + days * DAY);

describe("freshness", () => {
  it("loses 10% a month and never drops under 40%", () => {
    expect(freshness(ago(0), NOW)).toBe(1);
    expect(freshness(ago(30), NOW)).toBeCloseTo(0.9);
    expect(freshness(ago(120), NOW)).toBeCloseTo(0.6);
    expect(freshness(ago(180), NOW)).toBeCloseTo(0.4);
    expect(freshness(ago(360), NOW)).toBe(0.4);
  });
  it("is decaying only under 60%", () => {
    expect(isDecaying(freshness(ago(120), NOW))).toBe(false);
    expect(isDecaying(freshness(ago(121), NOW))).toBe(true);
  });
  it("fields never decay", () => {
    const s = exciteState({ level: "field", excited_at: ago(400), excite_pending_at: null }, NOW);
    expect(s).toMatchObject({ freshness: 1, decaying: false });
  });
  it("says when the second Excite is allowed", () => {
    const s = exciteState({ level: "concept", excited_at: ago(200), excite_pending_at: ago(2) }, NOW);
    expect(s.decaying).toBe(true);
    expect(s.pendingSince).toBe(ago(2));
    expect(s.nextAllowed).toBe(ago(-5));
  });
});

const db = (rows: Record<string, unknown>[]) => fakeSupabase({ nodes: rows });
const node = (s: ReturnType<typeof fakeSupabase>, id = "q") => s.db().nodes.find((n) => n.id === id)!;

describe("exciteParticle", () => {
  it("refreshes a particle that is not decaying", async () => {
    const s = db([{ id: "q", level: "concept", excited_at: ago(40), excite_pending_at: null }]);
    const r = await exciteParticle(s as never, "q", NOW);
    expect(node(s).excited_at).toBe(NOW.toISOString());
    expect(r.freshness).toBe(1);
  });
  it("needs two Excites at least 7 days apart once decaying", async () => {
    const s = db([{ id: "q", level: "concept", excited_at: ago(150), excite_pending_at: null }]);
    const first = await exciteParticle(s as never, "q", NOW);
    expect(first.decaying).toBe(true);
    expect(node(s).excite_pending_at).toBe(NOW.toISOString());
    expect(node(s).excited_at).toBe(ago(150));

    await expect(exciteParticle(s as never, "q", later(3))).rejects.toThrow(/^Excite again on 12 Dec$/);
    expect(node(s).excited_at).toBe(ago(150));
    expect(node(s).excite_pending_at).toBe(NOW.toISOString());

    const second = await exciteParticle(s as never, "q", later(7));
    expect(second).toMatchObject({ freshness: 1, decaying: false, pendingSince: null });
    expect(node(s).excited_at).toBe(later(7).toISOString());
    expect(node(s).excite_pending_at).toBeNull();
  });
});

describe("touchParticle", () => {
  it("re-excites a particle that is not decaying", async () => {
    const s = db([{ id: "q", level: "concept", excited_at: ago(60), excite_pending_at: null }]);
    await touchParticle(s as never, "q", NOW);
    expect(node(s).excited_at).toBe(NOW.toISOString());
  });
  it("leaves a decaying particle and a field alone", async () => {
    const s = db([
      { id: "q", level: "concept", excited_at: ago(150), excite_pending_at: null },
      { id: "f", level: "field", excited_at: ago(60), excite_pending_at: null },
    ]);
    await touchParticle(s as never, "q", NOW);
    await touchParticle(s as never, "f", NOW);
    expect(node(s).excited_at).toBe(ago(150));
    expect(node(s, "f").excited_at).toBe(ago(60));
  });
});

describe("listDecaying", () => {
  it("lists decaying particles, least fresh first, with their field and kind", async () => {
    const s = db([
      { id: "f", title: "Physics", level: "field", parent_id: null, colour: "#112233", excited_at: ago(400), excite_pending_at: null },
      { id: "h", title: "Spin", level: "topic", parent_id: "f", excited_at: ago(130), excite_pending_at: null },
      { id: "q", title: "Pauli", level: "concept", parent_id: "h", excited_at: ago(170), excite_pending_at: null },
      { id: "l", title: "Planck", level: "concept", parent_id: "f", excited_at: ago(10), excite_pending_at: null },
    ]);
    const list = await listDecaying(s as never, NOW);
    expect(list.map((d) => [d.id, d.kind])).toEqual([
      ["q", "quark"],
      ["h", "hadron"],
    ]);
    expect(list[0].field).toEqual({ id: "f", title: "Physics", colour: "#112233" });
  });
});

describe("with decay turned off", () => {
  it("opening a particle always brings it back, so turning decay on later doesn't find it faded", async () => {
    const s = db([{ id: "q", level: "concept", excited_at: ago(300), excite_pending_at: ago(2) }]);
    await touchParticle(s as never, "q", NOW, false);
    expect(node(s)).toMatchObject({ excited_at: NOW.toISOString(), excite_pending_at: null });
  });
});
