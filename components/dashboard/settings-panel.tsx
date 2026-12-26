"use client";

import { useRef, useState } from "react";
import { Database, Download, Gauge, Languages, RotateCcw, ShieldCheck, Sparkles, Upload } from "lucide-react";
import { useMarketplace } from "@/components/providers/marketplace-provider";
import { useLanguage } from "@/components/providers/language-provider";
import { formatMoney } from "@/lib/format";
import { loadMotionPrefs, saveMotionPrefs, type MotionPrefs } from "@/lib/motion-prefs";
import { atomicToDecimalString, parseAmountToAtomic, MIN_RANDOM_INITIAL_CREDIT, MAX_RANDOM_INITIAL_CREDIT, validRandomRange } from "@/lib/money";
import { APP_VERSION } from "@/lib/version";
import { translationService } from "@/lib/translation/translation-service";
import type { CurrencyKind, EconomySettings, InitialWealthMode } from "@/types/economy";

function majorAmountForInput(atomic: string) {
  return atomicToDecimalString(atomic).replace(/\.0+$/, "").replace(/(\.\d*?)0+$/, "$1");
}

export function SettingsPanel() {
  const { economy, hydrated } = useMarketplace();
  const { language } = useLanguage();
  return (
    <>
      {hydrated && <SettingsForm key={JSON.stringify(economy)} />}
      <p className="form-hint settings-version">{language === "zh" ? "版本" : "Version"} {APP_VERSION}</p>
    </>
  );
}

