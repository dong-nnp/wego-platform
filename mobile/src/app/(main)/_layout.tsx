import { useAppStyles } from '@/lib/theme-provider';
import { Tabs, usePathname } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

interface TabIconProps {
  name: keyof typeof Ionicons.glyphMap;
  nameActive: keyof typeof Ionicons.glyphMap;
  focused: boolean;
}

function TabIcon({ name, nameActive, focused }: TabIconProps) {
  return (
    <Ionicons
      name={focused ? nameActive : name}
      size={22}
      color={focused ? '#0060A9' : '#94A3B8'}
    />
  );
}

export default function MainLayout() {
  const insets = useSafeAreaInsets();
  const styles = useAppStyles(baseStyles);
  const pathname = usePathname();
  const showTabBar = ['/home', '/search', '/trip', '/community', '/profile', '/notifications'].includes(
    pathname,
  );

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: [
          styles.tabBar,
          { height: 80 + insets.bottom, paddingBottom: insets.bottom + 8 },
          !showTabBar && { display: 'none' },
        ],
        tabBarShowLabel: true,
        tabBarLabelPosition: 'below-icon',
        tabBarActiveTintColor: '#0060A9',
        tabBarInactiveTintColor: '#94A3B8',
        tabBarLabelStyle: styles.tabLabel,
        tabBarItemStyle: styles.tabItem,
        tabBarButton: ({
          onPress,
          onLongPress,
          children,
          style,
          accessibilityLabel,
          testID,
          'aria-selected': selected,
        }) => (
          <Pressable
            onPress={onPress}
            onLongPress={onLongPress}
            accessibilityRole="tab"
            accessibilityLabel={accessibilityLabel}
            accessibilityState={{ selected }}
            testID={testID}
            style={[style, styles.tabButton, selected && styles.tabItemActive]}
          >
            {children}
          </Pressable>
        ),
      }}
    >
      <Tabs.Screen
        name="home/index"
        options={{
          title: 'Khám phá',
          tabBarIcon: ({ focused }) => (
            <TabIcon name="compass-outline" nameActive="compass" focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="home/data"
        options={{
          href: null,
        }}
      />

      <Tabs.Screen
        name="search/index"
        options={{
          title: 'Tìm kiếm',
          tabBarIcon: ({ focused }) => (
            <TabIcon name="search-outline" nameActive="search" focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="search/data"
        options={{
          href: null,
        }}
      />

      <Tabs.Screen
        name="trip/index"
        options={{
          title: 'Chuyến đi',
          tabBarIcon: ({ focused }) => (
            <TabIcon name="map-outline" nameActive="map" focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="trip/data"
        options={{
          href: null,
        }}
      />

      <Tabs.Screen
        name="community/index"
        options={{
          title: 'Cộng đồng',
          tabBarIcon: ({ focused }) => (
            <TabIcon name="people-outline" nameActive="people" focused={focused} />
          ),
        }}
      />

      <Tabs.Screen
        name="profile"
        options={{
          title: 'Cá nhân',
          tabBarIcon: ({ focused }) => (
            <TabIcon name="person-outline" nameActive="person" focused={focused} />
          ),
        }}
      />

      <Tabs.Screen
        name="notifications/index"
        options={{
          href: null,
        }}
      />
      <Tabs.Screen
        name="notifications/data"
        options={{
          href: null,
        }}
      />
    </Tabs>
  );
}

const baseStyles = StyleSheet.create({
  tabBar: {
    backgroundColor: '#F8F9FF',
    borderTopWidth: 0,
    paddingTop: 8,
    paddingHorizontal: 4,
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -10 },
    shadowOpacity: 0.1,
    shadowRadius: 13,
    elevation: 8,
  },
  tabItem: {
    minWidth: 0,
    marginHorizontal: 2,
  },
  tabButton: {
    borderRadius: 12,
    paddingVertical: 5,
  },
  tabItemActive: {
    backgroundColor: '#C2DAFF',
  },
  tabLabel: {
    fontSize: 10,
    lineHeight: 16,
    fontWeight: '600',
  },
});
