import { Suspense } from "react";
import { MarketplaceBrowser } from "@/components/marketplace/marketplace-browser";
export default function Home() {
  return (
    <Suspense>
      <MarketplaceBrowser home />
    </Suspense>
  );
}
