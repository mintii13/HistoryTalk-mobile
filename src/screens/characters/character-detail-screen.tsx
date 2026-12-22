import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { ArrowLeft, ChevronRight, GraduationCap, MessageCircle, Search, Trash2 } from 'lucide-react-native';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  TouchableOpacity,
  View,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { TextInput } from '@/components/ui/text-input';
import { ConfirmModal } from '@/components/confirm-modal';
import { ExamStartModal } from '@/components/chat/exam-start-modal';
import { useCharacterSessions } from '@/features/chat/hooks/use-character-sessions';
import { useDeleteSession } from '@/features/chat/hooks/use-delete-session';
import { useStartChat } from '@/features/chat/hooks/use-start-chat';
import type { ChatSession } from '@/features/chat/types';

import { Heading } from '@/components/ui/heading';
import { Spinner } from '@/components/ui/spinner';
import { Text } from '@/components/ui/text';
import { VStack } from '@/components/ui/vstack';
import {
  BG,
  BORDER,
  CARD,
  MUTED,
  ORANGE,
  SURFACE,
  TEXT,
  TEXT2,
} from '@/constants/palette';
import { useCharacter } from '@/features/characters/hooks/use-character';
import { ERA_COLORS, ERA_HERO_BG, getCharacterImageUri } from '@/features/characters/types';
import { formatDate as formatViDate } from '@/lib/format';

type ActiveTab = 'info' | 'chat';

function formatDate(y?: number, m?: number, d?: number, bc?: boolean): string | null {
  if (!y) return null;
  const parts: string[] = [];
  if (d) parts.push(String(d).padStart(2, '0'));
  if (m) parts.push(String(m).padStart(2, '0'));
  parts.push(String(y));
  return parts.join('/') + (bc ? ' TCN' : '');
}

function formatSessionDate(value?: string) {
  if (!value) return '';
  return formatViDate(value, '');
}


