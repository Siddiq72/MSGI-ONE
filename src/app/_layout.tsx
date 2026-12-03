import React, { useEffect, useState, useCallback } from 'react';
import { Stack, useRouter, useSegments } from 'expo-router';
import {
  View,
  StyleSheet,
  Animated,
  Easing,
  Image,
} from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { AuthProvider, useAuth } from '@/context/AuthContext';
import { NotificationProvider } from '@/context/NotificationContext';
import { Colors } from '@/constants/theme';

// Exact sampled maroon background hex from assets/splash-icon.png
const SPLASH_BACKGROUND_COLOR = '#60012B';

// Prevent splash screen auto hide at module scope
SplashScreen.preventAutoHideAsync().catch(() => {});

interface AnimatedSplashOverlayProps {
  isReady: boolean;
  onAnimationComplete: () => void;
}

function AnimatedSplashOverlay({ isReady, onAnimationComplete }: AnimatedSplashOverlayProps) {
  const [scaleAnim] = useState(() => new Animated.Value(0.94));
  const [opacityAnim] = useState(() => new Animated.Value(1));
  const [isExiting, setIsExiting] = useState(false);
  const [animationStarted, setAnimationStarted] = useState(false);

  const handleLayout = useCallback(() => {
    // Seamless handoff: dismiss native OS splash once the animated overlay has rendered
    SplashScreen.hideAsync().catch(() => {});
  }, []);

  useEffect(() => {
    if (!isReady || animationStarted) return;
    setAnimationStarted(true);

    // Sequence:
    // 1. Entrance pulse/settle: subtle spring/cubic scale from 0.94 to 1.0 (~350ms)
    // 2. Brief hold (~450ms) so the gold monogram and "MSGI ONE" wordmark register cleanly
    // 3. Exit reveal (Instagram/WhatsApp style): parallel fade 1 -> 0 & scale 1.0 -> 1.06 (~380ms)
    Animated.sequence([
      Animated.timing(scaleAnim, {
        toValue: 1.0,
        duration: 350,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.delay(450),
    ]).start(() => {
      setIsExiting(true);
      Animated.parallel([
        Animated.timing(opacityAnim, {
          toValue: 0,
          duration: 380,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(scaleAnim, {
          toValue: 1.06,
          duration: 380,
          easing: Easing.out(Easing.cubic),
          useNativeDriver: true,
        }),
      ]).start(() => {
        onAnimationComplete();
      });
    });
  }, [isReady, animationStarted, onAnimationComplete, scaleAnim, opacityAnim]);

  return (
    <Animated.View
      onLayout={handleLayout}
      pointerEvents={isExiting ? 'none' : 'auto'}
      style={[
        styles.splashOverlay,
        {
          opacity: opacityAnim,
          transform: [{ scale: scaleAnim }],
        },
      ]}
    >
      <Image
        source={require('../../assets/splash-icon.png')}
        style={styles.splashImage}
        resizeMode="contain"
      />
    </Animated.View>
  );
}

function RootLayoutNav() {
  const { session, user, profile, loading } = useAuth();
  const segments = useSegments();
  const router = useRouter();
  const [showSplash, setShowSplash] = useState(true);

  const segs = segments as unknown as string[];
  const inAuthGroup = segs[0] === '(auth)';
  const onRoleDetails = inAuthGroup && segs[1] === 'role-details';
  const onVerificationPending = inAuthGroup && segs[1] === 'verification-pending';

  useEffect(() => {
    if (loading) return;

    // 1. Not logged in -> route to (auth)/welcome (allowing welcome -> signup / login)
    if (!session) {
      if (!inAuthGroup || onVerificationPending || onRoleDetails) {
        router.replace('/(auth)/welcome');
      }
      return;
    }

    // 2. Newly registered or incomplete profile -> route to (auth)/role-details
    const isAdmin = profile?.role === 'admin';
    const hasCompletedAddress = Boolean(
      profile?.address?.trim() ||
        profile?.current_address?.trim() ||
        (typeof user?.user_metadata?.current_address === 'string' &&
          user.user_metadata.current_address.trim())
    );
    const needsRoleDetails = !isAdmin && (!profile?.role || !hasCompletedAddress);

    if (needsRoleDetails) {
      if (!onRoleDetails) {
        router.replace('/(auth)/role-details');
      }
      return;
    }

    // 3. Completed role-details -> route straight to tabs
    if (inAuthGroup) {
      router.replace('/(tabs)');
    }
  }, [
    session,
    user,
    profile,
    loading,
    inAuthGroup,
    onRoleDetails,
    onVerificationPending,
    router,
  ]);

  return (
    <View style={styles.rootContainer}>
      <StatusBar style={showSplash ? 'light' : 'dark'} />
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

      {showSplash && (
        <AnimatedSplashOverlay
          isReady={!loading}
          onAnimationComplete={() => setShowSplash(false)}
        />
      )}
    </View>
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
  rootContainer: {
    flex: 1,
    backgroundColor: Colors.light.background,
  },
  splashOverlay: {
    ...StyleSheet.absoluteFill,
    zIndex: 9999,
    backgroundColor: SPLASH_BACKGROUND_COLOR,
    alignItems: 'center',
    justifyContent: 'center',
  },
  splashImage: {
    width: '100%',
    height: '100%',
  },
});
