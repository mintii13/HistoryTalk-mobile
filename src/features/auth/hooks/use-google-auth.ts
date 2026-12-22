import { makeRedirectUri } from 'expo-auth-session';
import * as Google from 'expo-auth-session/providers/google';
import * as WebBrowser from 'expo-web-browser';
import { useState } from 'react';
import { Alert, Platform } from 'react-native';
import { useRouter } from 'expo-router';

import { completeGoogleSignIn, setPendingGoogleAuth } from '../google-sign-in';

WebBrowser.maybeCompleteAuthSession();

const androidClientId = process.env.EXPO_PUBLIC_GOOGLE_ANDROID_CLIENT_ID;
const iosClientId = process.env.EXPO_PUBLIC_GOOGLE_IOS_CLIENT_ID;

// Google's Android/iOS OAuth client types don't accept an arbitrary redirect_uri
// (that's why the console shows "Custom URI scheme: not recommended for Android
// clients") — they only accept the "reversed client ID" scheme, e.g.
// "32246262095-xxx.apps.googleusercontent.com" -> "com.googleusercontent.apps.32246262095-xxx".
// This matches the intentFilters scheme registered in app.json. Any other custom
// scheme (app scheme, package name, ...) gets a 400 invalid_request from Google.
function reversedClientId(clientId?: string): string | undefined {
  return clientId?.split('.').reverse().join('.');
}

export function useGoogleAuth() {
  const router = useRouter();
  const [isPending, setIsPending] = useState(false);
  const nativeClientId = Platform.OS === 'ios' ? iosClientId : androidClientId;
  const redirectUri = makeRedirectUri({ native: `${reversedClientId(nativeClientId)}:/oauthredirect` });

  const [request, , promptAsync] = Google.useIdTokenAuthRequest({
    webClientId: process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID,
    androidClientId,
    iosClientId,
    redirectUri,
  });

  // Trên native, useIdTokenAuthRequest vẫn dùng response_type=code: promptAsync() chỉ trả `code`, id_token có sau
  // bước đổi code. Việc đổi code + đăng nhập BE nằm ở google-sign-in.ts, dùng chung với route /oauthredirect
  // (đường còn lại mà Google trả kết quả về app), xem giải thích ở đó.
  const signInWithGoogle = async () => {
    if (!request?.codeVerifier || !nativeClientId) {
      Alert.alert('Đăng nhập Google', 'Chưa sẵn sàng đăng nhập bằng Google, vui lòng thử lại sau giây lát.');
      return;
    }
    setPendingGoogleAuth({
      clientId: nativeClientId,
      redirectUri,
      codeVerifier: request.codeVerifier,
      state: request.state,
    });
    setIsPending(true);
    try {
      const result = await promptAsync();
      if (result.type === 'error') {
        Alert.alert('Đăng nhập Google thất bại', result.error?.message ?? result.params?.error ?? 'Vui lòng thử lại.');
        return;
      }
      // "dismiss"/"cancel": người dùng đóng trình duyệt, hoặc deep link đến sau — khi đó /oauthredirect xử lý.
      if (result.type !== 'success' || !result.params.code) return;
      if (await completeGoogleSignIn(result.params.code, result.params.state)) router.replace('/');
    } finally {
      setIsPending(false);
    }
  };

  return {
    signInWithGoogle,
    isReady: !!request,
    isPending,
    error: null as Error | null,
  };
}
