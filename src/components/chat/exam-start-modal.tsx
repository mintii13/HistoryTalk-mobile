import { useRouter } from "expo-router";
import { GraduationCap, Lock } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, TouchableOpacity, View } from "react-native";

import { ConfirmModal } from "@/components/confirm-modal";
import { Text } from "@/components/ui/text";
import { BORDER, MUTED, ORANGE, SURFACE, TEXT, TEXT2 } from "@/constants/palette";
import { useMe } from "@/features/auth/hooks/use-me";
import { EXAM_QUESTION_COUNT } from "@/features/chat/types";

/** BE giới hạn buổi vấn đáp của khách hàng gói Free ở số câu này (giống web). */
const FREE_EXAM_QUESTIONS = 2;

const COUNTS = Array.from(
  { length: EXAM_QUESTION_COUNT.max - EXAM_QUESTION_COUNT.min + 1 },
  (_, i) => EXAM_QUESTION_COUNT.min + i,
);

function hasPlusAccess(tierTitle?: string | null) {
  const t = (tierTitle ?? "").toLowerCase();
  return t.includes("plus") || t.includes("pro");
}

/** Chọn số câu nhân vật sẽ hỏi trước khi bắt đầu một buổi Vấn đáp (giống exam-start-dialog của web). */
export function ExamStartModal({
  visible,
  characterName,
  loading,
  onClose,
  onStart,
}: {
  visible: boolean;
  characterName: string;
  loading?: boolean;
  onClose: () => void;
  onStart: (questionCount: number) => void;
}) {
  const router = useRouter();
  const { data: me } = useMe();
  const [count, setCount] = useState<number>(EXAM_QUESTION_COUNT.default);

  // Khi BE gửi danh sách tính năng của gói, gói không có EXAM thì không vấn đáp được.
  const locked = !!me && Array.isArray(me.features) && !me.features.includes("EXAM");
  // BE cũ: khách hàng gói Free chỉ được một buổi vấn đáp ngắn.
  const isFreeCustomer =
    me?.role === "CUSTOMER" && !Array.isArray(me.features) && !hasPlusAccess(me.tierTitle);

  return (
    <ConfirmModal
      visible={visible}
      title={`Vấn đáp với ${characterName}`}
      message={`${characterName} hỏi lần lượt từng câu. Mỗi câu bạn trả lời một lần và được nhận xét ngay; trả lời xong câu cuối thì có điểm tổng trên thang 10.`}
      icon={<GraduationCap size={22} color={ORANGE} />}
      cancelText="Để sau"
      confirmText={locked ? "Xem các gói" : isFreeCustomer ? "Bắt đầu vấn đáp" : `Bắt đầu ${count} câu`}
      loading={loading}
      onCancel={onClose}
      onConfirm={() => {
        if (locked) {
          onClose();
          router.push("/payment");
          return;
        }
        onStart(count);
      }}
    >
      {locked ? (
        <View style={s.note}>
          <Lock size={14} color={TEXT2} style={{ marginTop: 2 }} />
          <Text style={s.noteText}>
            Gói hiện tại của bạn chưa có Vấn đáp. Nâng cấp lên gói có Vấn đáp để được nhân vật hỏi, chấm và cho điểm.
          </Text>
        </View>
      ) : isFreeCustomer ? (
        <View style={s.note}>
          <Text style={s.noteText}>
            Gói Free được chấm điểm sau {FREE_EXAM_QUESTIONS} câu mỗi buổi vấn đáp. Nâng cấp Plus hoặc Pro để chọn từ{" "}
            {EXAM_QUESTION_COUNT.min} đến {EXAM_QUESTION_COUNT.max} câu.
          </Text>
        </View>
      ) : (
        <View style={s.picker}>
          <Text style={s.legend}>Bạn muốn được chấm điểm sau bao nhiêu câu?</Text>
          <View style={s.counts}>
            {COUNTS.map((n) => {
              const selected = n === count;
              return (
                <TouchableOpacity
                  key={n}
                  onPress={() => setCount(n)}
                  activeOpacity={0.75}
                  disabled={loading}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`${n} câu`}
                  style={[s.countBtn, selected && s.countBtnSelected]}
                >
                  <Text style={[s.countText, selected && s.countTextSelected]}>{n}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <Text style={s.hint}>
            Trả lời đủ {count} câu, {characterName} sẽ tổng kết và cho điểm.
          </Text>
        </View>
      )}
    </ConfirmModal>
  );
}

const s = StyleSheet.create({
  picker: { alignSelf: "stretch", marginTop: 14, gap: 8 },
  legend: { color: TEXT, fontSize: 14, fontWeight: "700" },
  counts: { flexDirection: "row", flexWrap: "wrap", gap: 6 },
  countBtn: {
    width: 40,
    height: 40,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: BORDER,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: SURFACE,
  },
  countBtnSelected: { backgroundColor: ORANGE, borderColor: ORANGE },
  countText: { color: TEXT, fontSize: 15, fontWeight: "700" },
  countTextSelected: { color: "#fff" },
  hint: { color: MUTED, fontSize: 12 },
  note: {
    alignSelf: "stretch",
    flexDirection: "row",
    gap: 8,
    marginTop: 14,
    padding: 10,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: BORDER,
  },
  noteText: { flex: 1, color: TEXT2, fontSize: 13, lineHeight: 19 },
});
