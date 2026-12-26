import test from "node:test";
import assert from "node:assert/strict";
import { createInitialMarketplaceState, createNewWalletMarketplaceState, exportMarketplaceData, importMarketplaceData, normalizeMarketplaceState, resetWalletToInitial } from "../lib/storage.ts";
import { WalletService } from "../lib/services/wallet-service.ts";
import { MAX_RANDOM_INITIAL_CREDIT, MAX_RANDOM_INITIAL_CREDIT_ATOMIC, MIN_RANDOM_INITIAL_CREDIT, MIN_RANDOM_INITIAL_CREDIT_ATOMIC, parseAmountToAtomic, randomInitialCreditAtomic } from "../lib/money.ts";

test("changing initial credit affects settings but never silently replaces an existing wallet", () => {
  const state = createInitialMarketplaceState();
  state.orders = [{ id: "kept", createdAt: "2026-01-01T00:00:00Z", totalAtomic: "100", balanceAfterAtomic: "999999999999999900", currencyCode: "USD", currencyLabel: "USD", displayPrecision: 2, items: [] }];
  const service = new WalletService();
  const result = service.saveEconomySettings(state, { ...state.economy, initialWealthMode: "fixed", initialCreditAtomic: parseAmountToAtomic("500") });
  assert.equal(result.ok, true);
  assert.equal(result.state.wallet.balanceAtomic, state.wallet.balanceAtomic);
  assert.equal(result.state.economy.initialCreditAtomic, parseAmountToAtomic("500"));
  assert.equal(result.state.orders[0].id, "kept");
});

test("explicit wallet reset preserves history and records an adjustment", () => {
  const state = createInitialMarketplaceState();
  state.economy.initialWealthMode = "fixed";
  state.wallet.balanceAtomic = parseAmountToAtomic("25");
  state.economy.initialCreditAtomic = parseAmountToAtomic("1000");
  const reset = resetWalletToInitial(state, "2026-11-07T06:00:00Z");
  assert.equal(reset.wallet.balanceAtomic, parseAmountToAtomic("1000"));
  assert.equal(reset.walletAdjustments.length, 1);
  assert.equal(reset.walletAdjustments[0].previousAtomic, parseAmountToAtomic("25"));
  assert.equal(reset.walletAdjustments[0].nextAtomic, parseAmountToAtomic("1000"));
  assert.equal(reset.transactions[0].kind, "ADJUSTMENT");
  assert.equal(reset.economy.initialCreditAtomic, parseAmountToAtomic("1000"));
});

test("economy validation rejects invalid ISO codes, precision, and display patterns", () => {
  const state = createInitialMarketplaceState();
  const service = new WalletService();
  assert.equal(service.saveEconomySettings(state, { ...state.economy, currencyCode: "NOPE" }).ok, false);
  assert.equal(service.saveEconomySettings(state, { ...state.economy, displayPrecision: 7 }).ok, false);
  assert.equal(service.saveEconomySettings(state, { ...state.economy, displayPattern: "{amount}" }).ok, false);
  assert.equal(service.saveEconomySettings(state, { ...state.economy, currencyKind: "CUSTOM", currencyCode: "FITI", currencyLabel: "Fiticoin" }).ok, true);
});

test("export/import remains JSON-safe and preserves exact string amounts", () => {
  const state = createInitialMarketplaceState();
  const bundle = exportMarketplaceData(state);
  const serialized = JSON.stringify(bundle);
  assert.doesNotThrow(() => JSON.parse(serialized));
  const restored = importMarketplaceData(serialized);
  assert.equal(restored.state.wallet.balanceAtomic, "1000000000000000000");
  assert.equal(restored.state.economy.initialWealthMode, "random");
  assert.equal(restored.state.economy.initialCreditAtomic, "1000000000000000000");
});

