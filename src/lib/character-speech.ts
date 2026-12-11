import { File, Paths } from 'expo-file-system';
import { createAudioPlayer, setAudioModeAsync, type AudioPlayer } from 'expo-audio';
import { useSyncExternalStore } from 'react';

import { apiBinary } from '@/lib/api-client';
import { sanitizeForSpeech } from '@/lib/markdown-images';

/**
 * Giong doc cua nhan vat do BE tao (POST /chat/tts, tra ve WAV), giong het web:
 * moi thiet bi nghe cung mot giong, khong con dung Azure.
 */

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
/** BE nhan toi da 1000 ky tu moi lan; cat ngan hon de cau dau duoc doc som. */
const MIN_SEGMENT_LENGTH = 12;
const MAX_SEGMENT_LENGTH = 400;

let generation = 0;
let currentPlayer: AudioPlayer | null = null;
let audioModeReady = false;

// Tin nao dang duoc doc (vd. id tin nhan), de icon loa cua dung tin do bat — ca khi tu doc cau tra loi moi.
let speakingKey: string | null = null;
const keyListeners = new Set<() => void>();
function setSpeakingKey(key: string | null) {
  if (speakingKey === key) return;
  speakingKey = key;
  keyListeners.forEach((listener) => listener());
}

/** Key cua doan dang doc (truyen vao speakCharacter), null khi im lang. */
export function useSpeakingKey(): string | null {
  return useSyncExternalStore(
    (listener) => {
      keyListeners.add(listener);
      return () => {
        keyListeners.delete(listener);
      };
    },
    () => speakingKey,
  );
}

/** Tach cau tra loi thanh tung cau (giong splitSpeechSegments ben web). */
export function splitSpeechSegments(text: string): string[] {
  const sentences = text
    .replace(/^\s*-{3,}\s*$/gm, '\n')
    .split(/(?<=[.!?…])\s+|\n+/)
    .map((part) => part.trim())
    .filter((part) => part.length > 1);

  const segments: string[] = [];
  for (const sentence of sentences) {
    const last = segments[segments.length - 1];
    if (last !== undefined && (last.length < MIN_SEGMENT_LENGTH || last.length + sentence.length < 160)) {
      segments[segments.length - 1] = `${last} ${sentence}`;
    } else {
      segments.push(sentence);
    }
  }

  return segments.flatMap((segment) => {
    if (segment.length <= MAX_SEGMENT_LENGTH) return [segment];
    const pieces: string[] = [];
    let rest = segment;
    while (rest.length > MAX_SEGMENT_LENGTH) {
      const cut = Math.max(rest.lastIndexOf(',', MAX_SEGMENT_LENGTH), rest.lastIndexOf(' ', MAX_SEGMENT_LENGTH));
      const index = cut > 0 ? cut + 1 : MAX_SEGMENT_LENGTH;
      pieces.push(rest.slice(0, index).trim());
      rest = rest.slice(index).trim();
    }
    if (rest) pieces.push(rest);
    return pieces;
  });
}

function synthesize(characterId: string | null | undefined, text: string): Promise<ArrayBuffer> {
  return apiBinary('/chat/tts', {
    method: 'POST',
    // Khong co ID that thi BE doc bang giong mac dinh
    body: { characterId: characterId && UUID_PATTERN.test(characterId) ? characterId : null, text },
  });
}

/** Phat mot file WAV, resolve khi phat xong hoac bi dung. */
function play(buffer: ArrayBuffer, currentGeneration: number): Promise<void> {
  const file = new File(Paths.cache, `tts-${Date.now()}-${Math.random().toString(36).slice(2, 8)}.wav`);
  file.create();
  file.write(new Uint8Array(buffer));

  const player = createAudioPlayer(file.uri);
  currentPlayer = player;
  player.play();

  return new Promise<void>((resolve) => {
    let finished = false;
    let idleTicks = 0;
    const finish = () => {
      if (finished) return;
      finished = true;
      clearInterval(pollId);
      if (currentPlayer === player) currentPlayer = null;
      try {
        player.remove();
      } catch {
        // da giai phong
      }
      try {
        file.delete();
      } catch {
        // file tam, bo qua
      }
      resolve();
    };

    player.addListener('playbackStatusUpdate', (status) => {
      if (status.didJustFinish) finish();
    });

    // didJustFinish co the khong ban (audio ngan, hoac player bi stop giua chung):
    // poll de promise khong treo vinh vien.
    const pollId = setInterval(() => {
      if (currentGeneration !== generation) {
        finish();
        return;
      }
      try {
        if (player.playing) {
          idleTicks = 0;
          return;
        }
        idleTicks += 1;
        if (idleTicks >= 4) finish();
      } catch {
        finish();
      }
    }, 400);
  });
}

/**
 * Doc to mot doan text bang giong cua nhan vat (khong co ID thi giong mac dinh, vd. nguoi dan truyen).
 * Resolve true khi doc het, false khi bi dung giua chung.
 * Nem loi neu doan dau tien khong tai duoc, de man hinh bao cho nguoi dung.
 */
export async function speakCharacter(
  text: string,
  characterId?: string | null,
  key: string | null = null,
): Promise<boolean> {
  stopCharacterSpeech();
  const currentGeneration = generation;
  setSpeakingKey(key);
  try {
    return await speakSegments(text, characterId, currentGeneration);
  } finally {
    // Bi doan khac thay the thi doan do da dat key moi, khong xoa.
    if (currentGeneration === generation) setSpeakingKey(null);
  }
}

async function speakSegments(text: string, characterId: string | null | undefined, currentGeneration: number) {

  if (!audioModeReady) {
    await setAudioModeAsync({ playsInSilentMode: true });
    audioModeReady = true;
  }

  // Tin nhan chi co anh thi van doc 1 cau ngan: cac man hinh goi dang cho phat xong.
  const segments = splitSpeechSegments(sanitizeForSpeech(text) || 'Mời bạn xem hình ảnh.');
  if (segments.length === 0) return true;

  // Tai cau sau trong luc cau truoc dang phat.
  let next: Promise<ArrayBuffer> = synthesize(characterId, segments[0]);
  for (let i = 0; i < segments.length; i++) {
    let buffer: ArrayBuffer;
    try {
      buffer = await next;
    } catch (e) {
      if (i === 0) throw e;
      return false;
    }
    if (currentGeneration !== generation) return false;
    if (i + 1 < segments.length) {
      next = synthesize(characterId, segments[i + 1]);
      next.catch(() => {});
    }
    await play(buffer, currentGeneration);
    if (currentGeneration !== generation) return false;
  }
  return true;
}

export function stopCharacterSpeech(): void {
  generation += 1;
  setSpeakingKey(null);
  if (!currentPlayer) return;
  try {
    currentPlayer.pause();
    currentPlayer.remove();
  } catch {
    // player da bi giai phong
  }
  currentPlayer = null;
}
