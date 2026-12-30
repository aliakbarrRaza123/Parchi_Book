import { Paper, Emerald, ui, Section } from "./book/Surface";
import { IconButton } from "./Controls";
import { Ionicons } from "@expo/vector-icons";
import { dateLabel } from "../lib/display";
import { useState } from "react";
import { Pressable, ScrollView, Text, View } from "react-native";
import { Modal } from "./ui";
import AppButton from "./AppButton";
import { useTheme } from "../constants/styles";
import { today, validDate } from "../lib/ledger";
import { calendarMonth, moveMonth } from "../lib/calendar";

export default function DateField({
  label,
  accessibilityLabel,
  value,
  onChange,
  min,
  max,
  optional = false,
  disabled = false,
  error,
}) {
  const { colors, styles } = useTheme();
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState([2026, 0]);
  function show() {
    let start = validDate(value) ? value : today();
    if (min && start < min) start = min;
    if (max && start > max) start = max;
    setMonth([Number(start.slice(0, 4)), Number(start.slice(5, 7)) - 1]);
    setOpen(true);
  }
  const calendar = calendarMonth(...month);
  return (
    <View style={{ gap: 6, flexGrow: 1, flexBasis: 136 }}>
      <Text style={styles.label}>{label}</Text>
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={accessibilityLabel || label}
        accessibilityHint="Opens a calendar"
        accessibilityState={{ disabled }}
        disabled={disabled}
        onPress={show}
        style={[
          styles.input,
          {
            flexDirection: "row",
            gap: 6,
            alignItems: "center",
            opacity: disabled ? 0.55 : 1,
          },
        ]}
      >
        <Ionicons name="calendar-outline" size={17} color={colors.primary} />
        <Text style={[styles.label, { flexShrink: 1 }]}>
          {value ? dateLabel(value) : "Choose a date"}
        </Text>
      </Pressable>
      <Text style={styles.subtitle}>
        {optional ? "Optional repayment date" : "Transaction date"}
      </Text>
      {!!error && (
        <Text accessibilityRole="alert" style={styles.error}>
          {error}
        </Text>
      )}
      <Modal visible={open} animationType="slide" onRequestClose={() => setOpen(false)}>
        <Paper>
          <ScrollView contentContainerStyle={styles.content}>
            <Emerald style={ui.summary}>
              <Section icon="calendar-outline" title={label} light />
              <Text style={ui.value}>{value ? dateLabel(value) : "Choose a date"}</Text>
              <Text style={ui.muted}>
                Tap a day to select it. Unavailable dates are grey.
              </Text>
            </Emerald>
            <View style={[styles.card, { padding: 9, gap: 12 }]}>
              <View style={styles.sectionRow}>
                <IconButton
                  label="Previous month"
                  icon="chevron-back-outline"
                  onPress={() => setMonth(moveMonth(...month, -1))}
                  disabled={month[0] <= 1 && month[1] === 0}
                />
                <Text accessibilityLiveRegion="polite" style={styles.label}>
                  {calendar.title}
                </Text>
                <IconButton
                  label="Next month"
                  icon="chevron-forward-outline"
                  onPress={() => setMonth(moveMonth(...month, 1))}
                  disabled={month[0] >= 9999 && month[1] === 11}
                />
              </View>
              <View style={{ flexDirection: "row" }}>
                {["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"].map((day) => (
                  <Text
                    key={day}
                    style={[styles.label, { width: "14.285714%", textAlign: "center" }]}
                  >
                    {day}
                  </Text>
                ))}
              </View>
              <View style={{ flexDirection: "row", flexWrap: "wrap" }}>
                {calendar.cells.map((cell, i) => {
                  const unavailable =
                    !cell ||
                    Boolean((min && cell.value < min) || (max && cell.value > max));
                  const selected = cell?.value === value;
                  return (
                    <Pressable
                      key={cell?.value || `empty-${i}`}
                      disabled={unavailable}
                      accessible={!!cell}
                      accessibilityRole="button"
                      accessibilityLabel={cell?.value}
                      accessibilityState={{ disabled: unavailable, selected }}
                      onPress={() => {
                        onChange(cell.value);
                        setOpen(false);
                      }}
                      style={{
                        width: "14.285714%",
                        minHeight: 48,
                        alignItems: "center",
                        justifyContent: "center",
                        borderRadius: 8,
                        backgroundColor: selected ? colors.primary : colors.white,
                      }}
                    >
                      <Text
                        style={{
                          color: selected
                            ? colors.onPrimary
                            : unavailable
                              ? colors.muted
                              : colors.text,
                          opacity: unavailable ? 0.5 : 1,
                          fontSize: 16,
                        }}
                      >
                        {cell?.day}
                      </Text>
                    </Pressable>
                  );
                })}
              </View>
            </View>
            <View style={styles.rowWrap}>
              {optional && (
                <AppButton
                  title="No due date"
                  variant="outline"
                  onPress={() => {
                    onChange("");
                    setOpen(false);
                  }}
                />
              )}
              <AppButton title="Cancel" variant="outline" onPress={() => setOpen(false)} />
            </View>
          </ScrollView>
        </Paper>
      </Modal>
    </View>
  );
}
