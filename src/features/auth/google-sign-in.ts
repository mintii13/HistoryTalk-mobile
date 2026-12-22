import { AccessTokenRequest } from 'expo-auth-session';
import * as Google from 'expo-auth-session/providers/google';
import { Alert } from 'react-native';

import { authApi } from './api';
import { assertMobileRole } from './roles';
import { useAuthStore } from './store';

/**
 * Đăng nhập Google trên Android có 2 đường trả kết quả về app, chạy đua nhau:
 * - promptAsync() resolve "success" khi bắt được deep link chứa `code`. Nhưng polyfill của expo-web-browser
 *   trả "dismiss" nếu sự kiện app quay lại foreground đến trước deep link.
 * - Deep link đó cũng mở route /oauthredirect (expo-router), lúc này màn đăng nhập có thể đã unmount.
 * Trước đây chỉ đường 1 đổi `code` lấy token, nên khi "dismiss" thắng thì app về trang chủ mà chưa đăng nhập,
 * không báo gì. Giờ cả 2 đường gọi completeGoogleSignIn(); mỗi `code` chỉ xử lý một lần, đường nào tới trước thì làm.
 * Dữ liệu PKCE để ở module (không ở state của màn hình) nên vẫn còn khi màn đăng nhập đã unmount.
 */
interface PendingGoogleAuth {
  clientId: string;
  redirectUri: string;
  codeVerifier: string;
  state?: string;
}

let pending: PendingGoogleAuth | null = null;
const inflight = new Map<string, Promise<boolean>>();

/** Gọi ngay trước promptAsync(). */
export function setPendingGoogleAuth(value: PendingGoogleAuth) {
  pending = value;
}

function showError(message: string) {
  Alert.alert('Đăng nhập Google thất bại', message);
}

async function exchangeAndLogin(code: string, state?: string): Promise<boolean> {
  const auth = pending;
  if (!auth) {
    // VD Android tắt app trong lúc đang ở trình duyệt Google: mất dữ liệu PKCE, không đổi được code.
    showError('Phiên đăng nhập Google đã hết. Vui lòng bấm "Đăng nhập bằng Google" lại.');
    return false;
  }
  if (state && auth.state && state !== auth.state) {
    showError('Phản hồi từ Google không khớp với yêu cầu đăng nhập. Vui lòng thử lại.');
    return false;
  }
  try {
    const exchange = await new AccessTokenRequest({
      clientId: auth.clientId,
      code,
      redirectUri: auth.redirectUri,
      extraParams: { code_verifier: auth.codeVerifier },
    }).performAsync(Google.discovery);
    if (!exchange.idToken) throw new Error('Google không trả về thông tin tài khoản (ID token).');

    const data = await assertMobileRole(await authApi.googleLogin(exchange.idToken), authApi.logout);
    await useAuthStore.getState().setAuth(data);
    pending = null;
    return true;
  } catch (e: any) {
    showError(e?.message ?? 'Không thể đăng nhập bằng Google. Vui lòng thử lại.');
    return false;
  }
}

/** Đổi `code` lấy ID token, đăng nhập BE và lưu phiên. Không ném lỗi: tự báo lỗi, trả về true khi đã đăng nhập. */
export function completeGoogleSignIn(code: string, state?: string): Promise<boolean> {
  let task = inflight.get(code);
  if (!task) {
    task = exchangeAndLogin(code, state);
    inflight.set(code, task);
  }
  return task;
}

/** Google trả lỗi trong redirect (VD người dùng từ chối quyền). */
export function reportGoogleRedirectError(error: string, description?: string) {
  pending = null;
  if (error === 'access_denied') return; // người dùng tự huỷ
  showError(description || error);
}
