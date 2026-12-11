import { create } from 'axios';

import { authApi } from '@/features/auth/api';
import { reportPlatformLock } from '@/features/auth/platform-lock';
import { useAuthStore } from '@/features/auth/store';

export const BASE_URL = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:8080/Historical-tell/api/v1';

const http = create({ baseURL: BASE_URL, validateStatus: () => true });

interface ApiClientOptions {
  method?: string;
  body?: unknown;
  headers?: Record<string, string>;
  skipAuth?: boolean;
}

export interface PaginationMeta {
  page: number;
  size: number;
  totalElements: number;
  totalPages: number;
  hasNext: boolean;
  hasPrevious: boolean;
}

/** Loi tu API, giu lai HTTP status de man hinh phan biet 403/404/409... */
export class ApiError extends Error {
  status: number;
  /** Ma loi BE gan o dau message, vd. AI_QUOTA_EXCEEDED. */
  code?: string;
  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

/** BE gan ma loi o dau message, vd. "AI_QUOTA_EXCEEDED: ..." — bo ma de hien cho nguoi dung. */
const ERROR_CODE_PREFIX = /^\s*([A-Z][A-Z_]+[A-Z])\s*:\s*/;

export function stripErrorCode(message: string) {
  return message.replace(ERROR_CODE_PREFIX, '');
}

export function errorCodeOf(message: string): string | undefined {
  return ERROR_CODE_PREFIX.exec(message)?.[1];
}

function extractJson(data: unknown, status: number, path: string): any {
  if (data === '' || data === undefined || data === null) return null;
  if (typeof data === 'string') {
    const preview = data.replace(/\s+/g, ' ').trim().slice(0, 120);
    throw new ApiError(`API trả về dữ liệu không phải JSON (${status}) tại ${BASE_URL}${path}: ${preview}`, status);
  }
  return data;
}

function firstFieldError(json: any): string | undefined {
  const errors = json?.errors;
  if (!errors || typeof errors !== 'object') return undefined;
  const first = Object.values(errors)[0];
  return Array.isArray(first) ? String(first[0] ?? '') || undefined : first ? String(first) : undefined;
}

// BE xoay vong refresh token (RTR): dung lai token cu se bi coi la reuse va huy ca phien.
// Nhieu request 401 cung luc phai dung chung 1 luot refresh thay vi moi request tu refresh.
let refreshInFlight: Promise<void> | null = null;

function refreshSession(storedRefresh: string): Promise<void> {
  if (!refreshInFlight) {
    refreshInFlight = authApi
      .refreshToken(storedRefresh)
      .then((tokens) => useAuthStore.getState().updateTokens(tokens.accessToken, tokens.refreshToken))
      .finally(() => {
        refreshInFlight = null;
      });
  }
  return refreshInFlight;
}

async function request(path: string, options: ApiClientOptions, binary = false): Promise<any> {
  const { skipAuth = false, method = 'GET', body, headers } = options;

  const doRequest = async () => {
    const token = useAuthStore.getState().accessToken;
    return http.request({
      url: path,
      method,
      data: body,
      ...(binary ? { responseType: 'arraybuffer' as const, timeout: 60000 } : {}),
      headers: {
        'Content-Type': 'application/json',
        ...(token && !skipAuth ? { Authorization: `Bearer ${token}` } : {}),
        ...headers,
      },
    });
  };

  const sentToken = useAuthStore.getState().accessToken;
  let res = await doRequest();

  // Khach (chua dang nhap) goi endpoint can token: bao can dang nhap, khong bao "het phien".
  if (res.status === 401 && !skipAuth && !useAuthStore.getState().isAuthenticated) {
    throw new ApiError('Bạn cần đăng nhập để sử dụng tính năng này.', 401);
  }

  // Token hết hạn → thử refresh
  if (res.status === 401 && !skipAuth) {
    const storedRefresh = useAuthStore.getState().refreshToken;
    if (storedRefresh) {
      try {
        // Request khac da refresh xong trong luc request nay dang bay → chi can goi lai voi token moi.
        if (useAuthStore.getState().accessToken === sentToken) await refreshSession(storedRefresh);
        res = await doRequest();
      } catch {
        void useAuthStore.getState().logout('expired');
        throw new ApiError('Phiên đăng nhập hết hạn. Vui lòng đăng nhập lại.', 401);
      }
    } else {
      void useAuthStore.getState().logout('expired');
      throw new ApiError('Phiên đăng nhập hết hạn. Vui lòng đăng nhập lại.', 401);
    }
  }

  const ok = res.status >= 200 && res.status < 300;
  if (binary && ok) return res.data as ArrayBuffer;
  // Loi cua request nhi phan van la JSON, chi la nhan ve dang byte.
  const data = binary ? parseBinaryError(res.data) : res.data;
  const json = extractJson(data, res.status, path);
  if (!ok) {
    const message = typeof json?.message === 'string' ? json.message : '';
    // Tai khoan bi vo hieu hoa / truong het han goi: khoa toan app giong web.
    if (res.status === 403) reportPlatformLock(message);
    throw new ApiError(
      firstFieldError(json) ?? (message ? stripErrorCode(message) : 'Yêu cầu thất bại'),
      res.status,
      errorCodeOf(message),
    );
  }
  return json;
}

function parseBinaryError(data: unknown): unknown {
  if (!(data instanceof ArrayBuffer) || data.byteLength === 0) return null;
  try {
    return JSON.parse(new TextDecoder().decode(data));
  } catch {
    return null;
  }
}

/** Goi endpoint tra ve file (vd. /chat/tts tra WAV), van tu lam moi token khi 401. */
export async function apiBinary(path: string, options: ApiClientOptions = {}): Promise<ArrayBuffer> {
  return request(path, options, true);
}

export async function apiClient<T>(path: string, options: ApiClientOptions = {}): Promise<T> {
  const json = await request(path, options);
  return json?.data as T;
}

/** Giong apiClient nhung giu ca `pagination` cua envelope (vd. /student/assignments). */
export async function apiClientWithMeta<T>(
  path: string,
  options: ApiClientOptions = {},
): Promise<{ data: T; pagination: PaginationMeta | null }> {
  const json = await request(path, options);
  return { data: json?.data as T, pagination: (json?.pagination as PaginationMeta | undefined) ?? null };
}
