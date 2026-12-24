import test from "node:test";
import assert from "node:assert/strict";
import { createInitialMarketplaceState, exportMarketplaceData, importMarketplaceData, normalizeMarketplaceState } from "../lib/storage.ts";
import { settleOrder } from "../lib/commerce.ts";
import { buildLibraryEntries } from "../lib/library/collection.ts";

const SIZES = [100, 1_000, 5_000, 10_000];
const SETTLE_ROUNDS = 100;

function catalog() {
  return Array.from({ length: 40 }, (_, index) => ({
    id: `perf-product-${index}`,
    name: `Perf Product ${index}`,
    status: "NOW",
    origin: { kind: "PROVIDER" },
    priceAtomic: "2500000000000",
  }));
}

function ledgerState(size, random = () => 0.5) {
  const state = createInitialMarketplaceState(random);
  state.wallet.balanceAtomic = "900000000000000000000000";
  const base = Date.parse("2026-01-01T00:00:00Z");
  state.transactions = Array.from({ length: size }, (_, index) => ({
    id: `tx-perf-${index}`,
    userId: "demo-user",
    productId: `perf-product-${index % 40}`,
    quantity: 1,
    amountAtomic: "2500000000000",
    createdAt: new Date(base + index * 1000).toISOString(),
    status: "COMPLETED",
    kind: index % 25 === 0 ? "ADJUSTMENT" : "PURCHASE",
  }));
  return state;
}

function timed(label, fn) {
  const started = performance.now();
  const value = fn();
  const ms = performance.now() - started;
  console.log(`[ledger-perf] ${label}: ${ms.toFixed(1)}ms`);
  return { ms, value };
}

test("ledger normalize scales linearly through 10k transactions and stays deterministic", () => {
  const perItem = [];
  let largest;
  for (const size of SIZES) {
    const raw = ledgerState(size);
    const { ms, value } = timed(`normalize(${size})`, () => normalizeMarketplaceState(raw));
    assert.deepEqual(value.warnings, []);
    assert.equal(value.state.transactions.length, size);
    perItem.push(ms / size);
    largest = value.state;
  }
  assert.ok(perItem[3] <= perItem[0] * 4, `10k per-transaction cost should stay within 4x of 100: ${perItem}`);
  assert.ok(perItem[3] < 0.05, `10k normalize per-transaction cost under 50ms/1000: ${perItem[3]}`);
  assert.ok(largest.transactions[0].id === "tx-perf-0");
});

test("export/import round trip survives a 10k ledger with exact amounts", () => {
  for (const size of SIZES) {
    const state = ledgerState(size);
    const { ms } = timed(`export+import(${size})`, () => {
      const round = importMarketplaceData(JSON.stringify(exportMarketplaceData(state)));
      assert.deepEqual(round.warnings, []);
      assert.equal(round.state.transactions.length, size);
      assert.equal(round.state.transactions[size - 1].amountAtomic, "2500000000000");
      assert.equal(round.state.wallet.balanceAtomic, state.wallet.balanceAtomic);
    });
    assert.ok(ms < (size >= 5_000 ? 3_000 : 1_000), `round trip at ${size} took ${ms}ms`);
  }
});

test("settlement stays bounded cost per order on a 10k ledger", () => {
  const products = catalog();
  for (const size of SIZES) {
    let state = ledgerState(size);
    const { ms } = timed(`settle x${SETTLE_ROUNDS}(${size})`, () => {
      for (let round = 0; round < SETTLE_ROUNDS; round += 1) {
        state = { ...state, cartProductIds: [products[round % 40].id], cartQuantities: {} };
        const result = settleOrder(state, products, `perf-order-${round}`, `2026-02-${String(round % 28 + 1).padStart(2, "0")}T00:00:00Z`);
        assert.equal(result.ok, true);
        state = result.state;
      }
    });
    assert.equal(state.transactions.length, size + SETTLE_ROUNDS);
    assert.ok(ms < (size >= 5_000 ? 4_000 : 1_000), `${SETTLE_ROUNDS} settlements at ${size} took ${ms}ms`);
    const perSettle = ms / SETTLE_ROUNDS;
    assert.ok(perSettle < 10, `per-settlement cost at ${size}: ${perSettle.toFixed(3)}ms`);
  }
});

test("library receipt scan over a 10k ledger stays within interaction budget", () => {
  const products = catalog();
  let slowest = 0;
  for (const size of SIZES) {
    const state = ledgerState(size);
    const { ms } = timed(`buildLibraryEntries(${size})`, () => {
      const entries = buildLibraryEntries({
        products,
        transactions: state.transactions,
        libraryProductIds: products.map((product) => product.id),
        favoriteProductIds: [],
        readStatus: {},
      });
      assert.equal(entries.length, products.length);
      assert.ok(entries[0].receipt, "each product should find a purchase receipt");
    });
    slowest = Math.max(slowest, ms);
    assert.ok(ms < 1_000, `buildLibraryEntries at ${size} took ${ms}ms`);
  }
  assert.ok(slowest < 500, `slowest receipt scan: ${slowest.toFixed(1)}ms`);
});
