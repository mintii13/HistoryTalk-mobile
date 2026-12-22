import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Alert } from 'react-native';

import { LOGIN_PROMPTS, useLoginPromptStore } from '@/features/auth/login-prompt';
import { useAuthStore } from '@/features/auth/store';
import { getCharacterImageUri, type Character } from '@/features/characters/types';

import { chatApi } from '../api';
import { sessionTime } from '../session-time';
import type { CreateSessionResponse } from '../types';
import { useCreateSession } from './use-create-session';

/**
 * Mở cuộc trò chuyện với 1 nhân vật trong 1 sự kiện lịch sử: tiếp tục phiên gần nhất
 * nếu đã có, chưa có thì tạo phiên mới — cùng luồng với trang chi tiết nhân vật.
 * startExam mở buổi Vấn đáp (nhân vật hỏi, chấm điểm) như web.
 */
export function useStartChat() {
  const router = useRouter();
  const { mutateAsync: createSession } = useCreateSession();
  const [startingId, setStartingId] = useState<string | null>(null);
  const isAuthenticated = useAuthStore((s) => s.isAuthenticated);
  const showLoginPrompt = useLoginPromptStore((s) => s.show);

  function openSession(
    character: Character,
    contextId: string,
    contextName: string,
    sessionId: string,
    result?: CreateSessionResponse | null,
  ) {
    router.push({
      pathname: '/chat/[sessionId]',
      params: {
        sessionId,
        characterId: character.id,
        contextId,
        characterName: character.name,
        characterImageUrl: getCharacterImageUri(character) ?? '',
        characterModelUrl: character.modelUrl ?? '',
        contextName,
        greetingMessage: result?.greetingMessage ? JSON.stringify(result.greetingMessage) : '',
        suggestedQuestions: result?.suggestedQuestions ? JSON.stringify(result.suggestedQuestions) : '',
      },
    });
  }

  function canStart() {
    if (startingId) return false;
    // Khach xem duoc nhan vat nhung phai dang nhap moi chat (giong web).
    if (!isAuthenticated) {
      showLoginPrompt(LOGIN_PROMPTS.chat);
      return false;
    }
    return true;
  }

  async function startChat(character: Character, contextId: string, contextName: string) {
    if (!canStart()) return;
    setStartingId(character.id);
    try {
      const existing = await chatApi.getSessions({ characterId: character.id, contextId });
      const latest = existing
        // Chat khong kem su kien: phien cu co contextId null. Phien van dap khong phai cuoc tro chuyen de tiep tuc.
        .filter((s) => (s.contextId ?? '') === contextId && s.mode !== 'EXAM')
        .sort((a, b) => sessionTime(b) - sessionTime(a))[0];
      const result = latest ? null : await createSession({ characterId: character.id, contextId });
      const session = latest ?? result?.session ?? result;
      if (!session?.id) throw new Error('Missing chat session id');
      openSession(character, contextId, contextName, session.id, result);
    } catch (e: any) {
      Alert.alert('Lỗi', e?.message ?? 'Không thể bắt đầu cuộc trò chuyện');
    } finally {
      setStartingId(null);
    }
  }

  /** Mở buổi vấn đáp mới: nhân vật hỏi {questionCount} câu rồi chấm điểm. */
  async function startExam(character: Character, contextId: string, contextName: string, questionCount: number) {
    if (!canStart()) return;
    setStartingId(character.id);
    try {
      const result = await createSession({ characterId: character.id, contextId, exam: { questionCount } });
      const session = result?.session ?? result;
      if (!session?.id) throw new Error('Missing chat session id');
      openSession(character, contextId, contextName, session.id, result);
    } catch (e: any) {
      Alert.alert('Không bắt đầu được vấn đáp', e?.message ?? 'Vui lòng thử lại sau.');
    } finally {
      setStartingId(null);
    }
  }

  return { startChat, startExam, startingId };
}
