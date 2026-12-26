"use client";
import { useLanguage } from "@/components/providers/language-provider";
import { useMarketplace } from "@/components/providers/marketplace-provider";
import type { Product } from "@/types/marketplace";

export function CoverEditor({ product }: { product: Product }) {
  const { language } = useLanguage();
  const { setCover, notify } = useMarketplace();
  const c = (en: string, zh: string) => (language === "zh" ? zh : en);
  const save = async (src?: string) => {
    if (!(await setCover(product.id, src)))
      notify(
        c("Could not save the cover. Retry.", "封面保存失败，请重试。"),
        "error",
      );
  };
  return (
    <div className="ax-line">
      <label>
        {c(
          "Your local cover · PNG, JPEG or WebP up to 512 KiB. Included in backups.",
          "本地自有封面 · PNG、JPEG 或 WebP，最大 512 KiB。将包含在备份中。",
        )}
        <input
          type="file"
          accept="image/png,image/jpeg,image/webp"
          onChange={async (e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            e.target.value = "";
            try {
              if (
                !["image/png", "image/jpeg", "image/webp"].includes(
                  file.type,
                ) ||
                file.size > 524288
              )
                throw Error();
              const bitmap = await createImageBitmap(file);
              const valid = bitmap.width * bitmap.height <= 16000000;
              bitmap.close();
              if (!valid) throw Error();
              const reader = new FileReader();
              const src = await new Promise<string>((resolve, reject) => {
                reader.onload = () => resolve(String(reader.result));
                reader.onerror = reject;
                reader.readAsDataURL(file);
              });
              await save(src);
            } catch {
              notify(
                c(
                  "Use a valid image up to 512 KiB and 16 megapixels.",
                  "请选择不超过 512 KiB 和 1600 万像素的有效图片。",
                ),
                "error",
              );
            }
          }}
        />
      </label>
      {product.covers?.some((a) => a.kind === "user") && (
        <button className="button" onClick={() => save()}>
          {c("Remove local cover", "移除本地封面")}
        </button>
      )}
    </div>
  );
}
