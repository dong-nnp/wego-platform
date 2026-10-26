import { useAppStyles, useThemeColor } from '@/lib/theme-provider';
import { Ionicons } from '@expo/vector-icons';
import { router } from '@/lib/navigation';
import { Pressable, StyleSheet, Text, View } from 'react-native';

import { Colors, FontSize, Spacing } from '@/lib/theme';

interface ProfileScreenHeaderProps {
  title: string;
  actionLabel?: string;
  onAction?: () => void;
}

export function ProfileScreenHeader({ title, actionLabel, onAction }: ProfileScreenHeaderProps) {
  const styles = useAppStyles(baseStyles);
  const themeColor = useThemeColor();

  return (
    <View style={styles.header}>
      <Pressable
        accessibilityLabel="Quay lại"
        accessibilityRole="button"
        hitSlop={10}
        onPress={() => router.back('/(main)/profile')}
        style={styles.backButton}
      >
        <Ionicons name="chevron-back" size={24} color={themeColor(Colors.textPrimary)} />
      </Pressable>
      <Text style={styles.title} numberOfLines={1}>
        {title}
      </Text>
      {actionLabel ? (
        <Pressable accessibilityRole="button" hitSlop={10} onPress={onAction} style={styles.action}>
          <Text style={styles.actionText}>{actionLabel}</Text>
        </Pressable>
      ) : (
        <View style={styles.actionPlaceholder} />
      )}
    </View>
  );
}

const baseStyles = StyleSheet.create({
  header: {
    minHeight: 56,
    paddingHorizontal: Spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: Colors.separator,
    backgroundColor: Colors.white,
  },
  backButton: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  title: {
    minWidth: 0,
    flex: 1,
    textAlign: 'center',
    fontSize: FontSize.md,
    fontWeight: '700',
    color: Colors.textPrimary,
  },
  action: {
    flexShrink: 0,
    minWidth: 40,
    minHeight: 40,
    alignItems: 'flex-end',
    justifyContent: 'center',
  },
  actionPlaceholder: {
    width: 40,
  },
  actionText: {
    fontSize: FontSize.sm,
    fontWeight: '700',
    color: Colors.blue500,
  },
});
