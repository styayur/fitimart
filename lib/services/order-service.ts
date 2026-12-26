import type { PersistedMarketplaceState, Product } from "@/types/marketplace";
import { settleOrder } from "../commerce.ts";

export class OrderService {
  settle(state: PersistedMarketplaceState, catalog: Product[], orderId: string, createdAt: string, singleProductId?: string) {
    if (!singleProductId) return settleOrder(state, catalog, orderId, createdAt);
    const single = { ...state, cartProductIds: [singleProductId], cartQuantities: {} };
    const result = settleOrder(single, catalog, orderId, createdAt);
    if (!result.ok) return { ...result, state };
    return { ...result, state: { ...result.state, cartProductIds: state.cartProductIds, cartQuantities: state.cartQuantities } };
  }
}

export const orderService = new OrderService();
