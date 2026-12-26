import type { PersistedMarketplaceState as State } from "../types/marketplace.ts";
import type { EconomySettings } from "../types/economy.ts";
import { defaultRule, validRule, type Rule } from "./value.ts";
import { validateEconomySettings } from "./services/wallet-service.ts";
import { randomInitialCreditAtomic, ATOMIC_FACTOR } from "./money.ts";

export type World = { id: string; name: string; rule: Rule };
export type Config = {
  version: 1;
  name: string;
  rule: Rule;
  economy: EconomySettings;
};
export const agora: World = { id: "default", name: "Agora", rule: defaultRule };

export function validWorld(w: World) {
  return (
    w &&
    typeof w.id === "string" &&
    /^(default|[0-9a-f-]{36})$/.test(w.id) &&
    typeof w.name === "string" &&
    w.name.trim().length > 0 &&
    w.name.length <= 60 &&
    validRule(w.rule)
  );
}

export function configOf(state: State): Config {
  const { name, rule } = state.world ?? agora;
  return { version: 1, name, rule, economy: state.economy };
}

export function freshWorld(
  blank: State,
  config: Config,
  id: string,
  random = Math.random,
): State {
  const { name, rule, economy } = config;
  const world = { name, rule, id };
  if (
    config.version !== 1 ||
    !validWorld(world) ||
    !["ISO", "CUSTOM"].includes(economy.currencyKind) ||
    typeof economy.currencyLabel !== "string" ||
    typeof economy.displayPattern !== "string" ||
    typeof economy.currencyCode !== "string" ||
    validateEconomySettings(economy)
  )
    throw Error("Invalid world");
  const balanceAtomic =
    economy.initialWealthMode === "fixed"
      ? economy.initialCreditAtomic
      : (
          BigInt(randomInitialCreditAtomic(random, economy)) * ATOMIC_FACTOR
        ).toString();
  return {
    ...blank,
    world,
    economy: { ...economy, initialCreditAtomic: balanceAtomic },
    wallet: { initialized: true, balanceAtomic },
  };
}

// Only the active world is flattened into Agora's v2 keys. Parked worlds never nest.
export function park(state: State): State {
  const copy = { ...state, world: state.world ?? agora };
  delete copy.parked;
  return copy;
}

export function enter(
  state: State,
  target: State | string,
  removeCurrent = false,
): State {
  const list = state.parked ?? [];
  const next =
    typeof target === "string"
      ? list.find((s) => s.world?.id === target)
      : target;
  const current = park(state);
  if (
    !next?.world ||
    next.parked ||
    next.world.id === current.world!.id ||
    (typeof target !== "string" &&
      list.some((s) => s.world?.id === next.world?.id)) ||
    (removeCurrent && current.world!.id === "default")
  )
    throw Error("Invalid switch");
  const parked = list.filter((s) => s !== next);
  if (!removeCurrent) parked.push(current);
  return { ...next, parked, languagePreference: state.languagePreference };
}
