"use client";
import Link from "next/link";
import { useState } from "react";
import { useLanguage } from "@/components/providers/language-provider";
import { useMarketplace } from "@/components/providers/marketplace-provider";
import { RuleFields } from "@/components/marketplace/rule-fields";
import { defaultRule } from "@/lib/value";
import { download } from "@/lib/download";
import { createInitialMarketplaceState } from "@/lib/storage";
import { formatExactMoney } from "@/lib/format";

export default function Worlds() {
  const market = useMarketplace();
  return market.hydrated ? (
    <Controls key={market.world.id + JSON.stringify(market.world.rule)} />
  ) : null;
}

function Controls() {
  const { world, worlds, balanceAtomic, economy, changeWorld, notify } =
    useMarketplace();
  const [rule, set] = useState(world.rule);
  const [name, setName] = useState("");
  const { language } = useLanguage();
  const c = (en: string, zh: string) => (language === "zh" ? zh : en);
  const run = async (action: Parameters<typeof changeWorld>[0]) => {
    try {
      if (await changeWorld(action)) {
        notify(c("World saved", "市场已保存"));
        return;
      }
    } catch {}
    notify(
      c(
        "Invalid configuration or busy market. Check inputs and retry.",
        "配置无效或市场正在更新，请核对后重试。",
      ),
      "error",
    );
  };
  return (
    <div className="container ax-page">
      <h1>{c("Market worlds", "平行市场")}</h1>
      <div className="ax-line">
        {worlds.map((w) => (
          <button
            className="button"
            key={w.id}
            aria-pressed={world.id === w.id}
            disabled={world.id === w.id}
            onClick={() => run({ kind: "switch", id: w.id })}
          >
            {w.name}
          </button>
        ))}
      </div>
      <section>
        <h2>
          {world.name} · {formatExactMoney(balanceAtomic, economy, language)}
        </h2>
        <p>
          {c(
            "Prices update in the bag when you apply a rule. Receipts stay fixed. Scarcity and popularity are simulated.",
            "应用规则会更新购物袋中的报价，历史收据保持不变。稀缺和热度均为模拟数据。",
          )}
        </p>
        <form
          className="ax-line"
          onSubmit={(e) => {
            e.preventDefault();
            void run({ kind: "price", rule });
          }}
        >
          <RuleFields rule={rule} set={set} />
          <button className="button button-primary">
            {c("Apply prices", "应用定价")}
          </button>
        </form>
        <Link className="button" href="/settings">
          {c("Starting balance & range", "初始余额与范围")}
        </Link>{" "}
        <Link className="button" href="/">
          {c("Shop", "进入商城")}
        </Link>
      </section>
      <section>
        <h2>{c("New world", "新建世界")}</h2>
        <p>
          {c(
            "Start fresh with a random wallet or copy the current market including local history, feeds and network preferences.",
            "新建将随机生成钱包。复制会保留当前历史、订阅及网络偏好，各世界随后独立运行。",
          )}
        </p>
        <div className="ax-line">
          <label>
            {c("Name", "名称")}
            <input
              maxLength={60}
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </label>
          <button
            className="button button-primary"
            disabled={!name.trim()}
            onClick={() =>
              run({
                kind: "create",
                config: {
                  version: 1,
                  name: name.trim(),
                  rule: { ...defaultRule, seed: crypto.randomUUID() },
                  economy: createInitialMarketplaceState().economy,
                },
              })
            }
          >
            {c("Create", "创建")}
          </button>
          <button
            className="button"
            disabled={!name.trim()}
            onClick={() => run({ kind: "fork", name })}
          >
            {c("Duplicate", "复制当前世界")}
          </button>
        </div>
        <div className="ax-line">
          <button
            className="button"
            onClick={() =>
              download(
                "world.json",
                JSON.stringify(
                  { version: 1, name: world.name, rule: world.rule, economy },
                  null,
                  2,
                ),
              )
            }
          >
            {c("Export configuration", "导出配置")}
          </button>
          <label>
            {c("Import as a new world", "导入为新世界")}
            <input
              type="file"
              accept=".json"
              onChange={async (e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                try {
                  if (file.size > 16384) throw Error();
                  await run({
                    kind: "create",
                    config: JSON.parse(await file.text()),
                  });
                } catch {
                  notify(c("Invalid file", "文件无效"), "error");
                }
              }}
            />
          </label>
        </div>
      </section>
      <div className="ax-line">
        {(["reset", "delete"] as const).map((kind) =>
          kind === "delete" && world.id === "default" ? null : (
            <button
              className="button"
              key={kind}
              onClick={() => {
                if (
                  confirm(
                    world.name +
                      " · " +
                      c(
                        "Erase this world's wallet, purchases, feeds and saved items? Export a backup in Settings first.",
                        "确定清除此世界的钱包、购买、订阅和收藏吗？可先在设置中备份。",
                      ),
                  )
                )
                  void run({ kind });
              }}
            >
              {kind === "delete"
                ? c("Delete current world", "删除当前世界")
                : c("Reset current world", "重置当前世界")}
            </button>
          ),
        )}
      </div>
    </div>
  );
}
