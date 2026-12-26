import { Suspense } from "react";
import { MarketplaceBrowser } from "@/components/marketplace/marketplace-browser";
export const metadata = { title: "Market" };
export default function Market() {
  return (
    <Suspense>
      <MarketplaceBrowser />
    </Suspense>
  );
}
