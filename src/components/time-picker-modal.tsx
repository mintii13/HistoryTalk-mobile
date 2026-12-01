import { useRef, useState } from "react";
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  TouchableOpacity,
  View,
} from "react-native";

import { Text } from "@/components/ui/text";
import { BORDER, CARD, MUTED, ORANGE, TEXT, TEXT2 } from "@/constants/palette";
import { partOfDay } from "@/lib/format";

const ROW = 40;
const HOURS = Array.from({ length: 24 }, (_, i) => i);
const MINUTES = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 59];
const pad = (n: number) => String(n).padStart(2, "0");

/**
 * Hour and minute columns, 24h with the part of the day beside each hour ("20 tối"), like the web's time picker,
 * instead of the phone's own clock (which follows the phone's language and AM/PM setting).
 */
type Props = {
  visible: boolean;
  hour: number;
  minute: number;
  title?: string;
  onCancel: () => void;
  onConfirm: (hour: number, minute: number) => void;
};

export function TimePickerModal(props: Props) {
  return (
    <Modal
      transparent
      visible={props.visible}
      animationType="fade"
      onRequestClose={props.onCancel}
    >
      {/* Mounted per opening, so it starts on the current time. */}
      {props.visible ? <Picker {...props} /> : null}
    </Modal>
  );
}

function Picker({
  hour,
  minute,
  title = "Chọn giờ",
  onCancel,
  onConfirm,
}: Props) {
  const [h, setH] = useState(hour);
  const [m, setM] = useState(minute);
  const hoursRef = useRef<ScrollView>(null);
  const minutesRef = useRef<ScrollView>(null);
  const minutes = MINUTES.includes(minute)
    ? MINUTES
    : [...MINUTES, minute].sort((a, b) => a - b);

  // The current hour and minute scrolled into view once the columns are laid out.
  const scrollHours = () =>
    hoursRef.current?.scrollTo({
      y: Math.max(0, (hour - 2) * ROW),
      animated: false,
    });
  const scrollMinutes = () =>
    minutesRef.current?.scrollTo({
      y: Math.max(0, (minutes.indexOf(minute) - 2) * ROW),
      animated: false,
    });

  return (
    <Pressable style={s.backdrop} onPress={onCancel}>
      <Pressable style={s.card} onPress={() => {}}>
        <Text style={s.title}>{title}</Text>
        <Text style={s.preview}>
          {pad(h)}:{pad(m)} <Text style={s.previewPart}>{partOfDay(h)}</Text>
        </Text>
        <View style={s.headRow}>
          <Text style={s.head}>Giờ</Text>
          <Text style={s.head}>Phút</Text>
        </View>
        <View style={s.columns}>
          <ScrollView
            ref={hoursRef}
            style={s.column}
            showsVerticalScrollIndicator={false}
            onLayout={scrollHours}
          >
            {HOURS.map((x) => (
              <TouchableOpacity
                key={x}
                activeOpacity={0.7}
                onPress={() => setH(x)}
                style={[s.item, x === h && s.itemOn]}
              >
                <Text style={[s.itemText, x === h && s.itemTextOn]}>
                  {pad(x)}
                </Text>
                <Text style={[s.itemPart, x === h && s.itemTextOn]}>
                  {partOfDay(x)}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
          <ScrollView
            ref={minutesRef}
            style={s.column}
            showsVerticalScrollIndicator={false}
            onLayout={scrollMinutes}
          >
            {minutes.map((x) => (
              <TouchableOpacity
                key={x}
                activeOpacity={0.7}
                onPress={() => setM(x)}
                style={[s.item, s.itemCenter, x === m && s.itemOn]}
              >
                <Text style={[s.itemText, x === m && s.itemTextOn]}>
                  {pad(x)}
                </Text>
              </TouchableOpacity>
            ))}
          </ScrollView>
        </View>
        <View style={s.actions}>
          <TouchableOpacity
            onPress={onCancel}
            activeOpacity={0.7}
            style={s.cancelBtn}
          >
            <Text style={s.cancelText}>Hủy</Text>
          </TouchableOpacity>
          <TouchableOpacity
            onPress={() => onConfirm(h, m)}
            activeOpacity={0.8}
            style={s.okBtn}
          >
            <Text style={s.okText}>Xong</Text>
          </TouchableOpacity>
        </View>
      </Pressable>
    </Pressable>
  );
}

const s = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.45)",
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  card: {
    width: "100%",
    maxWidth: 340,
    backgroundColor: CARD,
    borderRadius: 12,
    padding: 18,
    borderWidth: 1,
    borderColor: BORDER,
  },
  title: { color: TEXT, fontSize: 16, fontWeight: "800" },
  preview: {
    color: ORANGE,
    fontSize: 28,
    fontWeight: "800",
    marginTop: 6,
    fontVariant: ["tabular-nums"],
  },
  previewPart: { color: TEXT2, fontSize: 15, fontWeight: "600" },
  headRow: { flexDirection: "row", gap: 10, marginTop: 12, marginBottom: 4 },
  head: {
    flex: 1,
    color: MUTED,
    fontSize: 12,
    fontWeight: "700",
    paddingHorizontal: 10,
  },
  columns: { flexDirection: "row", gap: 10, height: ROW * 5 },
  column: { flex: 1 },
  item: {
    height: ROW - 4,
    marginBottom: 4,
    borderRadius: 6,
    paddingHorizontal: 10,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  itemCenter: { justifyContent: "center" },
  itemOn: { backgroundColor: TEXT },
  itemText: {
    color: TEXT,
    fontSize: 15,
    fontWeight: "600",
    fontVariant: ["tabular-nums"],
  },
  itemPart: { color: MUTED, fontSize: 12 },
  itemTextOn: { color: CARD },
  actions: { flexDirection: "row", gap: 10, marginTop: 14 },
  cancelBtn: {
    flex: 1,
    height: 44,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: BORDER,
    alignItems: "center",
    justifyContent: "center",
  },
  cancelText: { color: TEXT2, fontWeight: "700" },
  okBtn: {
    flex: 1,
    height: 44,
    borderRadius: 8,
    backgroundColor: ORANGE,
    alignItems: "center",
    justifyContent: "center",
  },
  okText: { color: "#fff", fontWeight: "800" },
});