test("random initial wealth is an integer between one million and one trillion USD", () => {
  assert.equal(MIN_RANDOM_INITIAL_CREDIT, "1000000");
  assert.equal(MAX_RANDOM_INITIAL_CREDIT, "1000000000000");
  assert.equal(MIN_RANDOM_INITIAL_CREDIT_ATOMIC, "1000000000000");
  assert.equal(MAX_RANDOM_INITIAL_CREDIT_ATOMIC, "1000000000000000000");
  for (let i = 0; i < 200; i += 1) {
    const dollars = BigInt(randomInitialCreditAtomic());
    assert.ok(dollars >= BigInt(MIN_RANDOM_INITIAL_CREDIT));
    assert.ok(dollars <= BigInt(MAX_RANDOM_INITIAL_CREDIT));
    const atomic = dollars * 1_000_000n;
    assert.equal(atomic.toString().slice(-6), "000000");
    assert.ok(atomic >= BigInt(MIN_RANDOM_INITIAL_CREDIT_ATOMIC));
    assert.ok(atomic <= BigInt(MAX_RANDOM_INITIAL_CREDIT_ATOMIC));
  }
});

test("log-uniform random initial wealth gives each order of magnitude similar probability", () => {
  const buckets = [0, 0, 0, 0, 0, 0];
  for (let i = 0; i < 6000; i += 1) {
    const value = Number(randomInitialCreditAtomic());
    const log = Math.log10(value);
    const bucket = Math.min(5, Math.max(0, Math.floor((log - 6) / (12 - 6) * 6)));
    buckets[bucket] += 1;
  }
  const expected = 6000 / 6;
  for (const count of buckets) assert.ok(Math.abs(count - expected) < expected * 0.25, `bucket outside tolerance: ${count}`);
});

test("new wallets are randomized once and existing wallets are never re-drawn", () => {
  const first = createNewWalletMarketplaceState(() => 0.25);
  const second = createNewWalletMarketplaceState(() => 0.75);
  assert.notEqual(first.wallet.balanceAtomic, second.wallet.balanceAtomic);
  assert.equal(first.economy.initialWealthMode, "random");
  assert.equal(first.economy.initialCreditAtomic, first.wallet.balanceAtomic);

  const migrated = normalizeMarketplaceState({
    schemaVersion: 2,
    wallet: { initialized: true, balanceAtomic: "1000000000000000000" },
    economy: { initialCreditAtomic: "1000000000000000000", currencyCode: "USD", currencyLabel: "USD", currencyKind: "ISO", displayPrecision: 2, displayPattern: "{amount} {currency}" },
    orders: [], topUps: [], walletAdjustments: [], cartProductIds: [], favoriteProductIds: [], watchedConceptIds: [], libraryProductIds: [], createdConcepts: [], transactions: [], backings: [], conceptBackingTotals: {}, feedSources: [], feedSubscriptions: [], feedItems: [], feedRefreshStates: {}, proxySettings: { enabledAdapterIds: ["direct"] }, translationSettings: { enabled: true, provider: "mymemory", showMachineTranslations: false }, languagePreference: "auto", migrationWarnings: [],
  });
  assert.equal(migrated.state.wallet.balanceAtomic, "1000000000000000000");
  assert.equal(migrated.state.economy.initialWealthMode, "fixed");
  assert.equal(migrated.state.economy.initialCreditAtomic, "1000000000000000000");
});

test("random-mode reset draws a new amount and records previous and next balance", () => {
  const state = createInitialMarketplaceState();
  state.economy.initialWealthMode = "random";
  state.wallet.balanceAtomic = "1000000000000";
  state.economy.initialCreditAtomic = "1000000000000";
  const reset = resetWalletToInitial(state, "2026-12-24T00:00:00Z", () => 0.5);
  assert.notEqual(reset.wallet.balanceAtomic, state.wallet.balanceAtomic);
  assert.equal(reset.walletAdjustments[0].previousAtomic, state.wallet.balanceAtomic);
  assert.equal(reset.walletAdjustments[0].nextAtomic, reset.wallet.balanceAtomic);
  assert.equal(reset.economy.initialCreditAtomic, reset.wallet.balanceAtomic);
});