function SettingsForm() {
  const {
    balanceAtomic,
    economy,
    updateEconomy,
    resetWallet,
    exportData,
    importData,
    cartProductIds,
    favoriteProductIds,
    libraryProductIds,
    createdConcepts,
    watchedConceptIds,
    migrationWarnings,
    translationSettings,
    saveTranslationSettings,
    resetDemo,
    hydrated,
  } = useMarketplace();
  const { language, t, setPreference, preference } = useLanguage();
  const c = (en: string, zh: string) => (language === "zh" ? zh : en);
  const [initialWealthMode, setInitialWealthMode] = useState<InitialWealthMode>(economy.initialWealthMode);
  const [initialCredit, setInitialCredit] = useState(majorAmountForInput(economy.initialCreditAtomic));
  const [randomMinUsd, setRandomMin] = useState(economy.randomMinUsd ?? MIN_RANDOM_INITIAL_CREDIT);
  const [randomMaxUsd, setRandomMax] = useState(economy.randomMaxUsd ?? MAX_RANDOM_INITIAL_CREDIT);
  const [currencyKind, setCurrencyKind] = useState<CurrencyKind>(economy.currencyKind);
  const [currencyCode, setCurrencyCode] = useState(economy.currencyCode);
  const [currencyLabel, setCurrencyLabel] = useState(economy.currencyLabel);
  const [displayPrecision, setDisplayPrecision] = useState(economy.displayPrecision);
  const [displayPattern, setDisplayPattern] = useState(economy.displayPattern);
  const [message, setMessage] = useState("");
  const [messageKind, setMessageKind] = useState<"success" | "error">("success");
  const importRef = useRef<HTMLInputElement>(null);
  const [motionPrefs, setMotionPrefs] = useState<MotionPrefs>(() => loadMotionPrefs());


  const showMessage = (text: string, kind: "success" | "error" = "success") => {
    setMessage(text);
    setMessageKind(kind);
  };

  const saveEconomy = async () => {
    try {
      const range = initialWealthMode === "random" ? { randomMinUsd, randomMaxUsd }
        : { randomMinUsd: economy.randomMinUsd, randomMaxUsd: economy.randomMaxUsd };
      if (!validRandomRange(range)) {
        showMessage(c("Use whole USD from 1 to 1,000,000,000,000. Minimum cannot exceed maximum.", "请输入 1 至 1,000,000,000,000 之间的整数美元，下限不能超过上限。"), "error");
        return;
      }
      const settings: EconomySettings = {
        ...range,
        initialWealthMode,
        initialCreditAtomic: initialWealthMode === "fixed" ? parseAmountToAtomic(initialCredit) : economy.initialCreditAtomic,
        currencyKind,
        currencyCode: currencyKind === "ISO" ? currencyCode.trim().toUpperCase() : currencyCode.trim(),
        currencyLabel: currencyLabel.trim() || currencyCode.trim(),
        displayPrecision,
        displayPattern: displayPattern.trim(),
      };
      const result = await updateEconomy(settings);
      showMessage(result.message, result.ok ? "success" : "error");
    } catch (error) {
      showMessage(error instanceof Error ? error.message : c("Enter a valid initial credit.", "请输入有效的初始额度。"), "error");
    }
  };

  const downloadExport = () => {
    const blob = new Blob([exportData()], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `fitimart-data-${new Date().toISOString().slice(0, 10)}.json`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const importFile = async (file: File | undefined) => {
    if (!file) return;
    const raw = await file.text();
    const result = await importData(raw);
    showMessage(result.message, result.ok ? "success" : "error");
    if (importRef.current) importRef.current.value = "";
  };

  return (
    <div className="settings-grid">
      <section className="card settings-card">
        <div className="eyebrow">{c("Marketplace profile", "市场档案")}</div>
        <h2>{c("A local, simulated account.", "一个本地模拟账户。")}</h2>
        <p className="lead">{hydrated ? formatMoney(balanceAtomic, economy, language) : "—"}</p>
        <dl>
          <div className="meta-row"><dt>{c("Library", "收藏库")}</dt><dd>{libraryProductIds.length}</dd></div>
          <div className="meta-row"><dt>{c("Cart", "购物袋")}</dt><dd>{cartProductIds.length}</dd></div>
          <div className="meta-row"><dt>{c("Favorites", "心愿单")}</dt><dd>{favoriteProductIds.length}</dd></div>
          <div className="meta-row"><dt>{c("Concepts", "概念")}</dt><dd>{createdConcepts.length}</dd></div>
          <div className="meta-row"><dt>{c("Watched", "关注")}</dt><dd>{watchedConceptIds.length}</dd></div>
        </dl>
      </section>

      <section className="card settings-card">
        <div className="eyebrow"><Gauge size={13} /> {t("settings.economyTitle")}</div>
        <h2>{c("Configure the simulation.", "配置这套模拟经济。")}</h2>
        <p>{t("settings.economyDescription")}</p>
        <div className="settings-fields">
          <label className="form-field"><span>{t("settings.initialWealthMode")}</span><select className="form-select" value={initialWealthMode} onChange={(event) => setInitialWealthMode(event.target.value as InitialWealthMode)}><option value="random">{t("settings.initialWealthRandom")}</option><option value="fixed">{t("settings.initialWealthFixed")}</option></select><span className="form-hint">{t("settings.initialWealthHint")}</span></label>
          {initialWealthMode === "random" && <div className="settings-field-row">
            <label className="form-field"><span>{c("Minimum USD", "最低美元金额")}</span><input className="form-input" inputMode="numeric" value={randomMinUsd} onChange={event => setRandomMin(event.target.value.trim())} /></label>
            <label className="form-field"><span>{c("Maximum USD", "最高美元金额")}</span><input className="form-input" inputMode="numeric" value={randomMaxUsd} onChange={event => setRandomMax(event.target.value.trim())} /></label>
          </div>}
          {initialWealthMode === "fixed" && <label className="form-field"><span>{t("settings.initialCredit")}</span><input className="form-input" inputMode="decimal" value={initialCredit} onChange={(event) => setInitialCredit(event.target.value)} /><span className="form-hint">{t("settings.initialCreditHint")}</span></label>}
          <label className="form-field"><span>{t("settings.currencyKind")}</span><select className="form-select" value={currencyKind} onChange={(event) => { const value = event.target.value as CurrencyKind; setCurrencyKind(value); if (value === "ISO" && currencyCode.length !== 3) setCurrencyCode("USD"); }}><option value="ISO">{t("settings.isoCurrency")}</option><option value="CUSTOM">{t("settings.customCurrency")}</option></select></label>
          <div className="settings-field-row">
            <label className="form-field"><span>{t("settings.currencyCode")}</span><input className="form-input" value={currencyCode} maxLength={12} onChange={(event) => setCurrencyCode(event.target.value)} /></label>
            <label className="form-field"><span>{t("settings.currencyLabel")}</span><input className="form-input" value={currencyLabel} maxLength={24} onChange={(event) => setCurrencyLabel(event.target.value)} /></label>
          </div>
          <div className="settings-field-row">
            <label className="form-field"><span>{t("settings.displayPrecision")}</span><input className="form-input" type="number" min={0} max={6} step={1} value={displayPrecision} onChange={(event) => setDisplayPrecision(Number(event.target.value))} /></label>
            <label className="form-field"><span>{t("settings.displayPattern")}</span><input className="form-input" value={displayPattern} onChange={(event) => setDisplayPattern(event.target.value)} /><span className="form-hint">{t("settings.displayPatternHint")}</span></label>
          </div>
        </div>
        {message && <p className={`settings-message settings-message-${messageKind}`} role="status">{message}</p>}
        <div className="settings-actions">
          <button className="button button-primary" type="button" onClick={saveEconomy}>{t("settings.saveEconomy")}</button>
          <button className="button" type="button" onClick={async () => { if (window.confirm(economy.initialWealthMode === "random" ? t("settings.resetWalletRandomHint") : t("settings.resetWalletHint"))) { const result = await resetWallet(); showMessage(result.message, result.ok ? "success" : "error"); } }}><RotateCcw size={14} /> {t("settings.resetWallet")}</button>
        </div>
        <p className="form-hint">{initialWealthMode === "random" ? t("settings.resetWalletRandomHint") : t("settings.resetWalletHint")}</p>
      </section>

      <section className="card settings-card">
        <div className="eyebrow"><Languages size={13} /> {c("Localization and translation", "本地化与翻译")}</div>
        <h2>{c("Interface language is separate from content translation.", "界面语言与内容翻译相互独立。")}</h2>
        <div className="settings-fields">
          <label className="form-field"><span>{c("Interface language", "界面语言")}</span><select className="form-select" value={preference} onChange={(event) => setPreference(event.target.value as "auto" | "en" | "zh")}><option value="auto">{t("settings.languageAuto")}</option><option value="en">English</option><option value="zh">简体中文</option></select></label>
          <label className="checkbox-row"><input type="checkbox" checked={translationSettings.enabled} onChange={(event) => saveTranslationSettings({ ...translationSettings, enabled: event.target.checked })} /><span>{t("settings.translationEnabled")}</span></label>
          <label className="form-field"><span>{t("settings.translationProvider")}</span><select className="form-select" value={translationSettings.provider} onChange={(event) => saveTranslationSettings({ ...translationSettings, provider: event.target.value as "mymemory" | "none" })}><option value="none">{c("Disabled", "已停用")}</option><option value="mymemory">MyMemory (free)</option></select></label>
          <label className="checkbox-row"><input type="checkbox" checked={translationSettings.showMachineTranslations} onChange={(event) => saveTranslationSettings({ ...translationSettings, showMachineTranslations: event.target.checked })} /><span>{c("Automatically translate foreign-language content", "自动翻译外文内容")}</span></label>
          <p className="form-hint">{c("Off by default. When on, content shown on a page is translated when you open it; requests are cached, deduplicated, and capped at 2 in flight, and failures keep the original text.", "默认关闭。开启后，页面显示的内容会在打开时翻译；请求会缓存、合并，同时最多 2 个，失败时保留原文。")}</p>
        </div>
        <p className="form-hint" role="status">
          {translationSettings.enabled && translationSettings.provider !== "none"
            ? c("Translation service: active (MyMemory, anonymous, 5,000 characters/day, results cached in this browser).", "翻译服务：已启用（MyMemory，匿名，每日 5,000 字符上限，结果缓存于本浏览器）。")
            : c("Translation service: disabled — content stays in its original language.", "翻译服务：已停用——内容保持原文。")}
        </p>
        <p className="form-hint">{t("settings.translationNotice")}</p>
        <button className="button" type="button" onClick={async () => { await translationService.clearCache(); showMessage(c("Translation cache cleared.", "翻译缓存已清除。")); }}>{t("settings.clearTranslationCache")}</button>
      </section>

      <section className="card settings-card">
        <div className="eyebrow"><Sparkles size={13} /> {c("Motion and feedback", "动效与反馈")}</div>
        <h2>{c("Celebrations, on your terms.", "庆祝动效，由你决定。")}</h2>
        <div className="settings-fields">
          <label className="checkbox-row">
            <input
              type="checkbox"
              checked={motionPrefs.celebrationAnimations}
              onChange={(event) => {
                const next: MotionPrefs = { celebrationAnimations: event.target.checked };
                setMotionPrefs(next);
                saveMotionPrefs(next);
              }}
            />
            <span>{c("Show the coin celebration after a successful purchase", "购买成功后显示金币庆祝动画")}</span>
          </label>
          <p className="form-hint">{c("Only successful settlements celebrate — failures never animate. Your system's reduced-motion setting is always respected.", "只有结算成功才会庆祝——失败绝不播放动画。系统的“减弱动态效果”设置始终生效。")}</p>
        </div>
      </section>

      <section className="card settings-card">
        <div className="eyebrow"><Database size={13} /> {c("Data and safety", "数据与安全")}</div>
        <h2>{c("Your data stays in this browser.", "你的数据保存在此浏览器中。")}</h2>
        <div className="settings-note"><ShieldCheck size={18} /><p>{c("Fitimart never asks for API keys, stores financial credentials, or processes real payments. Feed caches and translations use browser storage.", "Fitimart 不会索取 API 密钥、存储金融凭据或处理真实付款。订阅缓存与翻译使用浏览器存储。")}</p></div>
        <div className="settings-actions">
          <button className="button" type="button" onClick={downloadExport}><Download size={14} /> {t("settings.exportData")}</button>
          <button className="button" type="button" onClick={() => importRef.current?.click()}><Upload size={14} /> {t("settings.importData")}</button>
          <input ref={importRef} type="file" accept="application/json,.json" hidden onChange={(event) => void importFile(event.target.files?.[0])} />
          <button className="button" type="button" onClick={() => { if (window.confirm(c("Reset all local marketplace data? Export a backup first if needed.", "重置所有本地市场数据？如有需要请先导出备份。"))) resetDemo(); }}><RotateCcw size={14} /> {c("Reset all local data", "重置所有本地数据")}</button>
        </div>
        {migrationWarnings.length > 0 && <div className="migration-warning"><strong>{t("settings.migrationWarnings")}</strong><ul>{migrationWarnings.map((warning, index) => <li key={`${warning}-${index}`}>{warning}</li>)}</ul></div>}
      </section>
    </div>
  );
}
