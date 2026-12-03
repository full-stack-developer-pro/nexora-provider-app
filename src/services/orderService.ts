import { apiClient } from './api';

export type SellerOrderStatus =
  | 'placed'
  | 'processing'
  | 'ready_for_pickup'
  | 'shipped'
  | 'delivered'
  | 'cancelled';

export interface SellerOrder {
  _id: string;
  orderNumber: string;
  customer: {
    _id: string;
    name: string;
    email?: string;
    phone?: string;
  };
  items: Array<{
    _id: string;
    product: string;
    name: string;
    sku?: string;
    image?: string;
    price: number;
    quantity: number;
    subtotal: number;
  }>;
  fulfillmentType: 'pickup' | 'delivery';
  deliveryAddress?: {
    label?: string;
    street: string;
    city: string;
    state?: string;
    zipCode?: string;
  };
  status: SellerOrderStatus;
  statusLabel: string;
  trackingNumber?: string;
  carrier?: string;
  notes?: string;
  pricing: {
    itemsSubtotal: number;
    deliveryFee: number;
    commissionRate: number;
    platformFee: number;
    total: number;
    paymentStatus: string;
  };
  createdAt: string;
}

export const sellerOrderService = {
  getSellerOrders: async (tab: 'active' | 'completed' | 'cancelled' = 'active'): Promise<SellerOrder[]> => {
    const res: any = await apiClient.get('/orders/seller/orders', { params: { tab } });
    const data = res?.data || res;
    return Array.isArray(data) ? data : [];
  },

  updateOrderStatus: async (
    orderId: string,
    status: SellerOrderStatus,
    extra?: { trackingNumber?: string; carrier?: string; cancellationReason?: string }
  ): Promise<SellerOrder> => {
    const res: any = await apiClient.patch(`/orders/${orderId}/status`, {
      status,
      ...(extra || {}),
    });
    return res?.data || res;
  },
};

export default sellerOrderService;
