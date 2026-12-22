/** EXAM: nhân vật hỏi và chấm điểm, người học trả lời (giống web chat.service). */
export type ChatSessionMode = 'CHAT' | 'EXAM';

export const CHAT_MODE_LABELS: Record<ChatSessionMode, string> = { CHAT: 'Trò chuyện', EXAM: 'Vấn đáp' };

export const EXAM_QUESTION_COUNT = { min: 3, max: 10, default: 5 } as const;

/** Kết quả chấm câu trả lời vừa gửi. */
export type ExamVerdict = 'CORRECT' | 'PARTIAL' | 'INCORRECT';

/** Tiến độ buổi vấn đáp, chỉ có ở phiên EXAM. */
export interface ExamProgress {
  totalQuestions: number;
  answeredQuestions: number;
  correctCount: number;
  partialCount: number;
  incorrectCount: number;
  /** Thang 10, làm tròn 1 chữ số. */
  score: number;
  /** Đã trả lời hết: khoá ô nhập, tin cuối là phần tổng kết. */
  finished: boolean;
}

export interface ChatSession {
  id: string;
  mode?: ChatSessionMode;
  /** Chỉ có ở phiên EXAM. */
  examQuestionCount?: number;
  /** Phiên vấn đáp mở từ một cuộc trò chuyện: cuộc trò chuyện để quay lại. */
  sourceSessionId?: string | null;
  characterId: string;
  characterName?: string;
  characterTitle?: string;
  characterImage?: string;
  characterModelUrl?: string;
  contextId: string;
  contextName?: string;
  title?: string;
  sessionTitle?: string;
  lastMessage?: string;
  lastMessageAt?: string;
  messageCount?: number;
  uid?: string;
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface ChatMessage {
  id: string;
  sessionId: string;
  role: 'USER' | 'ASSISTANT';
  content: string;
  messageType?: ChatMessageType;
  suggestedQuestions?: string[];
  quotes?: string[];
  token?: number;
  createdAt: string;
  /** Phiên vấn đáp: kết quả chấm câu trả lời mà tin này phản hồi. */
  examVerdict?: ExamVerdict;
}

export type ChatMessageType = 'TEXT' | 'VOICE';

export interface CreateSessionResponse {
  id?: string;
  mode?: ChatSessionMode;
  characterId?: string;
  contextId?: string;
  title?: string;
  lastMessage?: string;
  lastMessageAt?: string;
  messageCount?: number;
  session?: ChatSession;
  greetingMessage?: ChatMessage;
  suggestedQuestions?: string[];
}

export interface SendMessageResponse {
  userMessage: ChatMessage;
  assistantMessage?: ChatMessage;
  suggestedQuestions: string[];
  remainingTokens?: number;
  promptTokens?: number;
  completionTokens?: number;
  exam?: ExamProgress;
}

export interface SessionMessagesResponse {
  messages: ChatMessage[];
  suggestedQuestions: string[];
  exam?: ExamProgress;
}

export interface ExamOptions {
  questionCount: number;
  /** Hỏi về nội dung cuộc trò chuyện này thay vì tài liệu bất kỳ của nhân vật. */
  sourceSessionId?: string | null;
}

export interface ChatHistoryGroup {
  contextId: string;
  contextName: string;
  sessions: ChatSession[];
}
