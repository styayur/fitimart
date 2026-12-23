import type { PersistedMarketplaceState } from "@/types/marketplace";
import {
  createNewWalletMarketplaceState,
  exportMarketplaceData,
  importMarketplaceData,
  readMarketplaceState,
  writeMarketplaceState,
} from "@/lib/storage.ts";

export class StorageService {
  read() { return readMarketplaceState(); }
  write(session: Awaited<ReturnType<typeof readMarketplaceState>>, state: PersistedMarketplaceState) {
    const revision = crypto.randomUUID();
    const committed = writeMarketplaceState(session.db, session.revision, session.state, state, revision);
    return { committed, next: { db: session.db, revision, state } };
  }
  clearActiveState(session: Awaited<ReturnType<typeof readMarketplaceState>>) { return this.write(session, createNewWalletMarketplaceState()); }
  export(state: PersistedMarketplaceState) { return exportMarketplaceData(state); }
  import(raw: string) { return importMarketplaceData(raw); }
}

export const storageService = new StorageService();
