// Ordered oldest first. Hashes are illustrative strings for the UI.
export const entries = [
  { id: '101', customerId: '1', type: 'Goods', amount: 6000, date: '2026-12-01', due: '2026-12-12', note: 'Two cartons of tea', previous: 'Genesis', hash: 'a91c', photo: require('../../assets/parchis/101.png') },
  { id: '102', customerId: '1', type: 'Payment', amount: 1500, date: '2026-12-03', due: '—', note: 'Cash received at shop', previous: 'a91c', hash: 'bc74', photo: require('../../assets/parchis/102.png') },
  { id: '201', customerId: '2', type: 'Goods', amount: 2500, date: '2026-12-02', due: '2026-12-10', note: 'Five packets of rice', previous: 'Genesis', hash: 'd17f', photo: require('../../assets/parchis/201.png') },
];

export const rupees = amount => 'Rs ' + amount.toLocaleString('en-PK');
