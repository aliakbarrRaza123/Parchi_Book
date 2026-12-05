import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { headerOptions } from '../constants/styles';

export default function RootLayout() {
  return (
    <>
      <StatusBar style="light" />
      <Stack screenOptions={headerOptions}>
        <Stack.Screen name="index" options={{ title: 'Parchi Book' }} />
        <Stack.Screen name="(tabs)" options={{ headerShown: false }} />
      </Stack>
    </>
  );
}
