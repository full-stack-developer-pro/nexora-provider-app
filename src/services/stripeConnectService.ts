import * as WebBrowser from 'expo-web-browser';
import apiClient from './api';

export interface StripeOnboardingStatus {
  onboarded: boolean;
  detailsSubmitted: boolean;
  chargesEnabled: boolean;
  payoutsEnabled: boolean;
  transfersEnabled: boolean;
}

export interface StripeConnectLinkResponse {
  url: string;
  accountId: string;
  detailsSubmitted: boolean;
  transfersEnabled: boolean;
}

export const stripeConnectService = {
  /**
   * Retrieves current Stripe Connect onboarding and capability status
   */
  getStatus: async (): Promise<StripeOnboardingStatus> => {
    try {
      const res: any = await apiClient.get('/providers/stripe/status');
      const data = res?.data || res;
      return {
        onboarded: Boolean(data?.onboarded),
        detailsSubmitted: Boolean(data?.detailsSubmitted),
        chargesEnabled: Boolean(data?.chargesEnabled),
        payoutsEnabled: Boolean(data?.payoutsEnabled),
        transfersEnabled: Boolean(data?.transfersEnabled),
      };
    } catch (err: any) {
      console.warn('Failed to fetch Stripe status:', err?.message);
      return {
        onboarded: false,
        detailsSubmitted: false,
        chargesEnabled: false,
        payoutsEnabled: false,
        transfersEnabled: false,
      };
    }
  },

  /**
   * Requests a new Stripe Express onboarding / accountLink URL
   */
  createConnectLink: async (country = 'US'): Promise<StripeConnectLinkResponse> => {
    try {
      const res: any = await apiClient.post('/providers/stripe/connect', { country });
      const data = res?.data || res;
      if (!data?.url) {
        throw new Error(res?.message || 'Could not create Stripe onboarding link.');
      }
      return data;
    } catch (err: any) {
      throw new Error(err?.message || 'Failed to initialize Stripe onboarding.');
    }
  },

  /**
   * Opens Stripe Onboarding in an in-app browser session and waits for return
   */
  startOnboardingFlow: async (country = 'US'): Promise<{ success: boolean; status?: StripeOnboardingStatus }> => {
    try {
      const linkData = await stripeConnectService.createConnectLink(country);
      
      // Open WebBrowser auth session that listens for nexoraproviderapp:// redirect
      const result = await WebBrowser.openAuthSessionAsync(
        linkData.url,
        'nexoraproviderapp://stripe'
      );

      // Fetch fresh status after browser session closes
      const updatedStatus = await stripeConnectService.getStatus();
      return {
        success: result.type === 'success' || updatedStatus.onboarded,
        status: updatedStatus,
      };
    } catch (err: any) {
      console.error('Stripe onboarding session error:', err);
      throw err;
    }
  },
};

export default stripeConnectService;
