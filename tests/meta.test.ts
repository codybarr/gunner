// The bench, the smithy and the save (docs/spike-plan.md, "E", acceptance).
import { describe, expect, test } from "bun:test";
import { createRng } from "../src/core/rng";
import { RARITIES, SLOTS, type Gun, type MetaSave, type Offer, type Part, type PartId, type Rarity, type Rng, type RunState, type Slot } from "../src/core/types";
import { config } from "../src/config";
import { rarityWeights, rollOffers, rollOffersFrom } from "../src/meta/offers";
import { memoryStore, newMeta, parseMeta, sanitizeMeta } from "../src/meta/save";
import { canFit, fit, stamp } from "../src/meta/smith";
import { PART_BY_ID, PARTS } from "../src/sim/gun/parts";
import { makeGame } from "./helpers";

// ---- a full-size catalogue: 8 slots × (2 stock, 2 tooled, 1 signed) = 40 parts
const RAR_PLAN: Rarity[] = ["stock", "stock", "tooled", "tooled", "signed"];
const CAT: Part[] = [];
for (const slot of SLOTS) {
  RAR_PLAN.forEach((rarity, k) => {
    CAT.push({ id: `${slot}-${k}`, name: `${slot} ${k}`, slot, rarity, tags: [], does: "", cost: "" });
  });
}
const CAT_BY_ID: Record<PartId, Part> = Object.fromEntries(CAT.map((p) => [p.id, p]));

function emptyParts(): Record<Slot, Part | null> {
  return { barrel: null, action: null, magazine: null, round: null, muzzle: null, sight: null, grip: null, charm: null };
}
function fakeGun(parts = emptyParts()): Gun {
  return { parts } as unknown as Gun; // rollOffers reads only gun.parts
}
function fakeRun(over: Partial<RunState> = {}): RunState {
  return {
    seed: 1, depth: 1, benches: 0, phase: "bench", proof: false, offers: [], excluded: [], declined: [], stamped: [],
    kills: 0, brass: 0, rerolls: 0, time: 0, ...over,
  };
}
function subset<T>(rng: Rng, items: readonly T[], p: number): T[] {
  return items.filter(() => rng.chance(p));
}

/** A random but legal situation: a gun, a save, a run. */
function randomCase(rng: Rng, cat: readonly Part[]) {
  const parts = emptyParts();
  for (const slot of SLOTS) {
    if (!rng.chance(0.5)) continue;
    const inSlot = cat.filter((p) => p.slot === slot);
    if (inSlot.length) parts[slot] = rng.pick(inSlot);
  }
  const meta = newMeta();
  meta.stamped = subset(rng, cat, rng.next()).map((p) => p.id);
  // fitted at the smithy: some still on the gun, some replaced since (both excluded)
  const excluded = subset(rng, cat, rng.next() * 0.3).map((p) => p.id);
  const declined = subset(rng, cat, 0.2).map((p) => p.id);
  const run = fakeRun({ depth: 1 + rng.int(12), excluded, declined });
  return { gun: fakeGun(parts), meta, run, proof: rng.chance(0.4) };
}

function eligible(cat: readonly Part[], run: RunState, gun: Gun, meta: MetaSave, proof: boolean): Part[] {
  return cat.filter((p) =>
    gun.parts[p.slot]?.id !== p.id && !run.excluded.includes(p.id) && !(p.rarity === "signed" && run.depth <= 1) &&
    !(proof && meta.stamped.includes(p.id)));
}

