// Run in a full checkout with Node 24 and historical release tags available.
// Set PLAYWRIGHT_CORE to the directory for Playwright's driver package.
// FITIMART_BROWSER selects chromium, firefox or webkit.
// node scripts/check_storage.cjs [source SHA] prints a JSON report. The default uses working files.
// Reports hash module source after LF normalization and removal of trailing whitespace.
// All routes are intercepted inside a temporary isolated browser context.
const { execFileSync } = process.getBuiltinModule('node:child_process');
const { stripTypeScriptTypes } = process.getBuiltinModule('node:module');
const fs = process.getBuiltinModule('node:fs');
const path = process.getBuiltinModule('node:path');
const { createHash } = process.getBuiltinModule('node:crypto');
const assert = process.getBuiltinModule('node:assert/strict');
const engine = process.env.FITIMART_BROWSER || 'chromium';
if (!['chromium', 'firefox', 'webkit'].includes(engine))
  throw Error('Unknown browser engine');
if (!process.env.PLAYWRIGHT_CORE)
  throw Error('Set PLAYWRIGHT_CORE to the installed Playwright driver package directory');
const { pathToFileURL } = process.getBuiltinModule('node:url');
const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).trimEnd();
const target = process.argv[2] || 'work';
if (!/^(work|[a-f0-9]{7,40})$/.test(target))
  throw Error('expected work or source SHA');
