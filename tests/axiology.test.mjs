import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { modes, quote, defaultRule, validRule } from "../lib/value.ts";
import { enter, freshWorld, configOf, park } from "../lib/worlds.ts";
import {
  createInitialMarketplaceState as blank,
  importMarketplaceData,
  exportMarketplaceData,
} from "../lib/storage.ts";
import { catalogService } from "../lib/catalog-service.ts";
import { orderService } from "../lib/services/order-service.ts";
import { csv, replay, conditions, control } from "../lib/research.ts";
import { discover } from "../lib/discovery.ts";

const data = JSON.parse(readFileSync("research/synthetic.json", "utf8"));
const item = {
  ...data.snapshot[0],
  tags: ["art"],
  status: "NOW",
  origin: { kind: "CURATED", label: "Test" },
};
const newWorld = () =>
  freshWorld(blank(), configOf(blank()), crypto.randomUUID(), () => 0);
const restore = (s) =>
  importMarketplaceData(JSON.stringify(exportMarketplaceData(s)));

test("A08/A09 price determinism, bounds, inverse heat and micro precision", () => {
  const p = { ...item, priceAtomic: "123456789123456789123456789" };
  for (const mode of modes) {
    const rule = { ...defaultRule, mode };
    assert.equal(
      quote(p, rule),
      quote({ ...p }, JSON.parse(JSON.stringify(rule))),
    );
    assert.equal(
      catalogService.list([p], [], [], [], rule)[0].priceAtomic,
      quote(p, rule),
    );
  }
  const cost = (mode, extra = {}) =>
    BigInt(quote(p, { ...defaultRule, mode, ...extra }));
  assert.equal(cost("fixed"), BigInt(p.priceAtomic));
  assert.equal(cost("custom", { percent: 7 }), (cost("fixed") * 7n) / 100n);
  assert.equal(cost("zero"), 0n);
  assert.equal(cost("uniform", { uniformAtomic: "1" }), 1n);
  assert.notEqual(cost("random"), cost("random", { seed: "west" }));
  assert.ok(cost("scarcity") >= cost("fixed"));
  assert.ok(
    [0n, 1n].includes(
      2n * cost("fixed") - cost("reverse") - cost("popularity"),
    ),
  );
  for (const bad of [
    { percent: 1.2 },
    { percent: 1001 },
    { mode: "script" },
    { uniformAtomic: "1e5" },
    { seed: " " },
    { code: "return 0" },
  ]) {
    assert.equal(validRule({ ...defaultRule, ...bad }), false);
    assert.throws(() => quote(item, { ...defaultRule, ...bad }));
  }
});

test("A02/A06/A10 switch, duplicate, reprice, round trip, remove without losing Agora", () => {
  const original = {
    ...blank(),
    cartProductIds: ["a"],
    favoriteProductIds: ["a"],
    shelves: [{ name: "x", ids: ["a"] }],
  };
  original.wallet.balanceAtomic = "900719925474099300001";
  const current = enter(original, newWorld());
  assert.equal(current.wallet.balanceAtomic, "1000000000000");
  assert.deepEqual(current.cartProductIds, []);
  const paid = orderService.settle(
    current,
    [item],
    "id",
    "2026-01-01",
    "a",
  ).state;
  const copy = enter(paid, {
    ...structuredClone(park(paid)),
    world: { ...paid.world, id: crypto.randomUUID() },
  });
  const changed = {
    ...copy,
    world: { ...copy.world, rule: { ...defaultRule, mode: "zero" } },
  };
  assert.equal(changed.orders[0].items[0].unitPriceAtomic, item.priceAtomic);
  assert.equal(changed.orders[0].items[0].snapshot.provider, item.provider);
  const recovered = restore(changed);
  assert.deepEqual(recovered.warnings, []);
  const back = enter(recovered.state, "default", true);
  assert.deepEqual(park(back), park(original));
  assert.equal(back.parked.length, 1);
  assert.deepEqual(
    park(enter(back, paid.world.id)),
    JSON.parse(JSON.stringify(park(paid))),
  );
  assert.throws(() => enter(back, paid.world.id, true));
});

test("A10 damaged parked balances, duplicate IDs and nested archives cannot replace data", () => {
  const s = enter(blank(), newWorld());
  for (const patch of [
    { world: s.world },
    { wallet: { balanceAtomic: "-1" } },
    { parked: [] },
    { world: null },
    { shelves: [{ name: "", ids: [] }] },
  ]) {
    assert.ok(
      restore({ ...s, parked: [{ ...s.parked[0], ...patch }] }).warnings
        .length > 0,
    );
  }
});
test("A04 neutral cold start, seeded exploration and interest ordering", () => {
  const rows = data.snapshot.map((p) => ({ ...p, tags: [p.type] }));
  assert.deepEqual(discover(rows, "relevance", ["b"], "a"), rows);
  assert.equal(discover(rows, "unexplored", ["a", "b"], "a")[0].id, "c");
  assert.equal(discover(rows, "relevance", ["b", "c"], "a")[0].id, "b");
  assert.deepEqual(
    discover(rows, "shuffle", [], "a"),
    discover(rows, "shuffle", [], "a"),
  );
});
test("A13/A14 replay selections, CSV and protocol limits", () => {
  const out = replay(data);
  assert.deepEqual(out.chosen, ["b"]);
  assert.equal(out.balanceAtomic, "375000");
  assert.deepEqual(replay(structuredClone(data)), out);
  assert.deepEqual(conditions(control), {});
  assert.equal(out.changes["rule.mode"], "uniform");
  assert.equal(csv(data).split("\r\n").length, 4);
  assert.ok(csv({ ...data, session: "=1+2" }).includes("'=1+2"));
  assert.throws(() => replay(data, [...data.events, data.events[2]]));
  assert.throws(() =>
    replay({ ...data, scenario: { ...data.scenario, wealthAtomic: "1" } }),
  );
  assert.throws(() =>
    replay({ ...data, scenario: { ...data.scenario, limit: 1 } }, [
      data.events[0],
      data.events[2],
    ]),
  );
  assert.throws(() => replay({ ...data, snapshot: [item, item] }));
  assert.throws(() =>
    replay({ ...data, scenario: { ...data.scenario, version: 2 } }),
  );
});
