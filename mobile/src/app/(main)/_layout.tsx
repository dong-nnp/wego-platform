import { Tabs } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { Colors, FontSize } from '@/lib/theme';

interface TabIconProps {
  emoji: string;
  label: string;
  focused: boolean;
}

function TabIcon({ emoji, label, focused }: TabIconProps) {
  return (
    <View style={[styles.tabItem, focused && styles.tabItemActive]}>
      <Text style={styles.tabEmoji}>{emoji}</Text>
      <Text
        style={[styles.tabLabel, { color: focused ? Colors.blue500 : Colors.blue200 }]}
        numberOfLines={1}
      >
        {label}
      </Text>
    </View>
  );
}

export default function MainLayout() {
  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarStyle: styles.tabBar,
        tabBarShowLabel: false,
        tabBarIconStyle: {
          width: 70,
          height: 60,
        },
      }}
    >
      <Tabs.Screen
        name="home"
        options={{
          tabBarIcon: ({ focused }) => (
            <TabIcon emoji="🧭" label="Khám phá" focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="search"
        options={{
          tabBarIcon: ({ focused }) => (
            <TabIcon emoji="🔍" label="Tìm kiếm" focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="trip"
        options={{
          tabBarIcon: ({ focused }) => (
            <TabIcon emoji="🗺️" label="Chuyến đi" focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="community"
        options={{
          tabBarIcon: ({ focused }) => (
            <TabIcon emoji="👥" label="Cộng đồng" focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          tabBarIcon: ({ focused }) => (
            <TabIcon emoji="👤" label="Cá nhân" focused={focused} />
          ),
        }}
      />
      <Tabs.Screen
        name="chat"
        options={{
          href: null, // Ẩn tab chat cũ khỏi thanh tab bar
        }}
      />
      <Tabs.Screen
        name="place-detail"
        options={{
          href: null, // Hidden from tab bar, accessed via navigation
        }}
      />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  tabBar: {
    backgroundColor: Colors.white,
    borderTopWidth: 0,
    height: 72,
    paddingTop: 8,
    paddingBottom: 8,
    shadowColor: Colors.blue300,
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.1,
    shadowRadius: 16,
    elevation: 12,
  },
  tabItem: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    width: 68,
    height: 56,
  },
  tabItemActive: {
    backgroundColor: Colors.blue50,
  },
  tabEmoji: { fontSize: 20 },
  tabLabel: { fontSize: FontSize.xs - 2, fontWeight: '700', marginTop: 1 },
});
