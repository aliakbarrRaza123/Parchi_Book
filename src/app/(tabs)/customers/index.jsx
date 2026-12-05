import { useState } from 'react';
import { Text, View } from 'react-native';
import { Page, Field } from '../../../components/Page';
import AppButton from '../../../components/AppButton';
import CustomerCard from '../../../components/customers/CustomerCard';
import AddCustomerModal from '../../../components/customers/AddCustomerModal';
import { dummyCustomers } from '../../../data/dummyCustomers';
import { styles } from '../../../constants/styles';

export default function Customers() {
  const [search, setSearch] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [message, setMessage] = useState('');
  const visible = dummyCustomers.filter(customer => customer.name.toLowerCase().includes(search.trim().toLowerCase()));
  const total = dummyCustomers.reduce((sum, customer) => sum + customer.balance, 0);
  return (
    <Page>
      <View style={styles.summary}>
        <Text style={styles.label}>Total owed</Text>
        <Text style={styles.balance}>Rs {total.toLocaleString('en-PK')}</Text>
      </View>
      <Field label="Search customers" placeholder="Name or shop name" value={search} onChangeText={setSearch} />
      <AppButton title="+ Add customer" onPress={() => { setMessage(''); setShowForm(true); }} />
      {!!message && <Text style={styles.subtitle}>{message}</Text>}
      {visible.map(customer => <CustomerCard key={customer.id} customer={customer} />)}
      {!visible.length && <Text style={styles.subtitle}>No matching customers.</Text>}
      {showForm && <AddCustomerModal onClose={() => setShowForm(false)} onAdd={name => setMessage(name.trim() + ' previewed. Sample list stays fixed.')} />}
    </Page>
  );
}
