import { useState } from 'react';
import { Stack, useLocalSearchParams } from 'expo-router';
import { Image, Modal, SafeAreaView, Text, View } from 'react-native';
import { Page } from '../../../components/Page';
import AppButton from '../../../components/AppButton';
import Parchi from '../../../components/Parchi';
import { dummyCustomers } from '../../../data/dummyCustomers';
import { entries, rupees } from '../../../data/entries';
import { styles } from '../../../constants/styles';

export default function EntryDetail() {
  const { id } = useLocalSearchParams();
  const entry = entries.find(item => item.id === id);
  const [fullPhoto, setFullPhoto] = useState(false);
  const [receipt, setReceipt] = useState(false);
  if (!entry) return <Page><Text>Entry unavailable.</Text></Page>;
  const customer = dummyCustomers.find(item => item.id === entry.customerId);
  const balance = entries.slice(0, entries.indexOf(entry) + 1)
    .filter(item => item.customerId === customer.id)
    .reduce((sum, item) => sum + (item.type === 'Goods' ? item.amount : -item.amount), 0);
  return (
    <Page>
      <Stack.Screen options={{ title: 'Entry detail' }} />
      <Text style={styles.title}>{entry.type} · {rupees(entry.amount)}</Text>
      <View style={styles.card}>
        <Text style={styles.name}>{customer.name}</Text>
        <Text>Entry #{id} · {entry.date}</Text>
        <Text>Due date: {entry.due}</Text>
        <Text>{entry.note}</Text>
        <Text style={styles.label}>Balance after entry: {rupees(balance)}</Text>
      </View>
      <Parchi source={entry.photo} />
      <AppButton title="View full parchi" variant="outline" onPress={() => setFullPhoto(true)} />
      <View style={styles.card}>
        <Text style={styles.label}>Sample hash references</Text>
        <Text>Previous: {entry.previous}</Text><Text>This entry: {entry.hash}</Text>
      </View>
      <AppButton title={receipt ? 'Hide receipt' : 'Send receipt (preview)'} onPress={() => setReceipt(!receipt)} />
      {receipt && <View style={styles.card}><Text style={styles.label}>WhatsApp receipt preview</Text>
        <Text>{customer.name} · {entry.date}{'\n'}{entry.type}: {rupees(entry.amount)}{'\n'}Balance: {rupees(balance)}{'\n'}Due: {entry.due}{'\n'}Reference: {entry.hash}</Text></View>}
      <Modal visible={fullPhoto} onRequestClose={() => setFullPhoto(false)}>
        <SafeAreaView style={{ flex: 1 }}>
          <View style={{ flex: 1, padding: 16, gap: 16 }}>
            <View style={{ flex: 1 }}>
              <Image
                source={entry.photo}
                resizeMode="contain"
                accessibilityLabel="Full parchi"
                style={{ width: '100%', height: '100%' }}
              />
            </View>
            <AppButton title="Close photo" onPress={() => setFullPhoto(false)} />
          </View>
        </SafeAreaView>
      </Modal>
    </Page>
  );
}
