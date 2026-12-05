import { StyleSheet } from 'react-native';

export const colors = {
  primary: '#245493',
  paleBlue: '#EAF2FC',
  border: '#DADFE6',
  background: '#F4F6FA',
  white: '#FFFFFF',
  text: '#203047',
  muted: '#617087',
  black: '#181818',
  error: '#B42318',
};

export const headerOptions = {
  headerStyle: {
    backgroundColor: colors.black,
  },
  headerTintColor: colors.white,
  headerTitleStyle: {
    fontWeight: '600',
  },
  headerShadowVisible: false,
};

export const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: colors.background,
  },

  content: {
    padding: 18,
    paddingBottom: 32,
    gap: 14,
    width: '100%',
    maxWidth: 860,
    alignSelf: 'center',
  },

  title: {
    fontSize: 25,
    fontWeight: '700',
    color: colors.text,
  },

  subtitle: {
    fontSize: 14,
    lineHeight: 21,
    color: colors.muted,
  },

  label: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.text,
  },

  name: {
    fontSize: 18,
    fontWeight: '600',
    color: colors.text,
  },

  card: {
    padding: 14,
    gap: 10,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
  },

  customerCard: {
    backgroundColor: colors.white,
  },

  infoCard: {
    backgroundColor: colors.white,
  },

  summary: {
    padding: 14,
    gap: 4,
    backgroundColor: colors.paleBlue,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
  },

  balance: {
    fontSize: 26,
    fontWeight: '700',
    color: colors.primary,
  },

  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },

  rowWrap: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    gap: 10,
  },

  sectionRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },

  avatar: {
    width: 40,
    height: 40,
    borderRadius: 8,
    backgroundColor: '#EEF1F5',
    alignItems: 'center',
    justifyContent: 'center',
  },

  avatarText: {
    fontSize: 18,
    fontWeight: '700',
    color: colors.text,
  },

  divider: {
    height: 1,
    backgroundColor: colors.border,
  },

  input: {
    padding: 12,
    fontSize: 16,
    color: colors.text,
    backgroundColor: colors.white,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
  },

  searchBar: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 8,
    backgroundColor: colors.white,
  },

  searchInput: {
    flex: 1,
    minWidth: 0,
    paddingVertical: 12,
    fontSize: 15,
    color: colors.text,
  },

  searchClear: {
    minHeight: 44,
    justifyContent: 'center',
    paddingHorizontal: 8,
  },

  searchClearText: {
    color: colors.primary,
    fontWeight: '600',
  },

  button: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    minHeight: 44,
    paddingVertical: 10,
    paddingHorizontal: 16,
    borderRadius: 7,
    borderWidth: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },

  buttonText: {
    fontSize: 15,
    fontWeight: '600',
    textAlign: 'center',
    flexShrink: 1,
  },

  buttonPrimary: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },

  buttonOutline: {
    backgroundColor: colors.white,
    borderColor: colors.primary,
  },

  buttonInfo: {
    backgroundColor: colors.paleBlue,
    borderColor: colors.border,
  },

  textPrimary: {
    color: colors.white,
  },

  textOutline: {
    color: colors.primary,
  },

  textInfo: {
    color: colors.primary,
  },

  buttonPressed: {
    opacity: 0.75,
  },

  badge: {
    alignSelf: 'flex-start',
    paddingVertical: 4,
    paddingHorizontal: 8,
    borderRadius: 5,
    backgroundColor: colors.paleBlue,
    color: colors.primary,
    fontSize: 12,
    fontWeight: '600',
  },

  error: {
    color: colors.error,
    fontSize: 14,
    lineHeight: 21,
  },
});