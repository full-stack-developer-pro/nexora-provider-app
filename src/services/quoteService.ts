import { apiClient } from './api';

export interface ProviderQuoteRequest {
  _id: string;
  quoteNumber: string;
  service: {
    _id: string;
    title: string;
  };
  customer: {
    _id: string;
    name: string;
    phone?: string;
  };
  description: string;
  preferredDate: string;
  serviceAddress?: {
    street?: string;
    city?: string;
    state?: string;
  };
  status: 'requested' | 'quoted' | 'accepted' | 'declined' | 'cancelled';
  quotedPrice: number;
  estimatedDuration?: string;
  providerNotes?: string;
  createdAt: string;
}

export const quoteService = {
  getProviderQuotes: async (page = 1, limit = 20): Promise<{ quotes: ProviderQuoteRequest[]; pagination: any }> => {
    const res: any = await apiClient.get('/quotes/provider', { params: { page, limit } });
    const data = res?.data || res;
    return {
      quotes: Array.isArray(data?.quotes) ? data.quotes : [],
      pagination: data?.pagination || { page: 1, pages: 1, total: 0 },
    };
  },

  respondToQuote: async (
    quoteId: string,
    payload: { action: 'quote' | 'decline'; quotedPrice?: number; estimatedDuration?: string; providerNotes?: string }
  ): Promise<ProviderQuoteRequest> => {
    const res: any = await apiClient.patch(`/quotes/${quoteId}/respond`, payload);
    const data = res?.data || res;
    return data?.quote;
  },
};

export default quoteService;