export default function CharacterDetailScreen() {
  const { id }      = useLocalSearchParams<{ id: string }>();
  const resolvedId  = Array.isArray(id) ? id[0] : id;
  const router      = useRouter();
  const insets      = useSafeAreaInsets();

  const { data: char, isLoading, isError, refetch: refetchChar } = useCharacter(resolvedId ?? '');
  const { startChat: openChat, startExam, startingId } = useStartChat();
  const [examOpen, setExamOpen] = useState(false);
  const creatingFor = startingId;

  const [activeTab, setActiveTab]         = useState<ActiveTab>('info');
  const [searchQuery, setSearchQuery]     = useState('');
  const [pendingDelete, setPendingDelete] = useState<ChatSession | null>(null);

  const { data: sessions = [], isLoading: sessionsLoading, refetch: refetchSessions } = useCharacterSessions(char);

  const [refreshing, setRefreshing] = useState(false);
  async function onRefresh() {
    setRefreshing(true);
    try {
      await Promise.all([refetchChar(), refetchSessions()]);
    } finally {
      setRefreshing(false);
    }
  }

  const filteredSessions = sessions.filter((s) => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return true;
    return [s.sessionTitle, s.title, s.contextName, s.lastMessage]
      .filter(Boolean)
      .some((v) => v!.toLowerCase().includes(q));
  });

  const deleteSession = useDeleteSession();
  const deletingId = deleteSession.isPending ? deleteSession.variables : undefined;

  function deletePending(sessionId: string) {
    deleteSession.mutate(sessionId, {
      onSuccess: () => setPendingDelete(null),
      onError: (e) => Alert.alert('Lỗi', e.message || 'Không thể xoá cuộc trò chuyện'),
    });
  }

  function startChat(contextId: string, contextName: string) {
    if (char) void openChat(char, contextId, contextName);
  }

  async function beginExam(questionCount: number) {
    const first = char?.contexts?.[0];
    if (!char || !first) return;
    await startExam(char, first.contextId.id, first.name, questionCount);
    setExamOpen(false);
  }

  if (isLoading) {
    return (
      <View style={{ flex: 1, backgroundColor: 'transparent', alignItems: 'center', justifyContent: 'center' }}>
        <Spinner size="large" />
      </View>
    );
  }

  if (isError || !char) {
    return (
      <View style={{ flex: 1, backgroundColor: 'transparent', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 }}>
        <Heading size="md" className="mb-3 text-center">Không tìm thấy nhân vật</Heading>
        <TouchableOpacity onPress={() => router.back()}>
          <Text size="sm" className="text-primary-500 font-semibold">← Quay lại</Text>
        </TouchableOpacity>
      </View>
    );
  }

  const ec        = char.era ? ERA_COLORS[char.era] : null;
  const heroBg    = char.era ? ERA_HERO_BG[char.era] : CARD;
  const bornDate  = formatDate(char.bornYear,  char.bornMonth,  char.bornDay,  char.isBornBc);
  const deathDate = formatDate(char.deathYear, char.deathMonth, char.deathDay, char.isDeathBc);
  const imageUri  = getCharacterImageUri(char);
  const dateRange = [bornDate, deathDate].filter(Boolean).join('  –  ');

  return (
    <View style={{ flex: 1, backgroundColor: 'transparent' }}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{ paddingBottom: 84 }}
        keyboardShouldPersistTaps="handled"
        refreshControl={
          <RefreshControl refreshing={refreshing} onRefresh={() => void onRefresh()} tintColor={ORANGE} />
        }
      >
        {/* ── Hero image ─────────────────────────────────────── */}
        <View style={{ height: 360, width: '100%', backgroundColor: heroBg }}>
          {imageUri ? (
            <Image
              source={{ uri: imageUri }}
              style={{ width: '100%', height: '100%' }}
              contentFit="cover"
            />
          ) : (
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontSize: 130, fontWeight: '900', color: ec?.glow ?? TEXT, opacity: 0.14 }}>
                {char.name.charAt(0).toUpperCase()}
              </Text>
            </View>
          )}
        </View>

        {/* ── Name / title / dates ───────────────────────────── */}
        <VStack style={{ paddingHorizontal: 24, paddingTop: 28, alignItems: 'center' }}>
          <Heading size="3xl" style={{ textAlign: 'center', marginBottom: 8 }}>
            {char.name}
          </Heading>
          {char.title ? (
            <Text style={{ color: ORANGE, fontWeight: '600', textAlign: 'center', marginBottom: 4, fontSize: 15 }}>
              {char.title}
            </Text>
          ) : null}
          {dateRange ? (
            <Text style={{ color: ORANGE, textAlign: 'center', fontSize: 14 }}>
              {dateRange}
            </Text>
          ) : null}
        </VStack>

        {/* ── Tab bar ────────────────────────────────────────── */}
        <View style={{
          flexDirection: 'row',
          marginTop: 24,
          marginHorizontal: 24,
          backgroundColor: CARD,
          borderRadius: 10,
          padding: 4,
          borderWidth: 1,
          borderColor: BORDER,
        }}>
          {(['info', 'chat'] as ActiveTab[]).map((tab) => {
            const isActive = activeTab === tab;
            const label = tab === 'info' ? 'Thông tin' : `Trò chuyện${sessions.length > 0 ? ` (${sessions.length})` : ''}`;
            return (
              <TouchableOpacity
                key={tab}
                onPress={() => setActiveTab(tab)}
                activeOpacity={0.75}
                style={{
                  flex: 1,
                  paddingVertical: 10,
                  borderRadius: 10,
                  alignItems: 'center',
                  backgroundColor: isActive ? ORANGE : 'transparent',
                }}
              >
                <Text style={{
                  fontSize: 13,
                  fontWeight: '700',
                  color: isActive ? '#fff' : MUTED,
                }}>
                  {label}
                </Text>
              </TouchableOpacity>
            );
          })}
        </View>

        {/* ── Tab: Thông tin ─────────────────────────────────── */}
        {activeTab === 'info' ? (
          <VStack style={{ paddingHorizontal: 24, paddingTop: 20 }}>
            {char.contexts && char.contexts.length > 0 ? (
              <View style={{ width: '100%', marginBottom: 24, gap: 10 }}>
                {char.contexts.map((ctx) => (
                  <TouchableOpacity
                    key={ctx.contextId.id}
                    onPress={() => router.push({ pathname: '/context/[id]', params: { id: ctx.contextId.id } })}
                    activeOpacity={0.7}
                    style={{
                      flexDirection: 'row',
                      alignItems: 'center',
                      backgroundColor: SURFACE,
                      borderRadius: 10,
                      paddingVertical: 16,
                      paddingHorizontal: 16,
                      borderWidth: 1,
                      borderColor: `${ORANGE}33`,
                    }}
                  >
                    <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: ORANGE, marginRight: 12 }} />
                    <Text style={{ flex: 1, fontWeight: '600', fontSize: 14 }}>{ctx.name}</Text>
                    <ChevronRight size={18} color={ORANGE} />
                  </TouchableOpacity>
                ))}
              </View>
            ) : null}

            {char.background ? (
              <Text style={{ lineHeight: 24, fontSize: 15, alignSelf: 'stretch', marginBottom: 16 }}>
                {char.background}
              </Text>
            ) : null}

            {char.personality ? (
              <Text style={{ lineHeight: 24, fontSize: 15, alignSelf: 'stretch' }}>
                {char.personality}
              </Text>
            ) : null}
          </VStack>
        ) : null}

        {/* ── Tab: Trò chuyện ────────────────────────────────── */}
        {activeTab === 'chat' ? (
          <View style={{ paddingHorizontal: 16, paddingTop: 16 }}>
            {/* Search bar */}
            <View style={{
              flexDirection: 'row',
              alignItems: 'center',
              gap: 10,
              backgroundColor: CARD,
              borderRadius: 10,
              borderWidth: 1,
              borderColor: BORDER,
              paddingHorizontal: 14,
              marginBottom: 14,
              height: 46,
            }}>
              <Search size={16} color={MUTED} />
              <TextInput
                value={searchQuery}
                onChangeText={setSearchQuery}
                placeholder="Tìm kiếm cuộc trò chuyện..."
                placeholderTextColor={MUTED}
                style={{ flex: 1, color: TEXT, fontSize: 14 }}
                returnKeyType="search"
                clearButtonMode="while-editing"
              />
            </View>

            {/* Sessions list */}
            {sessionsLoading ? (
              <View style={{ paddingVertical: 40, alignItems: 'center' }}>
                <ActivityIndicator color={ORANGE} />
              </View>
            ) : filteredSessions.length === 0 ? (
              <View style={{ paddingVertical: 48, alignItems: 'center', gap: 8 }}>
                <Text style={{ color: TEXT, fontSize: 15, fontWeight: '700' }}>
                  {searchQuery ? 'Không tìm thấy kết quả' : 'Chưa có cuộc trò chuyện'}
                </Text>
                <Text style={{ color: MUTED, fontSize: 13, textAlign: 'center' }}>
                  {searchQuery
                    ? 'Thử từ khoá khác hoặc xoá bộ lọc'
                    : `Nhấn "Chat với ${char.name}" để bắt đầu`}
                </Text>
              </View>
            ) : (
              <View style={{ gap: 10 }}>
                {filteredSessions.map((session) => {
                  const title = session.sessionTitle ?? session.title ?? session.contextName ?? 'Cuộc trò chuyện';
                  const isDeleting = deletingId === session.id;
                  return (
                    <TouchableOpacity
                      key={session.id}
                      activeOpacity={0.75}
                      onPress={() =>
                        router.push({
                          pathname: '/chat/[sessionId]',
                          params: {
                            sessionId:        session.id,
                            characterId:      session.characterId,
                            contextId:        session.contextId,
                            characterName:    char.name,
                            characterImageUrl: getCharacterImageUri(char) ?? '',
                            characterModelUrl: char.modelUrl ?? '',
                            contextName:      session.contextName ?? '',
                          },
                        })
                      }
                      style={{
                        flexDirection: 'row',
                        alignItems: 'center',
                        gap: 12,
                        padding: 14,
                        borderRadius: 10,
                        backgroundColor: CARD,
                        borderWidth: 1,
                        borderColor: BORDER,
                      }}
                    >
                      <View style={{ flex: 1 }}>
                        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                          {session.mode === 'EXAM' ? (
                            <View style={{ borderWidth: 1, borderColor: ORANGE, borderRadius: 4, paddingHorizontal: 5, paddingVertical: 1 }}>
                              <Text style={{ color: ORANGE, fontSize: 10, fontWeight: '800' }}>VẤN ĐÁP</Text>
                            </View>
                          ) : null}
                          <Text style={{ flexShrink: 1, color: TEXT, fontSize: 14, fontWeight: '800' }} numberOfLines={1}>
                            {title}
                          </Text>
                        </View>
                        <Text style={{ color: MUTED, fontSize: 11, marginTop: 2 }} numberOfLines={1}>
                          {[session.contextName, formatSessionDate(session.lastMessageAt)].filter(Boolean).join(' · ')}
                        </Text>
                        {session.lastMessage ? (
                          <Text style={{ color: TEXT2, fontSize: 12, lineHeight: 17, marginTop: 5 }} numberOfLines={2}>
                            {session.lastMessage}
                          </Text>
                        ) : null}
                      </View>
                      <Pressable
                        hitSlop={10}
                        disabled={isDeleting}
                        onPress={(e) => { e.stopPropagation(); setPendingDelete(session); }}
                        style={({ pressed }) => ({
                          width: 34, height: 34, borderRadius: 10,
                          alignItems: 'center', justifyContent: 'center',
                          backgroundColor: 'rgba(220,38,38,0.08)',
                          opacity: pressed || isDeleting ? 0.6 : 1,
                        })}
                      >
                        {isDeleting
                          ? <ActivityIndicator size="small" color="#dc2626" />
                          : <Trash2 size={15} color="#dc2626" />}
                      </Pressable>
                    </TouchableOpacity>
                  );
                })}
              </View>
            )}
          </View>
        ) : null}
      </ScrollView>

      {/* ── Sticky back button ─────────────────────────────── */}
      <View style={{
        position: 'absolute', top: 0, left: 0, right: 0,
        paddingTop: insets.top,
        pointerEvents: 'box-none',
      }}>
        <View style={{ paddingHorizontal: 16, paddingTop: 8 }}>
          <TouchableOpacity
            onPress={() => router.back()}
            activeOpacity={0.7}
            style={{
              width: 44, height: 44, borderRadius: 22,
              backgroundColor: 'rgba(255,255,255,0.92)',
              alignItems: 'center', justifyContent: 'center',
            }}
          >
            <ArrowLeft size={20} color="#1c1917" />
          </TouchableOpacity>
        </View>
      </View>

      {/* ── Fixed CTA ─────────────────────────────────────── */}
      <View style={{
        position: 'absolute', bottom: 0, left: 0, right: 0,
        // Màn này nằm trong tab bar (đã tự chừa safe-area dưới) → không cộng insets.bottom nữa.
        paddingHorizontal: 20, paddingVertical: 10,
        backgroundColor: BG,
        borderTopWidth: 1, borderTopColor: BORDER,
      }}>
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <TouchableOpacity
            disabled={!!creatingFor || !char.contexts?.length}
            onPress={() => {
              const first = char.contexts?.[0];
              if (first) void startChat(first.contextId.id, first.name);
            }}
            activeOpacity={0.85}
            style={{
              flex: 1,
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              backgroundColor: ORANGE,
              borderRadius: 10,
              paddingVertical: 12,
              opacity: (creatingFor || !char.contexts?.length) ? 0.55 : 1,
            }}
          >
            {creatingFor && !examOpen ? (
              <ActivityIndicator color="#fff" size="small" />
            ) : (
              <MessageCircle size={18} color="#fff" strokeWidth={2} />
            )}
            <Text style={{ color: '#fff', fontWeight: '700', fontSize: 16, lineHeight: 20 }} numberOfLines={1}>
              Chat với {char.name}
            </Text>
          </TouchableOpacity>
          <TouchableOpacity
            disabled={!!creatingFor || !char.contexts?.length}
            onPress={() => setExamOpen(true)}
            activeOpacity={0.85}
            accessibilityLabel={`Vấn đáp với ${char.name}`}
            style={{
              flexDirection: 'row',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              borderWidth: 1.5,
              borderColor: ORANGE,
              borderRadius: 10,
              paddingVertical: 12,
              paddingHorizontal: 14,
              opacity: (creatingFor || !char.contexts?.length) ? 0.55 : 1,
            }}
          >
            <GraduationCap size={18} color={ORANGE} strokeWidth={2} />
            <Text style={{ color: ORANGE, fontWeight: '700', fontSize: 16, lineHeight: 20 }}>Vấn đáp</Text>
          </TouchableOpacity>
        </View>
      </View>

      <ExamStartModal
        visible={examOpen}
        characterName={char.name}
        loading={!!creatingFor}
        onClose={() => setExamOpen(false)}
        onStart={(n) => void beginExam(n)}
      />

      {/* ── Confirm delete modal ───────────────────────────── */}
      <ConfirmModal
        visible={!!pendingDelete}
        title="Xoá cuộc trò chuyện?"
        message="Cuộc trò chuyện này sẽ bị xoá vĩnh viễn và không thể khôi phục lại."
        cancelText="Huỷ"
        confirmText="Xoá"
        variant="danger"
        loading={deleteSession.isPending}
        icon={<Trash2 size={22} color="#dc2626" />}
        onCancel={() => setPendingDelete(null)}
        onConfirm={() => {
          if (pendingDelete && !deleteSession.isPending) deletePending(pendingDelete.id);
        }}
      />
    </View>
  );
}