describe("rollOffers", () => {
  test("10,000 random rolls keep every rule", () => {
    const rng = createRng(12345);
    const out: Offer[] = [];
    let threes = 0, proofs = 0, thin = 0;
    for (let k = 0; k < 10_000; k++) {
      // sometimes a thin catalogue, so the fallbacks get exercised
      const cat = k % 5 === 0 ? subset(rng, CAT, 0.25) : CAT;
      const { gun, meta, run, proof } = randomCase(rng, cat);
      const n = rollOffersFrom(cat, run, gun, meta, rng.fork(`r${k}`), proof, out);
      expect(out.length).toBe(n);

      const unstamped = eligible(cat, run, gun, meta, true);
      const effProof = proof && unstamped.length > 0;
      const pool = eligible(cat, run, gun, meta, effProof);
      const slotsAvail = new Set(pool.map((p) => p.slot)).size;
      expect(n).toBe(Math.min(3, slotsAvail));
      if (slotsAvail >= 3) threes++; else thin++;

      const slots = new Set(out.map((o) => o.part.slot));
      expect(slots.size).toBe(n); // all different slots
      for (const o of out) {
        expect(run.excluded).not.toContain(o.part.id);
        expect(gun.parts[o.part.slot]?.id).not.toBe(o.part.id);
        if (run.depth === 1) expect(o.part.rarity).not.toBe("signed");
        expect(o.replaces).toBe(gun.parts[o.part.slot]);
        expect(o.proof).toBe(effProof);
        if (effProof) { proofs++; expect(meta.stamped).not.toContain(o.part.id); }
      }
    }
    expect(threes).toBeGreaterThan(5000);
    expect(thin).toBeGreaterThan(100);
    expect(proofs).toBeGreaterThan(1000);
  });

  test("the same seed and state give the same offers", () => {
    const rng = createRng(99);
    for (let k = 0; k < 200; k++) {
      const c = randomCase(rng, CAT);
      const a: Offer[] = [], b: Offer[] = [];
      rollOffersFrom(CAT, c.run, c.gun, c.meta, createRng(k), c.proof, a);
      rollOffersFrom(CAT, c.run, c.gun, c.meta, createRng(k), c.proof, b);
      expect(b.map((o) => o.part.id)).toEqual(a.map((o) => o.part.id));
    }
  });

  test("offer objects are reused, not reallocated", () => {
    const out: Offer[] = [];
    const run = fakeRun({ depth: 3 }), gun = fakeGun(), meta = newMeta(), rng = createRng(5);
    rollOffersFrom(CAT, run, gun, meta, rng, false, out);
    const first = out.slice();
    rollOffersFrom(CAT, run, gun, meta, rng, false, out);
    for (let i = 0; i < 3; i++) expect(out[i]).toBe(first[i]!);
  });

  for (const depth of [1, 9]) {
    test(`rarity share at depth ${depth} is within 3 points of the config`, () => {
      const w = rarityWeights(depth, new Float64Array(3));
      const total = w[0]! + w[1]! + w[2]!;
      // config, with signed removed on floor 1 (never offered there) and the rest kept in ratio
      const cfg = depth === 1 ? config.meta.rarityNear : config.meta.rarityFar;
      const expected = cfg.map((v, r) => (depth === 1 && r === 2 ? 0 : v));
      const expTotal = expected.reduce((a, b) => a + b, 0);
      for (let r = 0; r < 3; r++) expect(Math.abs((w[r]! / total) * 100 - (expected[r]! / expTotal) * 100)).toBeLessThan(1e-9);

      const counts = [0, 0, 0];
      const out: Offer[] = [];
      const run = fakeRun({ depth }), gun = fakeGun(), meta = newMeta(), rng = createRng(depth * 7);
      let all = 0;
      for (let k = 0; k < 20_000; k++) {
        const n = rollOffersFrom(CAT, run, gun, meta, rng, false, out);
        for (let i = 0; i < n; i++) { counts[RARITIES.indexOf(out[i]!.part.rarity)]!++; all++; }
      }
      for (let r = 0; r < 3; r++) {
        const share = (counts[r]! / all) * 100;
        expect(Math.abs(share - (expected[r]! / expTotal) * 100)).toBeLessThan(3);
      }
      if (depth === 9) expect(Math.abs((counts[2]! / all) * 100 - 20)).toBeLessThan(3);
    });
  }

  test("a pool cut to two slots gives two offers; to nothing gives none", () => {
    const two = CAT.filter((p) => p.slot === "barrel" || p.slot === "grip");
    const out: Offer[] = [];
    expect(rollOffersFrom(two, fakeRun({ depth: 4 }), fakeGun(), newMeta(), createRng(1), false, out)).toBe(2);
    expect(out.length).toBe(2);
    expect(new Set(out.map((o) => o.part.slot))).toEqual(new Set<Slot>(["barrel", "grip"]));

    expect(rollOffersFrom([], fakeRun(), fakeGun(), newMeta(), createRng(1), true, out)).toBe(0);
    expect(out.length).toBe(0);

    // everything excluded or on the gun
    const run = fakeRun({ depth: 5, excluded: CAT.filter((p) => p.slot !== "charm").map((p) => p.id) });
    const parts = emptyParts();
    const charms = CAT.filter((p) => p.slot === "charm");
    parts.charm = charms[0]!;
    run.excluded.push(...charms.slice(1).map((p) => p.id));
    expect(() => rollOffersFrom(CAT, run, fakeGun(parts), newMeta(), createRng(2), true, out)).not.toThrow();
    expect(out.length).toBe(0);
  });

  test("a part fitted at the smithy is never offered, even after it is replaced", () => {
    const fitted = CAT_BY_ID["barrel-0"]!;
    const run = fakeRun({ depth: 4, excluded: [fitted.id] });
    const parts = emptyParts();
    const out: Offer[] = [];
    const rng = createRng(3);
    const meta = newMeta();
    meta.stamped = [fitted.id, "grip-1", "round-2"]; // stamped but unfitted parts may still come up
    let unfittedStampedSeen = 0;
    for (let k = 0; k < 5000; k++) {
      parts.barrel = k < 2500 ? fitted : CAT_BY_ID["barrel-3"]!; // replaced half-way
      rollOffersFrom(CAT, run, fakeGun(parts), meta, rng, k % 3 === 2, out);
      for (const o of out) {
        expect(o.part.id).not.toBe(fitted.id);
        if (!o.proof && (o.part.id === "grip-1" || o.part.id === "round-2")) unfittedStampedSeen++;
      }
    }
    expect(unfittedStampedSeen).toBeGreaterThan(0);
  });

  test("a proof bench with nothing unstamped falls back, with proof: false", () => {
    const meta = newMeta();
    meta.stamped = CAT.map((p) => p.id);
    const out: Offer[] = [];
    expect(rollOffersFrom(CAT, fakeRun({ depth: 3 }), fakeGun(), meta, createRng(4), true, out)).toBe(3);
    for (const o of out) expect(o.proof).toBe(false);
  });

  test("empty slots on the gun are drawn more often", () => {
    const parts = emptyParts();
    for (const s of SLOTS.slice(0, 4)) parts[s] = CAT.find((p) => p.slot === s)!;
    const out: Offer[] = [];
    const rng = createRng(8);
    let empty = 0, full = 0;
    for (let k = 0; k < 4000; k++) {
      rollOffersFrom(CAT, fakeRun({ depth: 5 }), fakeGun(parts), newMeta(), rng, false, out);
      for (const o of out) (o.replaces ? full++ : empty++);
    }
    expect(empty).toBeGreaterThan(full * 1.3);
  });

  test("rollOffers works over the real catalogue", () => {
    const out: Offer[] = [];
    const n = rollOffers(fakeRun({ depth: 2 }), fakeGun(), newMeta(), createRng(1), false, out);
    expect(n).toBe(Math.min(3, new Set(PARTS.map((p) => p.slot)).size));
  });
});

