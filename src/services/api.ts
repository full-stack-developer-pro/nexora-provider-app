import axios from 'axios';
import AsyncStorage from '@react-native-async-storage/async-storage';

// Live Render production backend or local network override via EXPO_PUBLIC_API_URL
export const API_BASE_URL =
  process.env.EXPO_PUBLIC_API_URL || 'https://nexora-backend-16q8.onrender.com/api';

export const apiClient = axios.create({
  baseURL: API_BASE_URL,
  timeout: 60000,
  headers: {
    'Content-Type': 'application/json',
    Accept: 'application/json',
  },
});

// Automatically inject JWT token from AsyncStorage
apiClient.interceptors.request.use(
  async (config) => {
    try {
      const token = await AsyncStorage.getItem('nexora_provider_token');
      if (token && config.headers) {
        config.headers.Authorization = `Bearer ${token}`;
      }
    } catch {
      // Ignore token read error
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Response interceptor to unwrap data and handle unauthorized
apiClient.interceptors.response.use(
  (response) => response.data,
  async (error) => {
    if (error.response?.status === 401) {
      await AsyncStorage.removeItem('nexora_provider_token');
      await AsyncStorage.removeItem('nexora_provider_profile');
    }
    const message =
      error.response?.data?.message ||
      error.message ||
      'An unexpected network error occurred';
    const err = new Error(message) as Error & { status?: number; data?: any };
    err.status = error.response?.status;
    err.data = error.response?.data;
    return Promise.reject(err);
  }
);

export default apiClient;
