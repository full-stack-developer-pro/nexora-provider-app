import { apiClient } from './api';

export type DayKey = 'mon' | 'tue' | 'wed' | 'thu' | 'fri' | 'sat' | 'sun';

export interface DayAvailability {
  enabled: boolean;
  startHour: number;
  endHour: number;
}

export interface ProviderAvailability {
  weeklySchedule: Record<DayKey, DayAvailability>;
  blockedDates: string[];
}

export const availabilityService = {
  getMyAvailability: async (): Promise<ProviderAvailability> => {
    const res: any = await apiClient.get('/providers/availability/me');
    return res?.data?.availability || res?.availability;
  },

  updateMyAvailability: async (
    payload: ProviderAvailability
  ): Promise<ProviderAvailability> => {
    const res: any = await apiClient.put('/providers/availability/me', payload);
    return res?.data?.availability || res?.availability;
  },
};

export default availabilityService;
