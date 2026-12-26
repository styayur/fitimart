"use client";
import { useState } from "react";
import { useMarketplace } from "@/components/providers/marketplace-provider";
import { useLanguage } from "@/components/providers/language-provider";
import { RuleFields } from "@/components/marketplace/rule-fields";
import {
  control,
  csv,
  replay,
  snapshot,
  type Study,
  type Scenario,
} from "@/lib/research";
import { download } from "@/lib/download";
import { parseAmountToAtomic } from "@/lib/money";
import { formatExactMoney } from "@/lib/format";
import { products as curated } from "@/data/products";
import { catalogService } from "@/lib/catalog-service";

export default function Lab() {
  const { feedItems, feedSubscriptions, economy, hydrated, notify } =
    useMarketplace();
  const { language } = useLanguage();
  const c = (en: string, zh: string) => (language === "zh" ? zh : en);
  const [setup, configure] = useState(control);
  const [wealth, setWealth] = useState("1000");
  const [logging, consent] = useState(false);
  const [study, start] = useState<Study>();
  const [locked, lock] = useState(false);
  const [selected, select] = useState<string[]>([]);
  const invalid = () =>
    notify(
      c("Invalid protocol, file or selection", "情景、文件或选择无效"),
      "error",
    );
  const result =
    study &&
    replay(
      study,
      study.events ?? selected.map((id) => ({ kind: "choose", id })),
    );
  const money = (amount: string) =>
    formatExactMoney(
      amount,
      {
        ...economy,
        currencyCode: "USD",
        currencyLabel: "USD",
        displayPattern: "{amount} {currency}",
      },
      language,
    );
  return (
    <div className="container ax-page">
      <h1>Axiology Lab</h1>
      <p>
        {c(
          "Optional simulated choices in a separate session. Your wallet and collection stay unchanged. Leaving clears the session.",
          "独立的可选模拟选择实验，不改变钱包和收藏库。离开页面即清除会话。",
        )}
      </p>
      {!study || !result ? (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            try {
              const scenario = {
                ...setup,
                wealthAtomic: parseAmountToAtomic(wealth),
              };
              const items = catalogService.list(
                curated,
                feedSubscriptions,
                feedItems,
              );
              const next: Study = {
                session: crypto.randomUUID(),
                provenance: "participant",
                scenario,
                snapshot: snapshot(items.slice(0, 120)),
                events: logging ? [] : undefined,
              };
              replay(next);
              start(next);
              lock(false);
            } catch {
              invalid();
            }
          }}
        >
          <section>
            <h2>{c("Experiment conditions", "实验条件")}</h2>
            <p>
              {c(
                "Compare up to 120 items at their base prices or under a simulated rule. One choice per item. Remove a choice to restore its cost. Hidden sources suppress provider labels only. Titles may identify providers.",
                "选取前 120 件商品，使用原价或模拟规则。每件限选一次，撤销即退回额度。隐藏来源只隐藏来源栏，名称可能包含来源信息。",
              )}
            </p>
            <div className="ax-line">
              <label>
                {c("Initial USD", "初始美元额度")}
                <input
                  value={wealth}
                  onChange={(e) => setWealth(e.target.value)}
                  maxLength={28}
                  required
                  inputMode="decimal"
                />
              </label>
              <RuleFields
                rule={setup.rule}
                set={(rule) => configure({ ...setup, rule })}
              />
              <label>
                {c("Order", "排列")}
                <select
                  value={setup.order}
                  onChange={(e) =>
                    configure({
                      ...setup,
                      order: e.target.value as Scenario["order"],
                    })
                  }
                >
                  <option value="neutral">{c("Neutral", "中性")}</option>
                  <option value="random">{c("Random", "随机")}</option>
                  <option value="ascending">
                    {c("Lowest price", "低价优先")}
                  </option>
                </select>
              </label>
              <label>
                {c("Choice limit", "选择上限")}
                <input
                  type="number"
                  required
                  min={1}
                  max={120}
                  value={setup.limit}
                  onChange={(e) =>
                    configure({ ...setup, limit: Number(e.target.value) })
                  }
                />
              </label>
            </div>
            <label className="shelf-check">
              <input
                type="checkbox"
                checked={setup.hideSource}
                onChange={(e) =>
                  configure({ ...setup, hideSource: e.target.checked })
                }
              />
              {c("Hide provider labels", "隐藏来源栏")}
            </label>
            <label className="shelf-check">
              <input
                type="checkbox"
                checked={logging}
                onChange={(e) => consent(e.target.checked)}
              />
              {c(
                "Record selections and removals locally for replay",
                "同意在本地记录选择与撤销以便重演",
              )}
            </label>
            <div className="ax-line">
              <button disabled={!hydrated} className="button button-primary">
                {c("Start session", "开始实验")}
              </button>
              <label>
                {c("Replay JSON", "重演 JSON")}
                <input
                  type="file"
                  accept=".json"
                  onChange={async (e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    try {
                      if (file.size > 4000000) throw Error();
                      const input = JSON.parse(await file.text());
                      if (!Array.isArray(input.events)) throw Error();
                      replay(input);
                      start(input);
                      lock(true);
                    } catch {
                      invalid();
                    }
                  }}
                />
              </label>
            </div>
          </section>
        </form>
      ) : (
        <>
          <h2>
            {locked ? c("Replay", "重演") : c("Session", "实验")} ·{" "}
            {money(result.balanceAtomic)} · {result.chosen.length}/
            {study.scenario.limit}
          </h2>
          <p>
            {c("Changes from control", "相对对照组的变化")} ·{" "}
            {JSON.stringify(result.changes)}
          </p>
          <p>
            {c(
              "Local exports include item names, providers and choices. Review before sharing. JSON replay requires logging.",
              "本地导出可能包含名称、来源和选择，分享前请检查。重演 JSON 需要启用事件记录。",
            )}
          </p>
          <div className="ax-line">
            {study.events && (
              <button
                className="button"
                onClick={() =>
                  download(
                    "session.json",
                    JSON.stringify(
                      { ...study, changes: result.changes },
                      null,
                      2,
                    ),
                  )
                }
              >
                {c("Export JSON", "导出 JSON")}
              </button>
            )}
            <button
              className="button"
              onClick={() =>
                download(
                  "choices.csv",
                  csv({
                    ...study,
                    events:
                      study.events ??
                      selected.map((id) => ({ kind: "choose", id })),
                  }),
                )
              }
            >
              {c("Export CSV", "导出 CSV")}
            </button>
            <button
              className="button"
              onClick={() => {
                start(undefined);
                select([]);
                consent(false);
              }}
            >
              {c("End session", "结束实验")}
            </button>
          </div>
          <ul>
            {result.catalog.map((p) => {
              const active = result.chosen.includes(p.id);
              return (
                <li className="compact-row" key={p.id}>
                  <div className="compact-row-main">
                    <strong>{p.name}</strong>
                    {!study.scenario.hideSource && <small>{p.provider}</small>}
                  </div>
                  <span>{money(p.priceAtomic)}</span>
                  <button
                    className="button"
                    aria-pressed={active}
                    disabled={
                      locked ||
                      (!active &&
                        (result.chosen.length >= study.scenario.limit ||
                          BigInt(result.balanceAtomic) < BigInt(p.priceAtomic)))
                    }
                    onClick={() => {
                      if (study.events) {
                        const next: Study = {
                          ...study,
                          events: [
                            ...study.events,
                            { kind: active ? "remove" : "choose", id: p.id },
                          ],
                        };
                        try {
                          replay(next);
                          start(next);
                        } catch {
                          invalid();
                        }
                      } else
                        select(
                          active
                            ? selected.filter((id) => id !== p.id)
                            : [...selected, p.id],
                        );
                    }}
                  >
                    {active ? c("Selected", "已选择") : c("Choose", "选择")}
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
    </div>
  );
}
