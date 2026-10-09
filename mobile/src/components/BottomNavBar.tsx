import { useAppStyles, useThemeColor } from '@/lib/theme-provider';
import { Ionicons } from '@expo/vector-icons';
import { router } from '@/lib/navigation';
import { StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

interface BottomNavBarProps {
  activeTab?: 'home' | 'search' | 'trip' | 'community' | 'profile';
}

interface TabItemConfig {
  key: 'home' | 'search' | 'trip' | 'community' | 'profile';
  name: keyof typeof Ionicons.glyphMap;
  nameActive: keyof typeof Ionicons.glyphMap;
  label: string;
  route: string;
}

const TABS: TabItemConfig[] = [
  {
    key: 'home',
    name: 'compass-outline',
    nameActive: 'compass',
    label: 'Khám phá',
    route: '/(main)/home',
  },
  {
    key: 'search',
    name: 'search-outline',
    nameActive: 'search',
    label: 'Tìm kiếm',
    route: '/(main)/search',
  },
  {
    key: 'trip',
    name: 'map-outline',
    nameActive: 'map',
    label: 'Chuyến đi',
    route: '/(main)/trip',
  },
  {
    key: 'community',
    name: 'people-outline',
    nameActive: 'people',
    label: 'Cộng đồng',
    route: '/(main)/community',
  },
  {
    key: 'profile',
    name: 'person-outline',
    nameActive: 'person',
    label: 'Cá nhân',
    route: '/(main)/profile',
  },
];

export default function BottomNavBar({ activeTab = 'trip' }: BottomNavBarProps) {
  const styles = useAppStyles(baseStyles);
  const insets = useSafeAreaInsets();
  const themeColor = useThemeColor();

  return (
    <View style={[styles.tabBar, { height: 68 + insets.bottom, paddingBottom: 6 + insets.bottom }]}>
      {TABS.map((tab) => {
        const focused = tab.key === activeTab;
        const iconColor = themeColor(focused ? '#0058A8' : '#94A3B8');

        return (
          <TouchableOpacity
            key={tab.key}
            style={[styles.tabItem, focused && styles.tabItemActive]}
            onPress={() => router.push(tab.route as any)}
            activeOpacity={0.7}
          >
            <Ionicons name={focused ? tab.nameActive : tab.name} size={20} color={iconColor} />
            <Text
              style={[styles.tabLabel, { color: iconColor, fontWeight: focused ? '700' : '500' }]}
              numberOfLines={1}
            >
              {tab.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

const baseStyles = StyleSheet.create({
  tabBar: {
    backgroundColor: '#FFFFFF',
    borderTopWidth: 1,
    borderTopColor: '#F1F5F9',
    height: 68,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
    paddingHorizontal: 8,
    paddingTop: 4,
    paddingBottom: 6,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -2 },
    shadowOpacity: 0.05,
    shadowRadius: 10,
    elevation: 8,
  },
  tabItem: {
    minWidth: 0,
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    width: undefined,
    height: 52,
    gap: 3,
  },
  tabItemActive: {
    backgroundColor: '#DCEBFC',
  },
  tabLabel: {
    fontSize: 10,
    marginTop: 1,
  },
});
