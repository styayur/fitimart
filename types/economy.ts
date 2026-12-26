export type AtomicAmount = string;

export type CurrencyKind = "ISO" | "CUSTOM";
export type InitialWealthMode = "random" | "fixed";

export interface EconomySettings {
  /** Initial-wealth mode applied only when a new wallet is initialized. */
  initialWealthMode: InitialWealthMode;
  /** Fixed virtual credit applied in fixed mode, or the pinned migrated amount when mode is random. Stored as atomic units. */
  initialCreditAtomic: AtomicAmount;
  /** Optional inclusive bounds in whole USD, absent in older v2 wallets. */
  randomMinUsd?: string;
  randomMaxUsd?: string;
  currencyCode: string;
  currencyLabel: string;
  currencyKind: CurrencyKind;
  /** Display precision only. Accounting always uses six atomic decimal places. */
  displayPrecision: number;
  /** Display pattern with {amount} and {currency} placeholders. */
  displayPattern: string;
}

export interface WalletState {
  initialized: boolean;
  balanceAtomic: AtomicAmount;
}
