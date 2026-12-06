import { Stack, useLocalSearchParams } from 'expo-router';
import { Text, View } from 'react-native';
import { Page } from '../../../components/Page';
import AppButton from '../../../components/AppButton';
import { dummyCustomers } from '../../../data/dummyCustomers';
import { entries, rupees } from '../../../data/entries';
import { styles } from '../../../constants/styles';

export default function Ledger() {
  const { id } = useLocalSearchParams();
  const customer = dummyCustomers.find(item => item.id === id);
  const ledger = entries.filter(item => item.customerId === id);
  return (
    <Page>
      <Stack.Screen options={{ title: 'Customer ledger' }} />
      {customer ? <>
        <Text style={styles.title}>{customer.name}</Text>
        <Text style={styles.subtitle}>Shop {customer.shopNo} · {customer.phone}</Text>
        <View style={styles.summary}>
          <Text style={styles.label}>Current balance</Text>
          <Text style={styles.balance}>{rupees(customer.balance)}</Text>
        </View>
        <AppButton title="+ Add entry" href={{ pathname: '/customers/add-entry', params: { customerId: id } }} />
        <Text style={styles.name}>Ledger entries</Text>
        {ledger.map(item => (
          <View key={item.id} style={styles.card}>
            <Text style={styles.name}>{item.type} · {rupees(item.amount)}</Text>
            <Text style={styles.subtitle}>{item.date} · #{item.id}</Text>
            <Text>{item.note}</Text>
            <AppButton title="View entry" variant="outline" href={{ pathname: '/customers/entry-detail', params: { id: item.id } }} />
          </View>
        ))}
        {!ledger.length && <Text style={styles.subtitle}>No entries for this customer yet.</Text>}
      </> : <Text>Customer unavailable.</Text>}
    </Page>
  );
}
