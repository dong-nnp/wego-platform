import { Ionicons } from '@expo/vector-icons';
import { router } from '@/lib/navigation';
import { useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Switch, Text, View } from 'react-native';

import { BorderRadius, Colors, FontSize, Shadow, Spacing } from '@/lib/theme';
import { clearAuth } from '@/lib/storage';
import { profile, settingsGroups } from '../data';

export function ProfileSettings() {
  const [darkMode, setDarkMode] = useState(false);

  const handleItemPress = async (id: string) => {
    if (id === 'edit-profile') {
      router.push('/(main)/profile/edit' as never);
      return;
    }
    if (id === 'notifications') {
      router.push('/(main)/notifications' as never);
      return;
    }
    if (id === 'logout') {
      await clearAuth();
      router.replace('/(auth)/login' as never);
    }
  };

  return (
    <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
      <View style={styles.hero}>
        <View style={styles.avatarWrap}>
          <Image source={profile.settingsAvatar} style={styles.avatar} />
          <Pressable
            accessibilityLabel="Chỉnh sửa hồ sơ"
            accessibilityRole="button"
            onPress={() => router.push('/(main)/profile/edit' as never)}
            style={styles.editButton}
          >
            <Ionicons name="pencil" size={14} color={Colors.white} />
          </Pressable>
        </View>
        <Text style={styles.name}>{profile.fullName}</Text>
        <Text style={styles.email}>{profile.email}</Text>
      </View>

      {settingsGroups.map((group) => (
        <View key={group.title} style={styles.group}>
          <Text style={styles.groupTitle}>{group.title}</Text>
          <View style={styles.card}>
            {group.items.map((item, index) => (
              <View key={item.id}>
                <Pressable
                  accessibilityRole="button"
                  disabled={item.hasSwitch}
                  onPress={() => void handleItemPress(item.id)}
                  style={styles.row}
                >
                  <View style={styles.rowLeft}>
                    <View style={[styles.iconWrap, { backgroundColor: item.iconBackground }]}>
                      <Image source={item.icon} style={styles.icon} resizeMode="contain" />
                    </View>
                    <Text style={[styles.label, item.variant === 'danger' && styles.dangerLabel]}>{item.label}</Text>
                  </View>
                  {item.hasSwitch ? (
                    <Switch
                      accessibilityLabel="Chế độ tối"
                      onValueChange={setDarkMode}
                      trackColor={{ false: '#C1C7D3', true: Colors.blue400 }}
                      thumbColor={Colors.white}
                      value={darkMode}
                    />
                  ) : (
                    <View style={styles.rowRight}>
                      {item.value && <Text style={styles.value}>{item.value}</Text>}
                      {item.variant !== 'danger' && (
                        <Ionicons name="chevron-forward" size={18} color={Colors.textMuted} />
                      )}
                    </View>
                  )}
                </Pressable>
                {index < group.items.length - 1 && <View style={styles.divider} />}
              </View>
            ))}
          </View>
        </View>
      ))}

      <View style={styles.footer}>
        <Text style={styles.footerText}>Phiên bản 2.4.0 (Build 108)</Text>
        <Text style={styles.footerText}>© 2024 WEGO Travel Co.</Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: Spacing.lg, paddingBottom: Spacing.xxl, gap: Spacing.lg },
  hero: { alignItems: 'center', paddingVertical: Spacing.sm },
  avatarWrap: { width: 104, height: 104 },
  avatar: { width: 96, height: 96, borderRadius: 48, borderWidth: 4, borderColor: Colors.white, ...Shadow.card },
  editButton: {
    position: 'absolute',
    right: 2,
    bottom: 6,
    width: 30,
    height: 30,
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderColor: Colors.white,
    backgroundColor: Colors.blue600,
  },
  name: { marginTop: Spacing.sm, fontSize: FontSize.lg, fontWeight: '700', color: Colors.textPrimary },
  email: { marginTop: 3, fontSize: FontSize.sm, color: Colors.textMuted },
  group: { gap: Spacing.sm },
  groupTitle: { paddingLeft: Spacing.sm, fontSize: FontSize.xs, fontWeight: '700', color: Colors.textMuted },
  card: { overflow: 'hidden', borderRadius: BorderRadius.md, backgroundColor: Colors.white, ...Shadow.card },
  row: { minHeight: 64, paddingHorizontal: Spacing.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  rowLeft: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: Spacing.md },
  iconWrap: { width: 34, height: 34, borderRadius: BorderRadius.sm, alignItems: 'center', justifyContent: 'center' },
  icon: { width: 20, height: 20 },
  label: { flex: 1, fontSize: FontSize.base, color: Colors.textPrimary },
  dangerLabel: { color: Colors.error },
  rowRight: { flexDirection: 'row', alignItems: 'center', gap: Spacing.sm },
  value: { fontSize: FontSize.sm, color: Colors.textMuted },
  divider: { height: StyleSheet.hairlineWidth, marginLeft: 66, backgroundColor: Colors.separator },
  footer: { alignItems: 'center', paddingTop: Spacing.sm, gap: 4 },
  footerText: { fontSize: FontSize.xs, color: Colors.textMuted },
});
