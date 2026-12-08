import { Stack } from 'expo-router';
import { headerOptions } from '../../../constants/styles';

export default function CustomerStack() {
  return (
  <Stack screenOptions={headerOptions}>
    <Stack.Screen name="index" options={{ title: 'Customers' }}/>
  </Stack>
  );
}
