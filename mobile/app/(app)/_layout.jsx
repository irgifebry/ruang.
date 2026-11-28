import { Tabs } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import AppShell from '../../src/components/AppShell.jsx';
import { SolarIcon } from '../../src/components/icons.jsx';
import { tokens } from '../../src/theme/tokens.js';
import { useTheme } from '../../src/theme/useTheme.js';

/**
 * The authenticated tab group: Ringkasan / Transaksi / Riwayat / Pengaturan.
 *
 * `AppShell` is the guard that holds the screens until the session resolves;
 * the tab bar is expo-router's. Screen titles come from the tabs, icons from
 * `solar-paths.js`. The glyph size is pinned at 28 because the default React
 * Navigation size renders too small on a phone; the label styling below is
 * left alone so it stays centred under each icon.
 *
 * The bar's height grows by the device's bottom safe-area inset so the rows
 * stay clear of the home indicator on notched phones; on devices with no inset
 * the 8px floor keeps the label off the bottom edge. The height is the token
 * `mobileBar` plus that inset, never a hardcoded 64.
 */
export default function AppLayout() {
  const t = tokens(useTheme().resolved);
  const { bottom: bottomInset } = useSafeAreaInsets();

  return (
    <AppShell>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarStyle: {
            backgroundColor: t.shell,
            borderTopColor: t.line,
            borderTopWidth: 1,
            height: t.spacing.mobileBar + bottomInset,
            paddingBottom: Math.max(bottomInset, 8),
            paddingTop: 2,
          },
          // The bar itself keeps the 56px token; each item still gets a real
          // 44px hit area inside it (icon + label need 41px, padding fills it).
          tabBarItemStyle: { minHeight: 44 },
          tabBarActiveTintColor: t.accentText,
          tabBarInactiveTintColor: t.muted,
          tabBarLabelStyle: {
            fontFamily: t.font.display,
            fontSize: 11,
            fontWeight: '500',
          },
        }}
      >
        <Tabs.Screen
          name="index"
          options={{
            title: 'Ringkasan',
            tabBarIcon: ({ size, color }) => <SolarIcon name="wallet" size={Math.max(size, 28)} color={color} />,
          }}
        />
        <Tabs.Screen
          name="transactions"
          options={{
            title: 'Transaksi',
            tabBarIcon: ({ size, color }) => <SolarIcon name="tag" size={Math.max(size, 28)} color={color} />,
          }}
        />
        <Tabs.Screen
          name="history"
          options={{
            title: 'Riwayat',
            tabBarIcon: ({ size, color }) => <SolarIcon name="history-3" size={Math.max(size, 28)} color={color} />,
          }}
        />
        <Tabs.Screen
          name="settings"
          options={{
            title: 'Pengaturan',
            tabBarIcon: ({ size, color }) => <SolarIcon name="settings" size={Math.max(size, 28)} color={color} />,
          }}
        />
      </Tabs>
    </AppShell>
  );
}
