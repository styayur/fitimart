import test from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_MOTION_PREFS,
  MOTION_PREFS_STORAGE_KEY,
  loadMotionPrefs,
  saveMotionPrefs,
} from "../lib/motion-prefs.ts";

test("motion-prefs sidecar defaults, round-trips, and degrades safely", () => {
  const store = new Map();
  const fakeStorage = {
    getItem: (key) => store.get(key) ?? null,
    setItem: (key, value) => store.set(key, value),
  };
  assert.equal(DEFAULT_MOTION_PREFS.celebrationAnimations, true);
  assert.deepEqual(loadMotionPrefs(fakeStorage), DEFAULT_MOTION_PREFS);
  saveMotionPrefs({ celebrationAnimations: false }, fakeStorage);
  assert.deepEqual(loadMotionPrefs(fakeStorage), { celebrationAnimations: false });
  assert.ok(store.has(MOTION_PREFS_STORAGE_KEY));
  saveMotionPrefs({ celebrationAnimations: true }, fakeStorage);
  assert.deepEqual(loadMotionPrefs(fakeStorage), { celebrationAnimations: true });
  store.set(MOTION_PREFS_STORAGE_KEY, "{not json");
  assert.deepEqual(loadMotionPrefs(fakeStorage), DEFAULT_MOTION_PREFS);
  store.set(MOTION_PREFS_STORAGE_KEY, "[1,2]");
  assert.deepEqual(loadMotionPrefs(fakeStorage), DEFAULT_MOTION_PREFS);
  store.set(MOTION_PREFS_STORAGE_KEY, JSON.stringify({ celebrationAnimations: "yes" }));
  assert.deepEqual(loadMotionPrefs(fakeStorage), DEFAULT_MOTION_PREFS);
  store.set(MOTION_PREFS_STORAGE_KEY, JSON.stringify({ unrelated: 1 }));
  assert.deepEqual(loadMotionPrefs(fakeStorage), DEFAULT_MOTION_PREFS);
  assert.deepEqual(loadMotionPrefs(undefined), DEFAULT_MOTION_PREFS);
  const broken = { getItem: () => null, setItem: () => { throw new Error("quota"); } };
  assert.doesNotThrow(() => saveMotionPrefs({ celebrationAnimations: true }, broken));
  assert.doesNotThrow(() => loadMotionPrefs(broken));
});