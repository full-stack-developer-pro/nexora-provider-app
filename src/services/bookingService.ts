import { apiClient } from './api';

export type ProviderJobStatus =
  | 'confirmed'
  | 'dispatched'
  | 'en_route'
  | 'on_site'
  | 'completed'
  | 'cancelled';

export interface ProviderJob {
  _id: string;
  id?: string;
  bookingNumber: string;
  customerName: string;
  customerPhone?: string;
  customerAddress: string;
  distance?: string;
  serviceName: string;
  trade: string;
  priceEstimate: string;
  timeSlot: string;
  urgency: 'high' | 'standard';
  status: ProviderJobStatus;
  statusLabel?: string;
  notes?: string;
}

const FALLBACK_JOBS: ProviderJob[] = [
  {
    _id: 'job_4091',
    bookingNumber: 'NX-94281',
    customerName: 'Sarah Jenkins',
    customerPhone: '+1 (512) 555-0144',
    customerAddress: '1420 South Congress Ave, Austin, TX',
    distance: '2.8 miles away',
    serviceName: 'Main Line Leak Detection & Valve Replacement',
    trade: 'Plumbing & Water Systems',
    priceEstimate: '$195.00',
    timeSlot: 'Today, 2:30 PM - 4:00 PM',
    urgency: 'high',
    status: 'confirmed',
    statusLabel: 'New Dispatch Request',
    notes: 'Shut off valve in front yard. Water currently trickling under water heater.',
  },
  {
    _id: 'job_4092',
    bookingNumber: 'NX-81492',
    customerName: 'Robert Vance',
    customerPhone: '+1 (512) 555-0182',
    customerAddress: '780 Barton Springs Rd, Austin, TX',
    distance: '4.5 miles away',
    serviceName: 'Tankless Water Heater Inspection & Flush',
    trade: 'Plumbing & Water Systems',
    priceEstimate: '$240.00',
    timeSlot: 'Tomorrow, 10:00 AM - 12:00 PM',
    urgency: 'standard',
    status: 'dispatched',
    statusLabel: 'Dispatched & Scheduled',
    notes: 'Unit is mounted in garage. Gate code is #1842.',
  },
];

export const providerBookingService = {
  /**
   * Fetch dispatches / bookings assigned to the current provider
   */
  getProviderBookings: async (tab: 'active' | 'completed' | 'cancelled' = 'active'): Promise<ProviderJob[]> => {
    try {
      const res: any = await apiClient.get('/bookings/provider/jobs', {
        params: { tab },
      });
      const data = res?.data || res;
      if (Array.isArray(data) && data.length > 0) {
        return data.map((b: any) => ({
          _id: b._id,
          id: b._id,
          bookingNumber: b.bookingNumber || `NX-${b._id?.slice(-5)?.toUpperCase()}`,
          customerName: b.customer?.name || 'Nexora Customer',
          customerPhone: b.customer?.phone || '+1 (512) 555-0100',
          customerAddress: b.serviceAddress?.street
            ? `${b.serviceAddress.street}, ${b.serviceAddress.city}, ${b.serviceAddress.state}`
            : 'F301, Phase 8B, Industrial Area, Mohali',
          distance: b.distanceLabel || '3.2 miles away',
          serviceName: b.service?.title || 'Trade Service',
          trade: b.service?.subcategory || b.service?.category?.name || 'General Trade',
          priceEstimate: `$${b.pricing?.total || b.pricing?.basePrice || 95}.00`,
          timeSlot: `${b.scheduledDate || 'Today'} • ${b.scheduledTimeWindow || 'Scheduled'}`,
          urgency: b.isEmergency ? 'high' : 'standard',
          status: b.status,
          statusLabel: b.statusLabel,
          notes: b.notes,
        }));
      }
      return FALLBACK_JOBS;
    } catch (err: any) {
      console.warn('Failed to fetch provider jobs from server, using fallback:', err?.message || err);
      return FALLBACK_JOBS;
    }
  },

  /**
   * Advance booking status (e.g. dispatched -> en_route -> on_site -> completed)
   */
  updateJobStatus: async (
    bookingId: string,
    status: 'dispatched' | 'en_route' | 'on_site' | 'completed'
  ): Promise<any> => {
    try {
      const res: any = await apiClient.patch(`/bookings/${bookingId}/status`, { status });
      return res?.data || res;
    } catch (err: any) {
      console.warn('Failed to update job status on server:', err?.message || err);
      throw err;
    }
  },
};

export default providerBookingService;
