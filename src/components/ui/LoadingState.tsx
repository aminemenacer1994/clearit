import { StyleSheet, View } from 'react-native';

import { AppText } from '@/components/ui/Text';
import { spacing } from '@/theme';

type LoadingStateProps = {
  message: string;
};

export function LoadingState({ message }: LoadingStateProps) {
  return (
    <View accessibilityLiveRegion="polite" accessibilityLabel={message} style={styles.box}>
      <AppText color="muted">{message}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    minHeight: spacing.touchTarget,
    justifyContent: 'center',
  },
});