const tags = ['v0.2.0-alpha.1', 'v0.2.0-alpha.3', 'v0.2.0-alpha.4', 'v0.2.0-beta.1', 'v0.2.0-beta.2', 'v0.2.0'];
const sources = {}, report = { target, head: git('rev-parse', target === 'work' ? 'HEAD' : target), tags: {}, sha256: {}, engine, node: process.version, tests: [] };
for (const tag of [target, ...tags]) {
  if (tag !== target)
    report.tags[tag] = git('rev-parse', tag + '^{commit}');
  const files = ['money', 'storage', 'commerce'];
  if (tag === 'v0.2.0') files.push('services/wallet-service','feed/url');
  if (tag === target)
    files.push('services/wallet-service', 'worlds', 'value', 'feed/url', 'tab-sync', 'catalog-service', 'format');
  for (const name of files) {
    const file = 'lib/' + name + '.ts';
    const raw = tag === 'work' ? fs.readFileSync(file, 'utf8') : git('show', tag + ':' + file);
    if (tag === target)
      report.sha256[file] = createHash('sha256').update(raw.replaceAll('\r\n', '\n').trimEnd()).digest('hex');
    sources['/' + tag + '/' + name + '.ts'] = stripTypeScriptTypes(raw, { mode: 'transform' });
  }
}
const check = async (name, fn) => {
  const row = { name };
  report.tests.push(row);
  try {
    const data = await fn();
    row.data = data;
    row.pass = true;
  }
  catch (e) {
    row.pass = false;
    row.error = e.message.slice(0, 800);
    process.exitCode = 1;
  }
};
(async () => {
  const playwright = await import(pathToFileURL(path.resolve(process.env.PLAYWRIGHT_CORE, 'index.mjs')).href);
  const browser = await playwright[engine].launch({ headless: true });
  report.version = browser.version();
  const makePage = async (c) => {
    const p = await c.newPage();
    await p.goto('https://review.invalid/');
    await p.evaluate(async (t) => {
      const lib = name => import('/' + t + '/' + name + '.ts');
      window.fmt = await lib('format');
      window.s = await lib('storage');
      window.m = await lib('money');
      window.com = await lib('commerce');
      window.wallet = (await lib('services/wallet-service')).walletService;
      window.TabSync = (await lib('tab-sync')).TabSync;
      window.catalog = (await lib('catalog-service')).catalogService;
      window.opened = async () => { const x = await s.readMarketplaceState(); x.db.close(); return { state: x.state, revision: x.revision }; };
      window.draws = 0;
      Math.random = () => { window.draws++; return .5; };
      window.when = '2026-12-23T12:00:00Z';
      window.item = { id: 'A', name: 'Item A', priceAtomic: '100001', origin: { kind: 'CURATED' }, status: 'NOW' };
      window.dataset = d => {
        const url = 'https://example.org/feed';
        const source = { id: 'source', feedUrl: url, title: 'Demo', format: 'RSS' };
        const subscription = { id: 'sub', sourceId: 'source', feedUrl: url, title: 'Demo', priceAtomic: '333', enabled: true, category: 'ARTICLE', refreshIntervalMinutes: 60, createdAt: when, updatedAt: when };
        const entry = { id: 'item', stableKey: 'key', sourceId: 'source', subscriptionId: 'sub', itemIdentifier: 'identity', title: 'Demo', description: 'sample', contentType: 'ARTICLE', fetchedAt: when, importStatus: 'IMPORTED', productId: 'rss-demo' };
        return { ...d, wallet: { initialized: true, balanceAtomic: '9'.repeat(33) }, economy: { ...d.economy, displayPattern: '{currency} {amount}', displayPrecision: 6, initialCreditAtomic: '793245' }, cartProductIds: ['A'], favoriteProductIds: ['rss-demo'], watchedConceptIds: ['idea'], languagePreference: 'zh', feedSources: [source], feedSubscriptions: [subscription], feedItems: [entry] };
      };
    }, target);
    return p;
  };
  const makeContext = async () => {
    const c = await browser.newContext({ serviceWorkers: 'block' });
    await c.route('**/*', r => {
      const u = new URL(r.request().url());
      if (u.hostname !== 'review.invalid')
        return r.abort();
      return u.pathname === '/' ? r.fulfill({ contentType: 'text/html', body: '<!DOCTYPE html>' }) : sources[u.pathname] ? r.fulfill({ contentType: 'text/javascript', body: sources[u.pathname] }) : r.abort();
    });
    return c;
  };
  const test = (name, fn) => check(name, async () => {
    const c = await makeContext();
    try {
      return await fn(await makePage(c), c);
    }
    finally {
      await c.close();
    }
  });
  try {
    await test('Complete order and receipt histories at 100 through 10000 entries', async p => {
      const results = await p.evaluate(async () => {
        const rows = [];
        let session = await s.readMarketplaceState();
        const initial = session.state;
        const sample = com.settleOrder({ ...initial, cartProductIds: ['A'] }, [item], 'first', when);
        for (const count of [100, 1000, 5000, 10000]) {
          const balance = i => String(BigInt(initial.wallet.balanceAtomic) - BigInt(i) * BigInt(item.priceAtomic));
          const state = {
            ...sample.state,
            wallet: { initialized: true, balanceAtomic: balance(count) },
            orders: Array.from({ length: count }, (_, i) => ({
              ...sample.order, id: String(count - i), balanceAfterAtomic: balance(count - i),
            })),
            transactions: Array.from({ length: count }, (_, i) => ({
              ...sample.state.transactions[0], id: String(count - i) + '-0',
            })),
          };
          const row = { count };
          let start = performance.now();
          await s.writeMarketplaceState(session.db, session.revision, session.state, state, crypto.randomUUID());
          session.db.close();
          row.writeMs = performance.now() - start;
          start = performance.now();
          session = await s.readMarketplaceState();
          row.openMs = performance.now() - start;
          start = performance.now();
          const raw = JSON.stringify(s.exportMarketplaceData(session.state));
          row.exportMs = performance.now() - start;
          start = performance.now();
          const restored = s.importMarketplaceData(raw);
          row.importMs = performance.now() - start;
          if (restored.warnings.length || JSON.stringify(restored.state) !== JSON.stringify(state)) throw Error('Incomplete history');
          start = performance.now();
          const next = com.settleOrder({ ...state, cartProductIds: ['A'] }, [item], 'next', when);
          await s.writeMarketplaceState(session.db, session.revision, session.state, next.state, crypto.randomUUID());
          session.db.close();
          row.settleMs = performance.now() - start;
          session = await s.readMarketplaceState();
          if (session.state.orders.length !== count + 1 || session.state.wallet.balanceAtomic !== balance(count + 1)) throw Error('Settlement mismatch');
          row.backupBytes = new TextEncoder().encode(raw).length;
          row.storageBytes = (await navigator.storage.estimate()).usage;
          rows.push(row);
        }
        session.db.close();
        return rows;
      });
      assert.equal(results.length, 4);
      return results;
    });
    await test('C05 deterministic reset, inclusive bounds, fixed delta and custom ranges', async (p) => {
      const got = await p.evaluate(() => {
        const state = s.createInitialMarketplaceState();
        state.wallet.balanceAtomic = '25000000';
        const points = Array.from({ length: 7 }, (_, i) => s.resetWalletToInitial(state, when, () => i === 6 ? 1 - Number.EPSILON : i / 6).wallet.balanceAtomic);
        const fixed = s.resetWalletToInitial({ ...state, economy: { ...state.economy, initialWealthMode: 'fixed', initialCreditAtomic: '1000000000' } }, when, () => { throw Error('fixed draw'); });
        const bounds = [['1', '10000'], ['17', '17'], ['0', '1'], ['9', '1'], ['1', '9'.repeat(500)], ['1.5', '9'], ['1', '1000000000001']].map(([randomMinUsd, randomMaxUsd]) => {
          const saved = wallet.saveEconomySettings(state, { ...state.economy, randomMinUsd, randomMaxUsd });
          if (!saved.ok)
            return false;
          const restored = s.importMarketplaceData(JSON.stringify(s.exportMarketplaceData(saved.state)));
          return s.resetWalletToInitial(restored.state, when, () => .5).wallet.balanceAtomic;
        });
        return { points, fixedDelta: fixed.transactions[0].amountAtomic, bounds };
      });
      assert.deepEqual(got, { points: Array.from({ length: 7 }, (_, i) => String(10n ** BigInt(i + 12))), fixedDelta: '975000000', bounds: ['100000000', '17000000', false, false, false, false, false] });
      return got;
    });
    await test('Grouped input validation', async (p) => {
      const got = await p.evaluate(() => ['1,23', '1,2,3', '3a4', '1.2,3', '1,234.123456', '1 234.123456'].map(x => { try {
        return m.parseAmountToAtomic(x);
      }
      catch {
        return null;
      } }));
      assert.deepEqual(got, [null, null, null, null, '1234123456', '1234123456']);
      return got;
    });
    for (const tag of tags) {
      await test('Local storage and file import ' + tag, async (p) => {
        const got = await p.evaluate(async (tag) => {
          const old = await import('/' + tag + '/storage.ts'), commerce = await import('/' + tag + '/commerce.ts');
          const data = commerce.settleOrder(dataset(old.createInitialMarketplaceState()), [item], 'old', when).state;
          const raw = JSON.stringify(data);
          localStorage.setItem(s.MARKETPLACE_STORAGE_KEY, raw);
          const expected = JSON.parse(raw);
          expected.economy.initialWealthMode ??= 'fixed';
          const fromFile = s.importMarketplaceData(JSON.stringify(old.exportMarketplaceData(data)));
          const a = await opened(), b = await opened();
          return { expected, file: fromFile.state, stored: a.state, untouched: localStorage.getItem(s.MARKETPLACE_STORAGE_KEY) === raw, sameRevision: a.revision === b.revision, draws };
        }, tag);
        assert.deepEqual(got.file, got.expected);
        assert.deepEqual(got.stored, got.expected);
        assert.ok(got.untouched && got.sameRevision);
        assert.equal(got.draws, 0);
        return { balance: got.stored.wallet.balanceAtomic, mode: got.stored.economy.initialWealthMode, draws: got.draws };
      });
      if (tag.endsWith('alpha.1'))
        continue;
      await test('IndexedDB, receipt, export to fresh profile ' + tag, async (p) => {
        const got = await p.evaluate(async (tag) => {
          const old = await import('/' + tag + '/storage.ts'), commerce = await import('/' + tag + '/commerce.ts');
          const x = await old.readMarketplaceState(), before = draws;
          const data = commerce.settleOrder(dataset(x.state), [item], 'old', when).state;
          await old.writeMarketplaceState(x.db, x.revision, x.state, data, crypto.randomUUID());
          x.db.close();
          const a = await opened(), b = await opened();
          data.economy.initialWealthMode ??= 'fixed';
          return { expected: data, stored: b.state, sameRevision: a.revision === b.revision, draws: draws - before, backup: JSON.stringify(s.exportMarketplaceData(b.state)) };
        }, tag);
        assert.deepEqual(got.stored, got.expected);
        assert.ok(got.sameRevision);
        assert.equal(got.draws, 0);
        const fresh = await makeContext();
        try {
          const tab = await makePage(fresh);
          const restored = await tab.evaluate(async (raw) => {
            const data = s.importMarketplaceData(raw);
            if (data.warnings.length)
              throw Error(data.warnings.join(','));
            const x = await s.readMarketplaceState();
            await s.writeMarketplaceState(x.db, x.revision, x.state, data.state, crypto.randomUUID());
            x.db.close();
            return (await opened()).state;
          }, got.backup);
          assert.deepEqual(restored, got.expected);
        }
        finally {
          await fresh.close();
        }
        return { balance: got.stored.wallet.balanceAtomic, orderCount: got.stored.orders.length, draws: got.draws };
      });
    }
    for (const locks of [true, false]) {
      await test('Two tabs initialize and reopen, locks ' + locks, async (p, c) => {
        const q = await makePage(c);
        const got = await Promise.all([p, q].map(tab => tab.evaluate(async (locks) => {
          if (!locks)
            Object.defineProperty(navigator, 'locks', { value: undefined });
          const a = await opened(), b = await opened();
          return { a: a.revision, b: b.revision, draws, balance: b.state.wallet.balanceAtomic };
        }, locks)));
        assert.equal(got[0].draws + got[1].draws, 1);
        assert.equal(new Set(got.flatMap(x => [x.a, x.b])).size, 1);
        assert.equal(got[0].balance, got[1].balance);
        return { draws: got.map(x => x.draws), balance: got[0].balance };
      });
    }
    for (const legacy of [false, true]) {
      await test('Interrupted activation, legacy ' + legacy, async (p) => {
        const got = await p.evaluate(async (legacy) => {
          const source = { credits: 12345, orders: [{ id: 'first', createdAt: when, total: 480, balanceAfter: 11865, items: [{ productId: 'A', name: 'A', quantity: 1, unitPrice: 480 }] }], transactions: [{ id: 'old', productId: 'A', quantity: 1, createdAt: when, creditsSpent: 480 }], libraryProductIds: ['A'], favoriteProductIds: ['A'], topUps: [{ id: 'one', amount: 1000, createdAt: when }] };
          if (legacy)
            localStorage.setItem(s.LEGACY_MARKETPLACE_STORAGE_KEY, JSON.stringify(source));
          const orig = IDBObjectStore.prototype.put;
          IDBObjectStore.prototype.put = function (v, k) { if (k === 'revision' && typeof v === 'string')
            throw new DOMException('Injected interruption', 'AbortError'); return orig.call(this, v, k); };
          let error;
          try {
            await opened();
          }
          catch (e) {
            error = e.message;
          }
          finally {
            IDBObjectStore.prototype.put = orig;
          }
          const a = await opened(), b = await opened();
          return { error, draws, same: a.revision === b.revision, balance: b.state.wallet.balanceAtomic, orders: b.state.orders.length, untouched: !legacy || localStorage.getItem(s.LEGACY_MARKETPLACE_STORAGE_KEY) === JSON.stringify(source) };
        }, legacy);
        assert.deepEqual(got, { error: 'Injected interruption', draws: legacy ? 0 : 1, same: true, balance: legacy ? '12345000000' : '1000000000000000', orders: legacy ? 1 : 0, untouched: true });
        return got;
      });
    }
    await test('TabSync construction and notification failures', async (p) => {
      const result = await p.evaluate(() => {
        const prev = window.BroadcastChannel;
        window.BroadcastChannel = class {
          constructor() { throw Error('Disabled'); }
        };
        const a = new TabSync();
        a.broadcast('1');
        a.close();
        window.BroadcastChannel = prev;
        prev.prototype.postMessage = () => { throw Error('Disabled'); };
        const b = new TabSync();
        b.broadcast('2');
        b.close();
        return [a.supported, b.supported];
      });
      assert.deepEqual(result, [false, false]);
      return result;
    });
    await test('Order write quota failure after wallet, retry and stale purchase without BroadcastChannel', async (p, c) => {
      const q = await makePage(c);
      await p.evaluate(async () => {
        const x = await s.readMarketplaceState();
        await s.writeMarketplaceState(x.db, x.revision, x.state, { ...x.state, cartProductIds: ['A'] }, crypto.randomUUID());
        x.db.close();
      });
      await Promise.all([p, q].map(tab => tab.evaluate(async () => {
        Object.defineProperty(window, 'BroadcastChannel', { value: undefined });
        window.x = await s.readMarketplaceState();
        window.settle = async (id) => {
          const { db, revision, state } = x;
          const order = com.settleOrder(state, [item], id, when);
          if (!order.ok)
            return order.reason;
          try {
            await s.writeMarketplaceState(db, revision, state, order.state, crypto.randomUUID());
            return 'success';
          }
          catch (e) {
            return e.message;
          }
        };
      })));
      const rollback = await p.evaluate(async () => {
        const orig = IDBObjectStore.prototype.put;
        const writes = [];
        IDBObjectStore.prototype.put = function (v, k) { writes.push(k); if (k === 'orders')
          throw new DOMException('Injected quota', 'QuotaExceededError'); return orig.call(this, v, k); };
        const result = await settle('rollback');
        IDBObjectStore.prototype.put = orig;
        const after = await opened();
        return { result, writes, unchanged: JSON.stringify(after.state) === JSON.stringify(x.state) && after.revision === x.revision };
      });
      assert.ok(rollback.unchanged && rollback.result === 'Injected quota' && rollback.writes.indexOf('wallet') === 0);
      const contention = await Promise.all([p, q].map((tab, i) => tab.evaluate(async (i) => settle('test' + i), i)));
      assert.equal(contention.filter(x => x === 'success').length, 1);
      const after = await p.evaluate(async () => {
        const { state } = await opened();
        const { wallet, orders, transactions, cartProductIds } = state;
        const duplicate = com.settleOrder({ ...state, cartProductIds: ['A'] }, [item], orders[0].id, when);
        return { balance: wallet.balanceAtomic, orders: orders.length, tx: transactions.length, cart: cartProductIds.length, replay: duplicate.reason };
      });
      assert.deepEqual(after, { balance: '999999999899999', orders: 1, tx: 1, cart: 0, replay: 'duplicate' });
      return { rollback, contention, after };
    });
    await test('Reject damaged v1, damaged receipt and broken feed item before commit', async (p) => {
      const result = await p.evaluate(() => {
        const d = dataset(s.createInitialMarketplaceState());
        delete d.feedItems[0].contentType;
        const order = com.settleOrder(dataset(s.createInitialMarketplaceState()), [item], 'bad', when).state;
        order.orders[0].items[0].unitPriceAtomic = 'bad';
        return [{ credits: -1 }, order, d].map(candidate => s.importMarketplaceData(JSON.stringify(candidate)).warnings.length > 0);
      });
      assert.deepEqual(result, [true, true, true]);
      return result;
    });
    await test('Archived item retained in the library has a usable monetary representation', async (p) => {
      const result = await p.evaluate(() => {
        const d = dataset(s.createInitialMarketplaceState());
        const [archive] = catalog.list([], [], d.feedItems, ['rss-demo']);
        return archive?.priceAtomic;
      });
      assert.match(result, /^\d+$/);
      return result;
    });
    for (const kind of ['reset', 'feed', 'restore']) {
      await test('Order vs ' + kind + ' on same revision; both serializations', async (p, c) => {
        const q = await makePage(c);
        const runs = [];
        for (const first of ['order', kind]) {
          await p.evaluate(async () => {
            const x = await s.readMarketplaceState();
            const d = s.createInitialMarketplaceState();
            d.wallet.balanceAtomic = '800000';
            d.cartProductIds = ['A'];
            await s.writeMarketplaceState(x.db, x.revision, x.state, d, crypto.randomUUID());
            x.db.close();
          });
          await Promise.all([p, q].map(tab => tab.evaluate(async () => { window.base = await s.readMarketplaceState(); })));
          const commit = async (tab, task) => tab.evaluate(async (task) => {
            const x = window.base;
            let candidate;
            if (task === 'order')
              candidate = com.settleOrder(x.state, [item], 'A-ordered', when).state;
            if (task === 'reset')
              candidate = s.resetWalletToInitial(x.state, when, () => .25);
            if (task === 'feed') {
              const { feedItems, feedSources, feedSubscriptions } = dataset(x.state);
              candidate = { ...x.state, feedItems, feedSources, feedSubscriptions };
            }
            if (task === 'restore') {
              const backup = s.createInitialMarketplaceState();
              backup.wallet.balanceAtomic = '777777';
              const restored = s.importMarketplaceData(JSON.stringify(s.exportMarketplaceData(backup)));
              if (restored.warnings.length)
                throw Error('Unexpected backup rejection');
              candidate = restored.state;
            }
            try {
              await s.writeMarketplaceState(x.db, x.revision, x.state, candidate, crypto.randomUUID());
              return { saved: true, state: candidate };
            }
            catch (e) {
              return { saved: false, message: e.message };
            }
            finally {
              x.db.close();
            }
          }, task);
          const winner = await commit(p, first), loser = await commit(q, first === 'order' ? kind : 'order');
          assert.ok(winner.saved);
          assert.ok(!loser.saved);
          assert.match(loser.message, /another tab/);
          const persisted = await p.evaluate(async () => (await opened()).state);
          assert.deepEqual(persisted, winner.state);
          runs.push({ first, conflict: loser.message, orders: persisted.orders.length, balance: persisted.wallet.balanceAtomic });
        }
        return runs;
      });
    }
    await test('Explicit transaction abort after wallet write preserves entire revision', async (p) => {
      const data = await p.evaluate(async () => {
        const x = await s.readMarketplaceState();
        const next = com.settleOrder({ ...x.state, cartProductIds: ['A'] }, [item], 'aborted', when).state;
        const put = IDBObjectStore.prototype.put;
        let result;
        IDBObjectStore.prototype.put = function (v, k) {
          const request = put.call(this, v, k);
          if (k === 'wallet')
            request.onsuccess = () => this.transaction.abort();
          return request;
        };
        try {
          await s.writeMarketplaceState(x.db, x.revision, x.state, next, crypto.randomUUID());
          result = 'unexpected success';
        }
        catch (e) {
          result = e.message;
        }
        finally {
          IDBObjectStore.prototype.put = put;
          x.db.close();
        }
        const y = await opened();
        return { result, untouched: y.revision === x.revision && JSON.stringify(y.state) === JSON.stringify(x.state) };
      });
      assert.ok(data.untouched && data.result !== 'unexpected success');
      return data;
    });
    await test('Reject damaged v1 ledger and non-string monetary display fields', async (p) => {
      const result = await p.evaluate(() => {
        const d = s.createInitialMarketplaceState();
        d.economy.displayPattern = ['{amount}', '{currency}'];
        const cases = [d, { credits: 50, topUps: [{ id: 'a', amount: '50' }] }, { credits: 3, conceptBackingTotals: { thing: -2 } }];
        return cases.map(candidate => s.importMarketplaceData(JSON.stringify(candidate)).warnings.length > 0);
      });
      assert.deepEqual(result, [true, true, true]);
      return result;
    });
    await test('Six-decimal deterministic initial wallet and log-uniform quantiles', async (p) => {
      const got = await p.evaluate(() => {
        const buckets = [0, 0, 0, 0, 0, 0];
        let totalDraws = 0;
        for (let i = 0; i < 600; i++) {
          const u = (i + .5) / 600;
          const value = s.createNewWalletMarketplaceState(() => { totalDraws++; return u; }).wallet.balanceAtomic;
          const usd = BigInt(value) / 1000000n;
          if (BigInt(value) % 1000000n !== 0n || usd !== BigInt(Math.round(10 ** (6 + 6 * u))))
            throw Error('wrong sample ' + i);
          buckets[usd.toString().length - 7]++;
        }
        return { buckets, totalDraws };
      });
      assert.deepEqual(got, { buckets: [100, 100, 100, 100, 100, 100], totalDraws: 600 });
      return got;
    });
    await test('Refresh while checkout writes to IDB leaves either full ledger or original state', async (p, c) => {
      const q = await makePage(c);
      const prior = await p.evaluate(async () => {
        const x = await s.readMarketplaceState();
        await s.writeMarketplaceState(x.db, x.revision, x.state, { ...x.state, cartProductIds: ['A'] }, crypto.randomUUID());
        x.db.close();
        return await opened();
      });
      const navigated = p.waitForEvent('load', { timeout: 6000 });
      await p.evaluate(async () => {
        const x = await s.readMarketplaceState();
        const next = com.settleOrder(x.state, [item], 'interrupt', when).state;
        const put = IDBObjectStore.prototype.put;
        IDBObjectStore.prototype.put = function (v, k) {
          const request = put.call(this, v, k);
          if (k === 'wallet') {
            sessionStorage.setItem('interrupted', 'yes');
            location.reload();
          }
          return request;
        };
        void s.writeMarketplaceState(x.db, x.revision, x.state, next, crypto.randomUUID()).catch(() => { });
      });
      await navigated;
      assert.equal(await p.evaluate(() => sessionStorage.getItem('interrupted')), 'yes');
      const outcome = await q.evaluate(async (state) => {
        const x = await opened(), next = com.settleOrder(state, [item], 'interrupt', when).state;
        return { x, next };
      }, prior.state);
      const committed = prior.revision !== outcome.x.revision;
      assert.deepEqual(outcome.x.state, committed ? outcome.next : prior.state);
      return { committed, orders: outcome.x.state.orders.length, balance: outcome.x.state.wallet.balanceAtomic };
    });
    await test('Interrupted legacy migration refuses mismatching source and recovers with original', async (p) => {
      const result = await p.evaluate(async () => {
        const key = s.LEGACY_MARKETPLACE_STORAGE_KEY;
        const original = JSON.stringify({ credits: 71 });
        localStorage.setItem(key, original);
        const orig = IDBObjectStore.prototype.put;
        IDBObjectStore.prototype.put = function (v, k) { if (k === 'revision' && typeof v === 'string')
          throw Error('stop before activation'); return orig.call(this, v, k); };
        let stopped = false, blocked = false;
        try {
          await opened();
        }
        catch {
          stopped = true;
        }
        finally {
          IDBObjectStore.prototype.put = orig;
        }
        localStorage.setItem(key, JSON.stringify({ credits: 13 }));
        try {
          await opened();
        }
        catch {
          blocked = true;
        }
        localStorage.setItem(key, original);
        return { stopped, blocked, balance: (await opened()).state.wallet.balanceAtomic, draws };
      });
      assert.deepEqual(result, { stopped: true, blocked: true, balance: '71000000', draws: 0 });
      return result;
    });
    await test('Mini Market ledger and collection survive repeat opening, no draw', async (p) => {
      const result = await p.evaluate(async () => {
        const data = { credits: 12345.123456, cartProductIds: ['A'], cartQuantities: { A: 2 }, favoriteProductIds: ['B'], libraryProductIds: ['C'], watchedConceptIds: ['D'],
          orders: [{ id: 'ord', createdAt: when, total: 480, balanceAfter: 11865, items: [{ productId: 'A', name: 'A', quantity: 2, unitPrice: 240 }] }],
          transactions: [{ id: 'tx', productId: 'A', quantity: 2, creditsSpent: 480, createdAt: when, status: 'COMPLETED' }],
          topUps: [{ id: 'up', amount: 5, createdAt: when }], backings: [{ id: 'support', conceptId: 'D', credits: 100, createdAt: when }], conceptBackingTotals: { D: 100 } };
        localStorage.setItem(s.LEGACY_MARKETPLACE_STORAGE_KEY, JSON.stringify(data));
        const a = await opened(), b = await opened();
        const d = b.state;
        return { same: JSON.stringify(a) === JSON.stringify(b), draws, balance: d.wallet.balanceAtomic, quantity: d.cartQuantities.A, favorite: d.favoriteProductIds[0], library: d.libraryProductIds[0], watched: d.watchedConceptIds[0], mode: d.economy.initialWealthMode, order: d.orders[0].totalAtomic, line: d.orders[0].items[0].unitPriceAtomic, tx: d.transactions[0].amountAtomic, topup: d.topUps[0].amountAtomic, backing: d.backings[0].amountAtomic, total: d.conceptBackingTotals.D };
      });
      assert.deepEqual(result, { same: true, draws: 0, balance: '12345123456', quantity: 2, favorite: 'B', library: 'C', watched: 'D', mode: 'fixed', order: '480000000', line: '240000000', tx: '480000000', topup: '5000000', backing: '100000000', total: '100000000' });
      return result;
    });
    await test('Display-only edits keep initial credit, exact monetary values and order currency templates', async (p) => {
      const result = await p.evaluate(() => {
        const d = s.createNewWalletMarketplaceState(() => .5);
        const edited = wallet.saveEconomySettings({ ...d, wallet: { initialized: true, balanceAtomic: '1234567' } }, { ...d.economy, displayPattern: '{currency} {amount}' });
        const settings = edited.state.economy;
        const order = com.settleOrder({ ...edited.state, cartProductIds: ['A'] }, [item], 'test', when).order;
        return { initial: settings.initialCreditAtomic, balance: edited.state.wallet.balanceAtomic, display: fmt.formatExactMoney('1234567', settings, 'en'), receipt: fmt.formatExactMoney(order.totalAtomic, order, 'en'), whole: fmt.formatExactMoney('480000000', d.economy, 'en'), large: fmt.formatExactMoney('9'.repeat(33), settings, 'zh') };
      });
      assert.deepEqual(result, { initial: '1000000000000000', balance: '1234567', display: 'USD 1.234567', receipt: 'USD 0.100001', whole: '480.00 USD', large: 'USD 999,999,999,999,999,999,999,999,999.999999' });
      return result;
    });
  }
  finally {
    await browser.close();
  }
})().catch(e => { report.error = e.message; process.exitCode = 1; }).finally(() => {
  report.passed = report.tests.filter(t => t.pass).length;
  report.total = report.tests.length;
  console.log(JSON.stringify(report, null, 2));
});