describe("save", () => {
  // three real parts in three different slots (works with the stub catalogue and the real one)
  const three: Part[] = [];
  for (const p of PARTS) if (three.length < 3 && !three.some((q) => q.slot === p.slot)) three.push(p);

  test("round trip", () => {
    const store = memoryStore();
    const m = newMeta();
    m.stamped = three.map((p) => p.id);
    m.fitted[three[0]!.slot] = three[0]!.id;
    m.seen = [...m.stamped];
    m.hallmarks = ["some-hallmark"];
    m.stats = { runs: 3, bestDepth: 4, kills: 512, benches: 7 };
    store.save(m);
    expect(store.load()).toEqual(m);
    expect(store.load()).not.toBe(m);
  });

  test("a corrupt or old save loads as a new one", () => {
    expect(parseMeta("{not json")).toEqual(newMeta());
    expect(parseMeta("")).toEqual(newMeta());
    expect(parseMeta("null")).toEqual(newMeta());
    expect(parseMeta("42")).toEqual(newMeta());
    expect(parseMeta(JSON.stringify({ v: 0, stamped: [three[0]!.id] }))).toEqual(newMeta());
    expect(sanitizeMeta({ v: 2, stamped: [three[0]!.id] })).toEqual(newMeta());
  });

  test("tolerant load: unknown ids dropped, unstamped fitted cleared, over-cap trimmed", () => {
    const lookup = (id: PartId) => CAT_BY_ID[id];
    const m = sanitizeMeta({
      v: 1,
      stamped: ["barrel-0", "gone-part", "grip-0", "charm-4", "round-1", 7, "barrel-0"],
      fitted: { barrel: "barrel-0", grip: "grip-0", charm: "charm-4", sight: "sight-0", round: "grip-1", muzzle: "nope" },
      fitCap: 2,
      seen: ["barrel-0", "gone-part"],
      hallmarks: ["h", 3],
      stats: { runs: 2, bestDepth: "x", kills: -4 },
    }, lookup);
    expect(m.stamped).toEqual(["barrel-0", "grip-0", "charm-4", "round-1"]);
    expect(m.fitted).toEqual({ barrel: "barrel-0", grip: "grip-0" }); // charm trimmed; sight unstamped; round wrong slot
    expect(m.seen).toContain("barrel-0");
    expect(m.seen).not.toContain("gone-part");
    expect(m.hallmarks).toEqual(["h"]);
    expect(m.stats).toEqual({ runs: 2, bestDepth: 0, kills: 0, benches: 0 });
  });

  test("a game loads its save through the tolerant path", () => {
    const store = memoryStore();
    store.save({ ...newMeta(), stamped: [three[0]!.id, "no-such-part"] } as MetaSave);
    const game = makeGame(1, store);
    expect(game.meta.stamped).toEqual([three[0]!.id]);
  });
});

