"use client";

import { useEffect, useRef, useState } from "react";
import { Languages, RotateCcw } from "lucide-react";
import { useLanguage } from "@/components/providers/language-provider";
import { useMarketplace } from "@/components/providers/marketplace-provider";
import { translationService, normalizeLanguageCode } from "@/lib/translation/translation-service";

export function TranslatableText(props: Parameters<typeof TranslationView>[0]) {
  const { language } = useLanguage();
  const { translationSettings } = useMarketplace();
  const key = JSON.stringify([props.text, props.sourceLanguage, language, translationSettings.enabled, translationSettings.provider]);
  return <TranslationView key={key} {...props} />;
}

function TranslationView({
  text,
  sourceLanguage,
  className,
  as: Tag = "p",
}: {
  text: string;
  sourceLanguage?: string;
  className?: string;
  as?: "p" | "span" | "div" | "h1" | "h2" | "h3";
}) {
  const { language, t } = useLanguage();
  const { translationSettings } = useMarketplace();
  const [translated, setTranslated] = useState<string | null>(null);
  const [showTranslation, setShowTranslation] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const autoTried = useRef<string | null>(null);
  const source = normalizeLanguageCode(sourceLanguage);
  const target = language === "zh" ? "zh-CN" : "en";
  const canTranslate = translationSettings.enabled && translationSettings.provider !== "none" && source !== normalizeLanguageCode(target);
  const translateNow = async (silent: boolean) => {
    if (translated || loading) return;
    if (!silent) setLoading(true);
    const result = await translationService.translate(text, source, target);
    if (!silent) setLoading(false);
    if (result.translated) {
      setTranslated(result.text);
      setShowTranslation(true);
    } else if (!silent) {
      // Auto-translation failures stay silent and keep the original text on screen.
      setError(result.error || t("feeds.translationFailed"));
    }
  };
  const toggle = async () => {
    if (!canTranslate) return;
    if (translated) {
      setShowTranslation((value) => !value);
      return;
    }
    await translateNow(false);
  };
  const autoKey = `${text}|${source}|${target}`;
  useEffect(() => {
    if (!translationSettings.showMachineTranslations || !canTranslate) return;
    if (autoTried.current === autoKey || translated || showTranslation) return;
    autoTried.current = autoKey;
    void translateNow(true);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoKey, translationSettings.showMachineTranslations, canTranslate, translated, showTranslation]);
  return (
    <div className="translatable-text">
      <Tag className={className}>{showTranslation && translated ? translated : text}</Tag>
      {canTranslate && (
        <button className="translation-toggle" type="button" onClick={() => void toggle()} disabled={loading}>
          {showTranslation ? <RotateCcw size={12} /> : <Languages size={12} />}
          {loading ? t("feeds.translating") : showTranslation ? t("feeds.showOriginal") : t("feeds.translate", { language: language === "zh" ? "中文" : "English" })}
        </button>
      )}
      {showTranslation && <small className="translation-label">{t("common.translated")}</small>}
      {error && <small className="translation-error" role="status">{error}</small>}
    </div>
  );
}