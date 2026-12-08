import { useState } from 'react';
import { useRouter } from 'expo-router';
import { Text, View } from 'react-native';
import AppButton from '../components/AppButton';
import { Page, Field } from '../components/Page';
import { styles } from '../constants/styles';

export default function SignIn() {
  const [register, setRegister] = useState(false);
  const router = useRouter();
  return (
    <Page>
      <Text style={styles.title}>{register ? 'Create account' : 'Sign in'}</Text>
      <Text style={styles.subtitle}>Explore the sample ledger. You can leave these fields empty.</Text>
      <View key={String(register)} style={styles.card}>
        {register && <Field label="Name" />}
        <Field label="Email" keyboardType="email-address" autoCapitalize="none" />
        <Field label="Password" secureTextEntry />
        <AppButton title={register ? 'Create demo account' : 'Sign in to demo'} onPress={() => router.replace('/customers')} />
      </View>
      <AppButton title={register ? 'Back to sign in' : 'Create an account'} variant="outline" 
        onPress={() => setRegister(!register)} />
    </Page>
  );
}