describe("smithy", () => {
  const three: Part[] = [];
  for (const p of PARTS) if (three.length < 3 && !three.some((q) => q.slot === p.slot)) three.push(p);

  test("fit refuses an unstamped part and a third part at fitCap 2", () => {
    const m = newMeta();
    expect(m.fitCap).toBe(2);
    const [a, b, c] = three as [Part, Part, Part];
    expect(fit(m, a.slot, a.id)).toBe(false); // not stamped
    for (const p of three) expect(stamp(m, p.id)).toBe(true);
    expect(stamp(m, a.id)).toBe(false); // already
    expect(stamp(m, "no-such-part")).toBe(false);
    expect(fit(m, b.slot, a.id)).toBe(a.slot === b.slot); // wrong slot
    expect(fit(m, a.slot, a.id)).toBe(true);
    expect(fit(m, b.slot, b.id)).toBe(true);
    expect(canFit(m, c.slot, c.id)).toBe(false);
    expect(fit(m, c.slot, c.id)).toBe(false); // over the cap
    expect(fit(m, a.slot, a.id)).toBe(true); // refitting the same slot is fine
    expect(fit(m, a.slot, null)).toBe(true);
    expect(fit(m, c.slot, c.id)).toBe(true);
    expect(Object.keys(m.fitted).length).toBe(2);
  });

  test("a fitted part never shows at that run's benches", () => {
    const game = makeGame(11);
    const part = three[0]!;
    game.debug.stamp(part.id);
    expect(game.fit(part.slot, part.id)).toBe(true);
    game.startRun(11);
    expect(game.s.run.excluded).toEqual([part.id]);
    const out: Offer[] = [];
    const rng = createRng(1);
    for (let k = 0; k < 2000; k++) {
      rollOffers(game.s.run, game.s.gun, game.meta, rng, k % 3 === 0, out);
      for (const o of out) expect(o.part.id).not.toBe(part.id);
    }
    expect(PART_BY_ID[part.id]).toBe(part);
  });
});
