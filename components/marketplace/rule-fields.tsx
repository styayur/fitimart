"use client";
import { modes, type Rule } from "@/lib/value";
import { useLanguage } from "@/components/providers/language-provider";

export function RuleFields({
  rule,
  set,
}: {
  rule: Rule;
  set: (r: Rule) => void;
}) {
  const { language } = useLanguage();
  const c = (en: string, zh: string) => (language === "zh" ? zh : en);
  const labels = [
    "固定原价",
    "随机",
    "统一价格",
    "免费",
    "模拟稀缺",
    "模拟热度",
    "反向模拟热度",
    "自定义比例",
  ];
  return (
    <>
      <label>
        {c("Pricing", "定价")}
        <select
          value={rule.mode}
          onChange={(e) =>
            set({ ...rule, mode: e.target.value as Rule["mode"] })
          }
        >
          {modes.map((m, i) => (
            <option key={m} value={m}>
              {c(m === "reverse" ? "reverse popularity" : m, labels[i])}
            </option>
          ))}
        </select>
      </label>
      <label>
        {c("Seed", "随机种子")}
        <input
          required
          maxLength={80}
          value={rule.seed}
          onChange={(e) => set({ ...rule, seed: e.target.value })}
        />
      </label>
      {rule.mode === "uniform" && (
        <label>
          {c("Price in millionths", "价格（百万分之一单位）")}
          <input
            required
            inputMode="numeric"
            maxLength={30}
            value={rule.uniformAtomic}
            onChange={(e) => set({ ...rule, uniformAtomic: e.target.value })}
          />
        </label>
      )}
      {rule.mode === "custom" && (
        <label>
          {c("Base price %", "原价百分比")}
          <input
            type="number"
            min={0}
            max={1000}
            required
            value={rule.percent}
            onChange={(e) => set({ ...rule, percent: Number(e.target.value) })}
          />
        </label>
      )}
    </>
  );
}
