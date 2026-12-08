import { ScrollView, Text, TextInput, View } from 'react-native';
import { styles } from '../constants/styles';

export function Page({ children }) {
  return (
    <ScrollView style={styles.screen} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
      {children}
    </ScrollView>
  );
}

export function Field({ label, ...props }) {
  return (
    <View style={{ gap: 5 }}>
      <Text style={styles.label}>{label}</Text>
      <TextInput accessibilityLabel={label} style={styles.input} {...props} />
    </View>
  );
}
