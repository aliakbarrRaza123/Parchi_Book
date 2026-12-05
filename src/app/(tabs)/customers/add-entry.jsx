import { useState } from 'react';
import { Stack, useLocalSearchParams } from 'expo-router';
import { Text, View } from 'react-native';
import { Page, Field } from '../../../components/Page';
import AppButton from '../../../components/AppButton';
import Parchi from '../../../components/Parchi';
import { styles } from '../../../constants/styles';
import { dummyCustomers } from '../../../data/dummyCustomers';

export default function AddEntry() {
  const { customerId } = useLocalSearchParams();
  const customer = dummyCustomers.find(item => item.id === customerId);
  const [type, setType] = useState('Goods');
  const [photo, setPhoto] = useState(false);
  const [amount, setAmount] = useState('1000');
  const [preview, setPreview] = useState('');
  return (
    <Page>
      <Stack.Screen options={{ title: 'Add entry' }} />
      <Text style={styles.title}>{customer?.name || 'Sample customer'}</Text>
      <View style={styles.rowWrap}>
        {['Goods', 'Payment'].map(label => <AppButton key={label} title={label} variant={type === label ? 'primary' : 'outline'} onPress={() => { setType(label); setPreview(''); }} />)}
      </View>
      <Field label="Amount (Rs)" keyboardType="number-pad" value={amount} onChangeText={value => { setAmount(value); setPreview(''); }} />
      <Field label="Entry date" defaultValue="2026-12-05" />
      {type === 'Goods' && <Field label="Due date" defaultValue="2026-12-12" />}
      <Field label="Note" multiline placeholder="e.g. One carton of tea" />
      <AppButton title={photo ? 'Remove sample photo' : 'Take photo (sample)'} variant="outline" onPress={() => setPhoto(!photo)} />
      {photo && <Parchi source={require('../../../../assets/parchis/sample.png')} />}
      <AppButton title="Preview entry" onPress={() => setPreview(/^\d+$/.test(amount) && Number(amount) > 0 ? type + ' · Rs ' + amount + ' (preview only)' : 'Enter a positive whole amount.')} />
      {!!preview && <Text style={styles.label}>{preview}</Text>}
    </Page>
  );
}
