import { Tabs } from 'expo-router';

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
 */
export default function AppLayout() {
  const t = tokens(useTheme().resolved);

  return (
    <AppShell>
      <Tabs
        screenOptions={{
          headerShown: false,
          tabBarStyle: {
            backgroundColor: t.shell,
            borderTopColor: t.line,
            borderTopWidth: 1,
            height: 64,
            paddingBottom: 8,
            paddingTop: 6,
          },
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
