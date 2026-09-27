import { Tabs } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { FontSize } from '@/lib/theme';

interface TabIconProps {
  name: keyof typeof Ionicons.glyphMap;
  nameActive: keyof typeof Ionicons.glyphMap;
  label: string;
  focused: boolean;
}

function TabIcon({ name, nameActive, label, focused }: TabIconProps) {
  const iconColor = focused ? '#0060A9' : '#414751';
  return (
    <View style={[styles.tabItem, focused && styles.tabItemActive]}>
      <Ionicons
        name={focused ? nameActive : name}
        size={22}
        color={iconColor}
      />
      <Text
        style={[
          styles.tabLabel,
          { color: iconColor, fontWeight: focused ? '700' : '500' },
        ]}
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
        name="home/index"
        options={{
          tabBarIcon: ({ focused }) => (
            <TabIcon
              name="compass-outline"
              nameActive="compass"
              label="Khám phá"
              focused={focused}
            />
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
          tabBarIcon: ({ focused }) => (
            <TabIcon
              name="search-outline"
              nameActive="search"
              label="Tìm kiếm"
              focused={focused}
            />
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
          tabBarIcon: ({ focused }) => (
            <TabIcon
              name="map-outline"
              nameActive="map"
              label="Chuyến đi"
              focused={focused}
            />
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
          tabBarIcon: ({ focused }) => (
            <TabIcon
              name="people-outline"
              nameActive="people"
              label="Cộng đồng"
              focused={focused}
            />
          ),
        }}
      />
      <Tabs.Screen
        name="community/data"
        options={{
          href: null,
        }}
      />

      <Tabs.Screen
        name="profile"
        options={{
          tabBarIcon: ({ focused }) => (
            <TabIcon
              name="person-outline"
              nameActive="person"
              label="Cá nhân"
              focused={focused}
            />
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

const styles = StyleSheet.create({
  tabBar: {
    backgroundColor: '#F8F9FF',
    borderTopWidth: 0,
    height: 76,
    paddingTop: 8,
    paddingBottom: 8,
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -10 },
    shadowOpacity: 0.1,
    shadowRadius: 13,
    elevation: 8,
  },
  tabItem: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    width: 68,
    height: 56,
    gap: 3,
  },
  tabItemActive: {
    backgroundColor: '#C2DAFF',
  },
  tabLabel: {
    fontSize: FontSize.xs - 2,
    marginTop: 1,
  },
});
