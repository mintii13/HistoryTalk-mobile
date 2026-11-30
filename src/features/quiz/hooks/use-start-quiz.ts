import { useMutation } from '@tanstack/react-query';

import { quizApi } from '../api';
import { useQuizStore } from '../store';

export function useStartQuiz() {
  const startQuiz = useQuizStore((s) => s.startQuiz);

  return useMutation({
    mutationFn: (params: string | { quizId: string; limitedTime?: number; assignmentId?: string }) => {
      if (typeof params === 'string') return quizApi.startSession(params);
      return quizApi.startSession(params.quizId, params.limitedTime);
    },
    onSuccess: (session, params) => {
      const assignmentId = typeof params === 'object' ? params.assignmentId : undefined;
      startQuiz(session, assignmentId);
    },
  });
}
