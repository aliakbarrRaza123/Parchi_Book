import { useState } from 'react';
import { Text, View } from 'react-native';
import { Page } from '../../components/Page';
import AppButton from '../../components/AppButton';
import { styles } from '../../constants/styles';

export default function IntegrityCheck() {
  const [scenario, setScenario] = useState('Intact');
  const [result, setResult] = useState('');
  return (
    <Page>
      <Text style={styles.title}>Ledger integrity</Text>
      <Text style={styles.subtitle}>Choose a sample outcome to preview the chain check.</Text>
      <View style={styles.rowWrap}>
        {['Intact', 'Broken'].map(label => <AppButton key={label} title={label} variant={scenario === label ? 'primary' : 'outline'} onPress={() => { setScenario(label); setResult(''); }} />)}
      </View>
      <AppButton title="Check chain" onPress={() => setResult(scenario)} />
      {!!result && <View style={styles.card}>
        <Text style={[styles.name, { color: result === 'Intact' ? '#14633b' : '#a12626' }]}>
          {result === 'Intact' ? 'Chain intact' : 'Broken at entry #102'}
        </Text>
        <Text>{result === 'Intact' ? 'All three sample entries match their expected links.' : 'In this example, the previous hash on Ahmed Traders’ payment differs from the expected a91c.'}</Text>
        {result === 'Broken' && <AppButton title="Open entry #102" variant="outline" href={{ pathname: '/customers/entry-detail', params: { id: '102' } }} />}
      </View>}
    </Page>
  );
}
