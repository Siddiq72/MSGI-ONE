import React from 'react';
import { View, Text, Image, StyleSheet } from 'react-native';

interface InstitutionalAuthHeaderProps {
  logoSize?: number;
  titleFontSize?: number;
}

/**
 * Centered MSGI institutional crest, title, and network subtitle shared across auth screens.
 */
export function InstitutionalAuthHeader({
  logoSize = 145,
  titleFontSize = 19,
}: InstitutionalAuthHeaderProps) {
  return (
    <View style={styles.container}>
      <Image
        source={require('../../../assets/msgi-logo.jpg')}
        style={{ width: logoSize, height: logoSize }}
        resizeMode="contain"
        accessibilityLabel="Meenakshi Sundararajan Group of Institutions Logo"
      />
      <Text style={[styles.title, { fontSize: titleFontSize }]}>
        Meenakshi Sundararajan Group of Institutions
      </Text>
      <Text style={styles.subtitle}>Official Alumni & Campus Network</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    alignItems: 'center',
  },
  title: {
    color: '#081B3E',
    fontWeight: '700',
    textAlign: 'center',
    marginTop: 10,
    lineHeight: 25,
    letterSpacing: -0.2,
  },
  subtitle: {
    color: '#9A7228',
    fontSize: 13,
    fontWeight: '600',
    textAlign: 'center',
    marginTop: 4,
    lineHeight: 18,
  },
});
