import { Image, View } from 'react-native';

export default function Parchi({ source }) {
  return (
    <View style={{ width: '100%', alignItems: 'center' }}>
      <Image
        source={source}
        accessibilityLabel="Sample paper parchi"
        resizeMode="contain"
        style={{
          width: '100%',
          maxWidth: 320,
          height: 190,
        }}
      />
    </View>
  );
}