import { useRouter } from 'expo-router';
import { ActivityIndicator, Pressable, Text } from 'react-native';
import { colors, styles } from '../constants/styles';

export default function AppButton({
  title,
  variant = 'primary',
  href,
  onPress,
  loading = false,
  disabled = false,
}) {
  const router = useRouter();

  const variants = {
    primary: {
      backgroundColor: colors.primary,
      borderColor: colors.primary,
      textColor: colors.white,
    },

    outline: {
      backgroundColor: colors.white,
      borderColor: colors.primary,
      textColor: colors.primary,
    },

    info: {
      backgroundColor: colors.paleBlue,
      borderColor: colors.border,
      textColor: colors.primary,
    },

    secondary: {
      backgroundColor: colors.white,
      borderColor: colors.border,
      textColor: colors.primary,
    },
  };

  const selected = variants[variant] || variants.primary;
  const unavailable = disabled || loading;

  const handlePress = ()=> {
    if (unavailable) 
      return;

    if (href) {
      router.push(href);
    } 
    else if (onPress) {
      onPress();
    }
  }

  return (
    <Pressable
      onPress={handlePress}
      disabled={unavailable}
      accessibilityRole="button"
      accessibilityLabel={title}
      accessibilityState={{
        disabled: unavailable,
        busy: loading,
      }}
      style={[
        styles.button,
        {
          flexDirection: 'row',
          gap: 8,
          backgroundColor: selected.backgroundColor,
          borderColor: selected.borderColor,
          opacity: unavailable ? 0.6 : 1,
        },
      ]}
    >
      {loading && (
        <ActivityIndicator
          size="small"
          color={selected.textColor}
        />
      )}

      <Text
        style={[
          styles.buttonText,
          { color: selected.textColor },
        ]}
      >
        {loading ? 'Please wait…' : title}
      </Text>
    </Pressable>
  );
}