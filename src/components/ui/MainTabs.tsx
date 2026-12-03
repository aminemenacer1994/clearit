import { router, usePathname } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/Text';
import { spacing, useTheme } from '@/theme';

const tabs = [
  { href: '/', label: 'Home' },
  { href: '/capture', label: 'Capture' },
  { href: '/library', label: 'Library' },
] as const;

export function MainTabs() {
  const pathname = usePathname();
  const { colors } = useTheme();

  return (
    <View
      accessibilityRole="tablist"
      style={[styles.bar, { borderTopColor: colors.border, backgroundColor: colors.background }]}>
      {tabs.map((tab) => {
        const selected = tab.href === '/' ? pathname === '/' : pathname.startsWith(tab.href);
        return (
          <Pressable
            key={tab.href}
            accessibilityRole="tab"
            accessibilityLabel={tab.label}
            accessibilityState={{ selected }}
            onPress={() => {
              if (!selected) {
                router.navigate(tab.href);
              }
            }}
            style={styles.tab}>
            <AppText variant={selected ? 'label' : 'caption'} color={selected ? 'primary' : 'muted'}>
              {tab.label}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    borderTopWidth: StyleSheet.hairlineWidth,
    marginHorizontal: -spacing.screen,
  },
  tab: {
    flex: 1,
    minHeight: spacing.touchTarget,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
  },
});
