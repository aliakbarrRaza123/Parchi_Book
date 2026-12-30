import { createContext, useContext } from "react";
import { useColorScheme } from "react-native";
import { darkColors, lightColors, radius, shadows, spacing } from "../constants/theme";

const ThemeContext = createContext(null);

export function ThemeProvider({ children }) {
  const scheme = useColorScheme();
  const value = {
    dark: scheme === "dark",
    colors: scheme === "dark" ? darkColors : lightColors,
    spacing,
    radius,
    shadows,
  };
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
}

export function useTheme() {
  const value = useContext(ThemeContext);
  if (!value) throw new Error("useTheme must be used inside ThemeProvider.");
  return value;
}
