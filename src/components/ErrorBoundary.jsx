import { Component } from "react";
import { Text, View } from "react-native";
import AppButton from "./AppButton";
import { useTheme } from "../constants/styles";

function Recovery({ retry }) {
  const { styles } = useTheme();
  return (
    <View style={[styles.screen, { justifyContent: "center", padding: 24, gap: 16 }]}>
      <Text style={styles.title}>Let’s try that again</Text>
      <Text style={styles.subtitle}>
        This screen could not open. Your saved records are still in your account.
      </Text>
      <AppButton title="Try again" onPress={retry} />
    </View>
  );
}
// A render boundary is separate from async failures, which use failure() + try/catch.
export default class ErrorBoundary extends Component {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <Recovery retry={() => this.setState({ failed: false })} />
    ) : (
      this.props.children
    );
  }
}