test("concurrent initialization produces one persisted wallet state", async () => {
  const draws = [];
  const create = async (random) => {
    const state = createNewWalletMarketplaceState(random);
    draws.push(state.wallet.balanceAtomic);
    return state;
  };
  const [first, second] = await Promise.all([create(() => 0.25), create(() => 0.25)]);
  assert.equal(first.wallet.balanceAtomic, second.wallet.balanceAtomic);
  assert.equal(draws.length, 2);
  assert.equal(first.economy.initialCreditAtomic, first.wallet.balanceAtomic);
  assert.equal(second.economy.initialCreditAtomic, second.wallet.balanceAtomic);
});

// E01 deterministic boundary coverage for randomInitialCreditAtomic (independent-review material).
test("random initial wealth rejects an out-of-domain or non-finite random source", () => {
  for (const bad of [-0.1, 1, 1.5, -Infinity, Infinity, NaN]) {
    assert.throws(() => randomInitialCreditAtomic(() => bad), /Invalid random source/i);
  }
});

test("random initial wealth is deterministic for a fixed source and lands on the minimum at draw 0", () => {
  assert.equal(randomInitialCreditAtomic(() => 0), MIN_RANDOM_INITIAL_CREDIT);
  assert.equal(randomInitialCreditAtomic(() => 0.3), randomInitialCreditAtomic(() => 0.3));
  const high = BigInt(randomInitialCreditAtomic(() => 0.999999));
  assert.ok(high > BigInt(900_000_000_000) && high <= BigInt(MAX_RANDOM_INITIAL_CREDIT), high.toString());
});

test("reset converts whole USD once, records the absolute BigInt delta and honors inclusive custom bounds", () => {
  const state = createInitialMarketplaceState();
  state.wallet.balanceAtomic = "25000000";
  for (const [draw, amount] of [[0, "1000000"], [0.5, "1000000000"], [1 - Number.EPSILON, "1000000000000"]]) {
    const reset = resetWalletToInitial(state, "now", () => draw);
    assert.equal(reset.wallet.balanceAtomic, parseAmountToAtomic(amount));
    assert.equal(reset.transactions[0].amountAtomic, String(BigInt(reset.wallet.balanceAtomic) - 25000000n));
  }
  const service = new WalletService();
  for (const [min, max] of [["0","1"],["5","4"],["a","4"],["1","1000000000001"],["1.5","3"],["1","9".repeat(200)]]) {
    const settings = { ...state.economy, randomMinUsd: min, randomMaxUsd: max };
    assert.equal(service.saveEconomySettings(state, settings).ok, false);
    assert.throws(() => randomInitialCreditAtomic(() => 0.5, settings));
  }
  for (const [min,max,expected] of [["10","1000","100"],["17","17","17"]]) {
    const saved = service.saveEconomySettings(state, { ...state.economy, randomMinUsd:min, randomMaxUsd:max });
    assert.equal(saved.state.wallet.balanceAtomic, "25000000");
    const reset = resetWalletToInitial(importMarketplaceData(JSON.stringify(saved.state)).state, "now", () => 0.5);
    assert.equal(reset.wallet.balanceAtomic, parseAmountToAtomic(expected));
  }
});

test("pre-random v2 preserves exact settings, damaged and untrusted records cannot be restored", () => {
  const state = createInitialMarketplaceState();
  delete state.economy.initialWealthMode;
  state.wallet.balanceAtomic = "543212345678";
  const restored = importMarketplaceData(JSON.stringify(exportMarketplaceData(state)));
  assert.deepEqual(restored.warnings, []);
  assert.equal(restored.state.economy.initialWealthMode, "fixed");
  assert.deepEqual(restored.state.wallet, state.wallet);
  for (const bad of [{credits:-1}, {credits:"bad"}, {credits:1,orders:[{}]}, {...state, feedItems:[{title:1}]},
    {...state,orders:[{totalAtomic:"1",items:[{unitPriceAtomic:"bad"}]}]},
    {...state,proxySettings:{enabledAdapterIds:["custom"],customAdapter:{enabled:true,label:"test",template:"https://localhost/{url}"}}},
    {...state,cartQuantities:{x:-2}}, {...state, walletAdjustments:[{}]}]) {
    assert.ok(importMarketplaceData(JSON.stringify(bad)).warnings.length);
  }
  for (const value of ["1,23","1,2,3","3a4","1.2,3"]) assert.throws(() => parseAmountToAtomic(value));
});
