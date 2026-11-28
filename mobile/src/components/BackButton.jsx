import { useRef } from 'react';
import { Animated, Pressable, StyleSheet, Text, View } from 'react-native';
import { useRouter } from 'expo-router';

import { SolarIcon } from './icons.jsx';
import { tokens } from '../theme/tokens.js';
import { useTheme } from '../theme/useTheme.js';

/**
 * The visual back control for screens without a Stack header.
 *
 * Navigating here often starts with `router.replace()`, so there is frequently
 * no history entry to pop. `useAppBack` asks the router first and falls back to
 * a screen-specific route that is guaranteed not to redirect straight back to
 * the screen the visitor is leaving. Hardware back and iOS swipe are untouched.
 *
 * `BackButton` is the first row above a screen's headline; the icon and label
 * both come from the resolved theme's tokens, and the press is a short scale
 * on the native driver. `fallback` is required so a missing history can never
 * strand someone on a screen with no way out.
 */
export function useAppBack(fallback) {
  const router = useRouter();
  const canBack = router.canGoBack?.() ?? false;
  const goBack = () => (canBack ? router.back() : router.replace(fallback));
  return { canBack, goBack };
}

export default function BackButton({ fallback, label = 'Kembali' }) {
  const { goBack } = useAppBack(fallback);
  const t = tokens(useTheme().resolved);
  const styles = stylesFor(t);
  const scale = useRef(new Animated.Value(1)).current;
  const animate = (toValue) =>
    Animated.timing(scale, { toValue, duration: 120, useNativeDriver: true }).start();

  return (
    <View style={styles.wrap}>
      <Animated.View style={[{ transform: [{ scale }] }, styles.rowWrap]}>
        <Pressable
          onPress={goBack}
          onPressIn={() => animate(0.96)}
          onPressOut={() => animate(1)}
          hitSlop={12}
          accessibilityRole="button"
          accessibilityLabel={label}
        >
          <View style={styles.row}>
            <SolarIcon name="arrow-left" size={20} color={t.ink} />
            <Text style={styles.label}>{label}</Text>
          </View>
        </Pressable>
      </Animated.View>
    </View>
  );
}

export { BackButton };

const stylesFor = (t) =>
  StyleSheet.create({
    // The Stack container above a screen has no background on web, so a
    // transparent wrapper shows the browser's white behind light ink. Paint the
    // full width with the screen's own background, then keep the control left.
    wrap: {
      alignSelf: 'stretch',
      backgroundColor: t.bg,
      // The 16px gutter is the same card token the shell uses horizontally;
      // keeping it on the painted wrapper aligns the control with the page.
      paddingHorizontal: t.spacing.card,
      paddingTop: t.spacing.card,
    },
    // The gap sits inside the painted wrapper: a margin on the wrapper itself
    // would expose the white Stack container behind it on web. A real 44px row
    // (not a cramped inline Text) gives the control a normal tap target.
    rowWrap: { alignSelf: 'flex-start', marginBottom: t.spacing.card },
    row: {
      alignSelf: 'flex-start',
      flexDirection: 'row',
      alignItems: 'center',
      gap: 8,
      minHeight: 44,
      paddingHorizontal: 12,
      paddingVertical: 8,
      borderRadius: t.radius.md,
    },
    label: {
      fontFamily: t.font.display,
      fontSize: 14,
      fontWeight: '500',
      color: t.ink,
    },
  });
