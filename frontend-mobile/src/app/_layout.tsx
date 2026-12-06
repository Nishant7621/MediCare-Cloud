import { Stack } from 'expo-router';

export default function RootLayout() {
  return (
    <Stack
      screenOptions={{
        headerStyle: { backgroundColor: '#0f766e' },
        headerTintColor: '#ffffff',
        headerTitleStyle: { fontWeight: 'bold' }
      }}
    >
      <Stack.Screen name="index" options={{ title: 'MediCare Cloud' }} />
      <Stack.Screen name="login" options={{ title: 'Sign In' }} />
      <Stack.Screen name="register" options={{ title: 'Register' }} />
      <Stack.Screen name="appointments" options={{ title: 'Appointments & Reports' }} />
      <Stack.Screen name="slots" options={{ title: 'Doctor Slots' }} />
    </Stack>
  );
}
