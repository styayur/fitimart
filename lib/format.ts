import type { AtomicAmount, EconomySettings } from "@/types/economy";
import { ATOMIC_FACTOR, formatAtomicMoney } from "./money.ts";

/** Keep all significant atomic digits in receipts and explicit balance readouts. */
export function formatExactMoney(value: AtomicAmount, economy: Parameters<typeof formatAtomicMoney>[1], language: "en" | "zh") {
  const digits = (BigInt(value) % ATOMIC_FACTOR).toString().padStart(6, "0").replace(/0+$/, "").length;
  return formatAtomicMoney(value, economy, { precision: Math.max(digits, economy.displayPrecision), locale: language });
}

export function formatMoney(
  value: AtomicAmount,
  economy: EconomySettings,
  language: "en" | "zh",
  includeCurrency = true,
): string {
  return formatAtomicMoney(value, economy, {
    locale: language === "zh" ? "zh-CN" : "en-US",
    includeCurrency,
  });
}

/**
 * Display-only compact amount (e.g. 1.25M / 32.8B). The persisted ledger value
 * is never altered by this formatting; exact amounts stay available via formatMoney.
 */
export function formatCompactMoney(
  value: AtomicAmount,
  economy: Pick<EconomySettings, "currencyCode" | "currencyLabel" | "displayPattern">,
  language: "en" | "zh",
): string {
  const major = Number(BigInt(value)) / Number(ATOMIC_FACTOR);
  const compact = new Intl.NumberFormat(language === "zh" ? "zh-CN" : "en-US", {
    notation: "compact",
    maximumFractionDigits: 2,
  }).format(major);
  const currency = economy.currencyLabel || economy.currencyCode;
  return economy.displayPattern
    .replaceAll("{amount}", compact)
    .replaceAll("{currency}", currency);
}

export function formatCompactNumber(value: number, language: "en" | "zh" = "en") {
  return new Intl.NumberFormat(language === "zh" ? "zh-CN" : "en-US", {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);
}

export function formatNumber(value: number, language: "en" | "zh" = "en") {
  return new Intl.NumberFormat(language === "zh" ? "zh-CN" : "en-US").format(value);
}

export function formatDate(value: string, language: "en" | "zh" = "en") {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(language === "zh" ? "zh-CN" : "en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  }).format(date);
}

export function formatDateTime(value: string, language: "en" | "zh" = "en") {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(language === "zh" ? "zh-CN" : "en-US", {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(date);
}

export function cn(...values: Array<string | false | null | undefined>) {
  return values.filter(Boolean).join(" ");
}

export function slugify(value: string) {
  return value.toLowerCase().trim().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");
}
