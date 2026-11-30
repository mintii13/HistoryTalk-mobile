import { create } from 'zustand';

import type { AnswerData } from './question-data';
import type { QuizQuestion, QuizResult, QuizSession } from './types';

interface ActiveQuiz {
  session: QuizSession;
  userAnswers: Record<string, AnswerData>; // questionId → answerData
  elapsedSeconds: number;
  /** Dang lam quiz cho bai tap (QUIZ_TEST) cua hoc sinh — nop quiz xong nop luon bai tap. */
  assignmentId?: string;
}

interface FinishedQuiz {
  result: QuizResult;
  questions: QuizQuestion[];
  userAnswers: Record<string, AnswerData>;
  quizTitle: string;
  quizId: string;
  /** Chi co khi xem ket qua qua sessionId (fetch tu server) — luong finishQuiz local khong co san. */
  contextId?: string;
}

interface QuizStore {
  active: ActiveQuiz | null;
  finished: FinishedQuiz | null;

  startQuiz: (session: QuizSession, assignmentId?: string) => void;
  restoreQuiz: (
    session: QuizSession,
    userAnswers: Record<string, AnswerData>,
    elapsedSeconds: number,
  ) => void;
  setAnswer: (questionId: string, answer: AnswerData) => void;
  setElapsed: (seconds: number) => void;
  finishQuiz: (result: QuizResult) => void;
  clearAll: () => void;
}

export const useQuizStore = create<QuizStore>((set, get) => ({
  active: null,
  finished: null,

  startQuiz: (session, assignmentId) =>
    set({ active: { session, userAnswers: {}, elapsedSeconds: 0, assignmentId }, finished: null }),

  // Khoi phuc tien trinh da luu (AsyncStorage) tu lan lam do truoc, thay vi bat dau phien moi.
  restoreQuiz: (session, userAnswers, elapsedSeconds) =>
    set({ active: { session, userAnswers, elapsedSeconds }, finished: null }),

  setAnswer: (questionId, answer) =>
    set((s) => ({
      active: s.active
        ? { ...s.active, userAnswers: { ...s.active.userAnswers, [questionId]: answer } }
        : s.active,
    })),

  setElapsed: (seconds) =>
    set((s) => ({ active: s.active ? { ...s.active, elapsedSeconds: seconds } : s.active })),

  finishQuiz: (result) => {
    const { active } = get();
    if (!active) return;
    set({
      finished: {
        result,
        questions: active.session.questions,
        userAnswers: active.userAnswers,
        quizTitle: active.session.title,
        quizId: active.session.quizId,
      },
      active: null,
    });
  },

  clearAll: () => set({ active: null, finished: null }),
}));
