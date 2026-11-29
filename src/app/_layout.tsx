import React, { useEffect } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import { View, ActivityIndicator, StyleSheet } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import * as SplashScreen from 'expo-splash-screen';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { NotificationProvider } from '@/context/NotificationContext';
import { BrandColors, Colors } from '@/constants/theme';

// Prevent splash screen auto hide
SplashScreen.preventAutoHideAsync().catch(() => {});

function RootLayoutNav() {
  const { session, profile, loading } = useAuth();
  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (loading) return;

    const segs = segments as unknown as string[];
    const inAuthGroup = segs[0] === '(auth)';
    const onVerificationPending = inAuthGroup && segs[1] === 'verification-pending';

    // 1. Not logged in -> route to (auth)/login
    if (!session) {
      if (!inAuthGroup || onVerificationPending) {
        router.replace('/(auth)/login');
      }
      return;
    }

    // 2. Logged in as alumni with verification_status pending or rejected
    const isAlumni = profile?.role === 'alumni';
    const isPendingOrRejected =
      profile?.verification_status === 'pending' ||
      profile?.verification_status === 'rejected';

    if (isAlumni && isPendingOrRejected) {
      if (!onVerificationPending) {
        router.replace('/(auth)/verification-pending');
      }
      return;
    }

    // 3. Logged in as student, admin, faculty, or verified alumni -> route to tabs
    if (inAuthGroup) {
      router.replace('/(tabs)');
    }
  }, [session, profile, loading, segments, router]);

  useEffect(() => {
    if (!loading) {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [loading]);

  if (loading) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={BrandColors.primary} />
      </View>
    );
  }

  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="(auth)" options={{ headerShown: false }} />
      <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      <Stack.Screen name="admin/index" options={{ headerShown: false }} />
      <Stack.Screen name="profile/[id]" options={{ headerShown: false }} />
      <Stack.Screen name="chat/[id]" options={{ headerShown: false }} />
      <Stack.Screen name="opportunity/[id]" options={{ headerShown: false }} />
      <Stack.Screen name="opportunity/create" options={{ headerShown: false }} />
      <Stack.Screen name="feed/create" options={{ headerShown: false }} />
      <Stack.Screen name="feed/[id]" options={{ headerShown: false }} />
      <Stack.Screen name="notifications" options={{ headerShown: false }} />
      <Stack.Screen name="directory/district" options={{ headerShown: false }} />
    </Stack>
  );
}

export default function RootLayout() {
  return (
    <SafeAreaProvider>
      <AuthProvider>
        <NotificationProvider>
          <RootLayoutNav />
        </NotificationProvider>
      </AuthProvider>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: Colors.light.background,
  },
});
