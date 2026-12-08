import { Tabs } from 'expo-router';
import { Text } from 'react-native';
import { colors, headerOptions } from '../../constants/styles';

export default function TabLayout() {
  return (
    <Tabs screenOptions={{ ...headerOptions, tabBarActiveTintColor: colors.primary }}>
      <Tabs.Screen name="customers" options={{ title: 'Customers', headerShown: false, 
        tabBarIcon: ({ color }) => <Text style={{ color }}>▤</Text> }} />
      <Tabs.Screen name="integrity-check" options={{ title: 'Integrity Check', 
        tabBarIcon: ({ color }) => <Text style={{ color }}>✓</Text> }} />
    </Tabs>
  );
}
