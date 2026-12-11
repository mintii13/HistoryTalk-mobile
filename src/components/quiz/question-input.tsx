import { CheckCircle2, PenLine, XCircle } from 'lucide-react-native';
import { useState } from 'react';
import { StyleSheet, TouchableOpacity, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { TextInput } from '@/components/ui/text-input';

import { Text } from '@/components/ui/text';
import {
  BORDER,
  CARD,
  GOLD,
  GREEN,
  JADE,
  MEN_LAM,
  MUTED,
  ORANGE,
  ORANGE_TINT_FAINT,
  RED,
  SURFACE,
  TEXT,
  TEXT2,
} from '@/constants/palette';
import {
  optionLabel,
  type AnswerData,
  type MatchingPair,
  type TypedQuestion,
} from '@/features/quiz/question-data';

interface QuestionInputProps {
  question: TypedQuestion & { questionId: string };
  answer: AnswerData | undefined;
  onAnswer: (answer: AnswerData) => void;
  /** Hien dap an dung/sai (luyen tap co dap an, hoac man xem lai ket qua). */
  revealed?: boolean;
  /** Khoa khong cho sua (man xem lai). */
  locked?: boolean;
}

/** O nhap cau tra loi cho 3 loai cau hoi: trac nghiem, dien khuyet, noi cap. */
export function QuestionInput({ question, answer, onAnswer, revealed = false, locked = false }: QuestionInputProps) {
  const disabled = locked || revealed;
  switch (question.questionType) {
    case 'FILL_IN_BLANK':
      return <FillInBlankInput answer={answer} onAnswer={onAnswer} disabled={disabled} />;
    case 'MATCHING':
      return <MatchingInput question={question} answer={answer} onAnswer={onAnswer} disabled={disabled} revealed={revealed} />;
    default:
      return <MultipleChoiceInput question={question} answer={answer} onAnswer={onAnswer} disabled={disabled} revealed={revealed} />;
  }
}

function MultipleChoiceInput({ question, answer, onAnswer, disabled, revealed }: {
  question: TypedQuestion;
  answer: AnswerData | undefined;
  onAnswer: (answer: AnswerData) => void;
  disabled: boolean;
  revealed: boolean;
}) {
  const options = question.questionData.options ?? [];
  const correctIds = question.questionData.correctOptionIds ?? [];
  const selectedIds = answer?.selectedOptionIds ?? [];

  return (
    <View style={{ gap: 10 }}>
      {options.map((opt, i) => {
        const isSelected = selectedIds.includes(opt.id);
        const isCorrectOpt = correctIds.includes(opt.id);
        const showCorrect = revealed && isCorrectOpt;
        const showWrong = revealed && isSelected && !isCorrectOpt;
        const highlighted = isSelected || showCorrect;
        return (
          <TouchableOpacity
            key={opt.id}
            onPress={() => !disabled && onAnswer({ selectedOptionIds: [opt.id] })}
            disabled={disabled}
            activeOpacity={0.75}
            style={[
              s.optionBtn,
              isSelected && s.optionBtnSelected,
              showCorrect && s.optionBtnCorrect,
              showWrong && s.optionBtnWrong,
            ]}
          >
            <View
              style={[
                s.optionLetter,
                isSelected && s.optionLetterSelected,
                showCorrect && s.optionLetterCorrect,
                showWrong && s.optionLetterWrong,
              ]}
            >
              <Text style={{ color: highlighted ? '#fff' : TEXT2, fontSize: 13, fontWeight: '800' }}>
                {optionLabel(i)}
              </Text>
            </View>
            <Text style={[s.optionText, highlighted && { color: TEXT }]}>{opt.text}</Text>
            {showCorrect && <CheckCircle2 size={16} color={GREEN} strokeWidth={2.5} />}
            {showWrong && <XCircle size={16} color={RED} strokeWidth={2.5} />}
          </TouchableOpacity>
        );
      })}
    </View>
  );
}

function FillInBlankInput({ answer, onAnswer, disabled }: {
  answer: AnswerData | undefined;
  onAnswer: (answer: AnswerData) => void;
  disabled: boolean;
}) {
  return (
    <View style={s.fillWrap}>
      <PenLine size={18} color={MEN_LAM} />
      <TextInput
        value={answer?.answers?.[0] ?? ''}
        onChangeText={(text) => onAnswer({ answers: [text] })}
        editable={!disabled}
        placeholder="Nhập câu trả lời của bạn..."
        placeholderTextColor={MUTED}
        autoCorrect={false}
        returnKeyType="done"
        style={s.fillInput}
      />
    </View>
  );
}

/** Mau cua tung cap noi, theo thu tu muc ben trai (giong web). */
const PAIR_COLORS = [MEN_LAM, JADE, GOLD, '#8A5A2B', '#2F6FB8'];
const GUTTER = 26;

type Side = 'left' | 'right';
type ItemBox = { y: number; h: number };

/**
 * Noi cap kieu 2 cot nhu web: cham mot muc ben trai roi cham muc ben phai (hoac nguoc lai) de noi,
 * giua 2 cot co day noi cung mau voi cap. Cham 2 lan vao mot muc da noi de go.
 */
function MatchingInput({ question, answer, onAnswer, disabled, revealed }: {
  question: TypedQuestion;
  answer: AnswerData | undefined;
  onAnswer: (answer: AnswerData) => void;
  disabled: boolean;
  revealed: boolean;
}) {
  const leftItems = question.questionData.leftItems ?? [];
  const rightItems = question.questionData.rightItems ?? [];
  const correctPairs = question.questionData.correctPairs ?? [];
  const pairs = answer?.pairs ?? [];

  const [active, setActive] = useState<{ side: Side; id: string } | null>(null);
  const [boxes, setBoxes] = useState<Record<string, ItemBox>>({});
  const [width, setWidth] = useState(0);

  const leftIndex = (id: string) => leftItems.findIndex((it) => it.id === id);
  const colorOf = (leftId: string) => PAIR_COLORS[Math.max(0, leftIndex(leftId)) % PAIR_COLORS.length];
  const rightOf = (leftId: string) => pairs.find((p) => p.leftId === leftId)?.rightId;
  const leftOf = (rightId: string) => pairs.find((p) => p.rightId === rightId)?.leftId;
  const correctRightOf = (leftId: string) => correctPairs.find((p) => p.leftId === leftId)?.rightId;
  const showResult = revealed && correctPairs.length > 0;

  function commit(next: MatchingPair[]) {
    next.sort((a, b) => leftIndex(a.leftId) - leftIndex(b.leftId));
    onAnswer({ pairs: next });
  }

  // Noi 1-1: muc ben phai chi thuoc ve mot muc ben trai, noi lai se thay day cu.
  function connect(leftId: string, rightId: string) {
    commit([...pairs.filter((p) => p.leftId !== leftId && p.rightId !== rightId), { leftId, rightId }]);
  }

  function handlePress(side: Side, id: string) {
    if (disabled) return;
    if (active && active.side !== side) {
      if (side === 'right') connect(active.id, id);
      else connect(id, active.id);
      setActive(null);
      return;
    }
    if (active?.side === side && active.id === id) {
      // Cham lan 2 vao muc da noi thi go day.
      const pairedLeft = side === 'left' ? (rightOf(id) ? id : undefined) : leftOf(id);
      if (pairedLeft) commit(pairs.filter((p) => p.leftId !== pairedLeft));
      setActive(null);
      return;
    }
    setActive({ side, id });
  }

  const setBox = (key: string, patch: Partial<ItemBox>) =>
    setBoxes((prev) => {
      const cur = prev[key] ?? { y: 0, h: 0 };
      const next = { ...cur, ...patch };
      return next.y === cur.y && next.h === cur.h && prev[key] ? prev : { ...prev, [key]: next };
    });

  const columnWidth = Math.max(0, (width - GUTTER) / 2);
  const lines = pairs
    .map((p) => {
      const l = boxes[`left:${p.leftId}`];
      const r = boxes[`right:${p.rightId}`];
      if (!l || !r || !columnWidth) return null;
      const x1 = columnWidth;
      const x2 = columnWidth + GUTTER;
      const y1 = l.y + l.h / 2;
      const y2 = r.y + r.h / 2;
      const mid = (x1 + x2) / 2;
      let stroke = colorOf(p.leftId);
      if (showResult) stroke = correctRightOf(p.leftId) === p.rightId ? GREEN : RED;
      return { key: p.leftId, d: `M ${x1} ${y1} C ${mid} ${y1}, ${mid} ${y2}, ${x2} ${y2}`, stroke };
    })
    .filter((line): line is { key: string; d: string; stroke: string } => !!line);

  const renderItem = (side: Side, item: { id: string; text: string }, index: number) => {
    const pairedLeft = side === 'left' ? (rightOf(item.id) ? item.id : undefined) : leftOf(item.id);
    const color = pairedLeft ? colorOf(pairedLeft) : undefined;
    const isActive = active?.side === side && active.id === item.id;
    const awaitsPartner = !!active && active.side !== side && !color;
    const status =
      showResult && side === 'left' ? (rightOf(item.id) === correctRightOf(item.id) ? 'correct' : 'wrong') : null;
    const correctRight =
      status === 'wrong' ? rightItems.find((r) => r.id === correctRightOf(item.id)) : undefined;
    const badge = side === 'left' ? String(index + 1) : optionLabel(index);
    const key = `${side}:${item.id}`;

    return (
      <View key={item.id} onLayout={(e) => setBox(key, { y: e.nativeEvent.layout.y })}>
        <TouchableOpacity
          disabled={disabled}
          onPress={() => handlePress(side, item.id)}
          activeOpacity={0.75}
          onLayout={(e) => setBox(key, { h: e.nativeEvent.layout.height })}
          accessibilityLabel={`${side === 'left' ? 'Mục' : 'Đáp án'} ${badge}: ${item.text}`}
          accessibilityState={{ selected: isActive }}
          style={[
            s.pairItem,
            color && { borderColor: color, backgroundColor: `${color}12` },
            awaitsPartner && s.pairItemWaiting,
            isActive && s.pairItemActive,
            status === 'correct' && s.optionBtnCorrect,
            status === 'wrong' && s.optionBtnWrong,
          ]}
        >
          <View style={[s.pairBadge, color && !status ? { backgroundColor: color, borderColor: color } : null]}>
            <Text style={[s.pairBadgeText, color && !status ? { color: '#fff' } : null]}>{badge}</Text>
          </View>
          <Text style={s.pairText}>{item.text}</Text>
          <View
            style={[
              s.pairDot,
              side === 'left' ? { right: -6 } : { left: -6 },
              color ? { borderColor: color, backgroundColor: color } : null,
            ]}
          />
        </TouchableOpacity>
        {correctRight ? (
          <Text style={s.pairCorrectHint}>
            Đúng: {optionLabel(rightItems.indexOf(correctRight))}
          </Text>
        ) : null}
      </View>
    );
  };

  return (
    <View style={{ gap: 10 }}>
      {!disabled ? (
        <View style={s.matchHeader}>
          <Text style={s.matchHint}>
            {active ? 'Chạm một mục ở cột bên kia để nối.' : 'Chạm một mục bên trái rồi chạm mục bên phải để nối.'}
          </Text>
          {pairs.length > 0 ? (
            <TouchableOpacity
              onPress={() => {
                setActive(null);
                commit([]);
              }}
              hitSlop={8}
            >
              <Text style={s.matchReset}>Nối lại</Text>
            </TouchableOpacity>
          ) : null}
        </View>
      ) : null}

      <View style={s.pairColumns} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}>
        <View style={s.pairColumn}>{leftItems.map((item, i) => renderItem('left', item, i))}</View>
        <View style={{ width: GUTTER }} />
        <View style={s.pairColumn}>{rightItems.map((item, i) => renderItem('right', item, i))}</View>
        {width > 0 ? (
          <Svg style={StyleSheet.absoluteFill} pointerEvents="none">
            {lines.map((line) => (
              <Path key={line.key} d={line.d} stroke={line.stroke} strokeWidth={2.5} fill="none" strokeLinecap="round" />
            ))}
          </Svg>
        ) : null}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  optionBtn: {
    flexDirection: 'row', alignItems: 'center', gap: 14,
    backgroundColor: CARD, borderRadius: 12, borderWidth: 1.5, borderColor: BORDER,
    paddingHorizontal: 16, paddingVertical: 14,
  },
  optionBtnSelected: { borderColor: ORANGE, backgroundColor: ORANGE_TINT_FAINT },
  optionBtnCorrect: { borderColor: GREEN, backgroundColor: 'rgba(63, 107, 69, 0.08)' },
  optionBtnWrong: { borderColor: RED, backgroundColor: 'rgba(201, 98, 14, 0.08)' },
  optionLetter: {
    width: 32, height: 32, borderRadius: 10,
    backgroundColor: SURFACE, alignItems: 'center', justifyContent: 'center',
  },
  optionLetterSelected: { backgroundColor: ORANGE },
  optionLetterCorrect: { backgroundColor: GREEN },
  optionLetterWrong: { backgroundColor: RED },
  optionText: { flex: 1, color: TEXT2, fontSize: 14, fontWeight: '500', lineHeight: 20 },

  fillWrap: {
    flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: 'rgba(31,78,156,0.06)', borderRadius: 10, borderWidth: 2, borderColor: MEN_LAM,
    paddingHorizontal: 14,
  },
  fillInput: { flex: 1, minHeight: 52, color: TEXT, fontSize: 16, fontWeight: '600' },

  matchHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  matchHint: { flex: 1, color: MUTED, fontSize: 12 },
  matchReset: { color: TEXT2, fontSize: 12, fontWeight: '700', textDecorationLine: 'underline' },
  pairColumns: { flexDirection: 'row', alignItems: 'flex-start' },
  pairColumn: { flex: 1, minWidth: 0, gap: 10 },
  pairItem: {
    flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 52,
    backgroundColor: CARD, borderRadius: 10, borderWidth: 2, borderColor: BORDER,
    paddingHorizontal: 10, paddingVertical: 8,
  },
  pairItemWaiting: { borderStyle: 'dashed', borderColor: TEXT2 },
  pairItemActive: { borderColor: TEXT, backgroundColor: ORANGE_TINT_FAINT },
  pairBadge: {
    width: 24, height: 24, borderRadius: 6, borderWidth: 1, borderColor: BORDER,
    alignItems: 'center', justifyContent: 'center',
  },
  pairBadgeText: { color: TEXT2, fontSize: 12, fontWeight: '800' },
  pairText: { flex: 1, color: TEXT, fontSize: 13, fontWeight: '600', lineHeight: 18 },
  pairDot: {
    position: 'absolute', top: '50%', marginTop: -5, width: 10, height: 10, borderRadius: 5,
    borderWidth: 2, borderColor: BORDER, backgroundColor: CARD,
  },
  pairCorrectHint: { marginTop: 4, paddingLeft: 4, color: GREEN, fontSize: 12, fontWeight: '600' },
});
