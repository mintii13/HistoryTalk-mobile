import { useMutation } from '@tanstack/react-query';

import { chatApi } from '../api';
import type { ExamOptions } from '../types';

export function useCreateSession() {
  return useMutation({
    mutationFn: ({ characterId, contextId, exam }: { characterId: string; contextId: string; exam?: ExamOptions }) =>
      chatApi.createSession(characterId, contextId, exam),
  });
}
