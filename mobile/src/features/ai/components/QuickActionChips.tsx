import { useAppStyles, useThemeColor } from '@/lib/theme-provider';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';

export interface ActionChipItem {
  id: string;
  label: string;
  iconName: keyof typeof Ionicons.glyphMap;
  isPrimary?: boolean;
  onPress: () => void;
}

interface QuickActionChipsProps {
  chips: ActionChipItem[];
}

export const QuickActionChips: React.FC<QuickActionChipsProps> = ({ chips }) => {
  const styles = useAppStyles(baseStyles);
  const themeColor = useThemeColor();

  if (!chips || chips.length === 0) return null;

  return (
    <View style={styles.container}>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
        {chips.map((chip) => {
          if (chip.isPrimary) {
            return (
              <Pressable key={chip.id} style={styles.primaryChipBtn} onPress={chip.onPress}>
                <LinearGradient
                  colors={['#16A34A', '#22C55E']}
                  start={{ x: 0, y: 0 }}
                  end={{ x: 1, y: 0 }}
                  style={styles.primaryGradient}
                >
                  <Ionicons name={chip.iconName} size={15} color={themeColor('#FFFFFF')} />
                  <Text style={styles.primaryChipText}>{chip.label}</Text>
                </LinearGradient>
              </Pressable>
            );
          }

          return (
            <Pressable key={chip.id} style={styles.secondaryChipBtn} onPress={chip.onPress}>
              <Ionicons name={chip.iconName} size={14} color={themeColor('#0060A9')} />
              <Text style={styles.secondaryChipText}>{chip.label}</Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
};

export default QuickActionChips;

const baseStyles = StyleSheet.create({
  container: {
    marginVertical: 8,
    width: '100%',
  },
  scrollContent: {
    paddingHorizontal: 4,
    gap: 8,
  },
  primaryChipBtn: {
    borderRadius: 20,
    overflow: 'hidden',
    shadowColor: '#16A34A',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.15,
    shadowRadius: 4,
    elevation: 2,
  },
  primaryGradient: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    paddingVertical: 8,
    gap: 6,
  },
  primaryChipText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '700',
  },
  secondaryChipBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: '#FFFFFF',
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: 20,
    borderWidth: 1.2,
    borderColor: '#BAE6FD',
    gap: 5,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 1 },
    shadowOpacity: 0.05,
    shadowRadius: 2,
    elevation: 1,
  },
  secondaryChipText: {
    color: '#0369A1',
    fontSize: 12.5,
    fontWeight: '600',
  },
});
