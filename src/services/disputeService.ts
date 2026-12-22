import { apiClient } from './api';

export interface PartnerDispute {
  _id: string;
  disputeNumber: string;
  targetType: 'booking' | 'order';
  referenceNumber: string;
  reason: string;
  description: string;
  paidTotal: number;
  requestedAmount: number;
  approvedRefundAmount: number;
  status:
    | 'open'
    | 'under_review'
    | 'provider_responded'
    | 'resolved_refunded'
    | 'resolved_rejected'
    | 'closed';
  customer?: {
    _id: string;
    name?: string;
    email?: string;
    phone?: string;
  };
  partnerResponse?: {
    message?: string;
    respondedAt?: string;
  };
  adminResolution?: {
    decision?: string;
    note?: string;
    resolvedAt?: string;
  };
  createdAt: string;
}

export const disputeService = {
  getPartnerDisputes: async (page = 1, limit = 20) => {
    const res = await apiClient.get(`/disputes/partner?page=${page}&limit=${limit}`);
    return res?.data || res;
  },

  respondToDispute: async (id: string, message: string): Promise<PartnerDispute> => {
    const res: any = await apiClient.post(`/disputes/${id}/respond`, { message });
    return res?.data?.dispute || res?.dispute;
  },
};

export default disputeService;
