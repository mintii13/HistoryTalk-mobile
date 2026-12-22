import { useEffect, useRef } from 'react';
import { ActivityIndicator, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';

import { Text } from '@/components/ui/text';
import { BG, MUTED, ORANGE } from '@/constants/palette';
import { completeGoogleSignIn, reportGoogleRedirectError } from '@/features/auth/google-sign-in';

const first = (v?: string | string[]) => (Array.isArray(v) ? v[0] : v);

// Đích đến của redirect_uri sau khi Google OAuth hoàn tất (xem use-google-auth.ts). OS gửi Intent của URI này về
// app nên expo-router mở route này (thiếu file thì hiện "Unmatched Route"). URI mang theo `code` của Google:
// đổi nó lấy phiên đăng nhập ngay tại đây, vì trên Android promptAsync() có thể đã trả "dismiss" và bỏ qua `code`
// (xem google-sign-in.ts). Xong thì về "/", layout của (app)/(auth) tự chuyển tiếp theo trạng thái đăng nhập.
export default function OAuthRedirectScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ code?: string; state?: string; error?: string; error_description?: string }>();
  const code = first(params.code);
  const state = first(params.state);
  const error = first(params.error);
  const errorDescription = first(params.error_description);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    void (async () => {
      if (error) reportGoogleRedirectError(error, errorDescription);
      else if (code) await completeGoogleSignIn(code, state);
      router.replace('/');
    })();
  }, [code, state, error, errorDescription, router]);

  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, backgroundColor: BG }}>
      <ActivityIndicator size="large" color={ORANGE} />
      {code ? <Text style={{ color: MUTED, fontSize: 14 }}>Đang đăng nhập bằng Google...</Text> : null}
    </View>
  );
}
