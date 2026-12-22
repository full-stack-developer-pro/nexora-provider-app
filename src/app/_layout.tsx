import React, { useState, useEffect } from 'react';
import { StatusBar as RNStatusBar, Platform, View } from 'react-native';
import { Stack, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import * as Notifications from 'expo-notifications';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { AuthProvider } from '@/context/AuthContext';
import { SystemSettingsProvider } from '@/context/SystemSettingsContext';
import { NexoraColors } from '@/constants/theme';
import { NexoraSplashScreen } from '@/components/common/NexoraSplashScreen';
import { MaintenanceOverlay } from '@/components/common/MaintenanceOverlay';
import notificationService from '@/services/notificationService';

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowAlert: true,
    shouldPlaySound: true,
    shouldSetBadge: true,
    shouldShowBanner: true,
    shouldShowList: true,
  }),
});

SplashScreen.preventAutoHideAsync().catch(() => {});

export const unstable_settings = {
  initialRouteName: 'index',
};

export default function RootLayout() {
  const router = useRouter();
  const [isMounted, setIsMounted] = useState(false);
  const [showSplash, setShowSplash] = useState(true);

  useEffect(() => {
    setIsMounted(true);
    if (Platform.OS === 'android') {
      (RNStatusBar as any).setTranslucent?.(false);
      (RNStatusBar as any).setBackgroundColor?.(NexoraColors.midnightDark);
    }
    // Hide native OS splash screen once React tree is mounted
    const hideNativeSplash = async () => {
      try {
        await SplashScreen.hideAsync();
      } catch {
        // Ignore
      }
    };
    hideNativeSplash();

    const syncPushToken = async () => {
      try {
        const token = await AsyncStorage.getItem('nexora_provider_token');
        if (token) {
          await notificationService.registerDeviceForPushNotifications();
        }
      } catch {
        // Ignore
      }
    };
    syncPushToken();

    const responseSub = Notifications.addNotificationResponseReceivedListener((response) => {
      const data: any = response?.notification?.request?.content?.data || {};
      if (data.screen === 'chat' && data.conversationId) {
        router.push(`/chat/${data.conversationId}` as any);
      } else if (data.screen === 'orders') {
        router.push('/(tabs)/orders' as any);
      } else if (data.screen === 'dispatches' || data.screen === 'bookings') {
        router.push('/(tabs)' as any);
      } else if (data.screen === 'disputes') {
        router.push('/(tabs)/disputes' as any);
      } else {
        router.push('/(tabs)/notifications' as any);
      }
    });

    return () => {
      responseSub.remove();
    };
  }, [router]);

  return (
    <SafeAreaProvider>
      <SystemSettingsProvider>
        <AuthProvider>
          <StatusBar style="light" />
          <View style={{ flex: 1, backgroundColor: NexoraColors.midnightDark }}>
            <Stack
              screenOptions={{
                headerShown: false,
                contentStyle: { backgroundColor: NexoraColors.canvas },
                animation: 'slide_from_right',
              }}
            >
              <Stack.Screen name="index" />
              <Stack.Screen name="(auth)" options={{ headerShown: false }} />
              <Stack.Screen name="onboarding" options={{ headerShown: false }} />
              <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
              <Stack.Screen name="service/[id]" options={{ headerShown: false }} />
              <Stack.Screen name="product/[id]" options={{ headerShown: false }} />
              <Stack.Screen name="chat/[id]" options={{ headerShown: false }} />
            </Stack>

            {isMounted && showSplash && (
              <NexoraSplashScreen onFinish={() => setShowSplash(false)} />
            )}

            <MaintenanceOverlay />
          </View>
        </AuthProvider>
      </SystemSettingsProvider>
    </SafeAreaProvider>
  );
}
