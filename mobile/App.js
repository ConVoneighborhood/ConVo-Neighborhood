// ConVo Neighborhood phone app: the CVN portal inside a native Android / iPhone app.
// Everything you build on the portal shows up here automatically: workstations, messages,
// video calls (camera + microphone), Present, the Library and more.
import { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Linking, StyleSheet, Text, TouchableOpacity, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { WebView } from 'react-native-webview';
import * as WebBrowser from 'expo-web-browser';
import * as ExpoLinking from 'expo-linking';

const SITE = 'https://convo-neighborhood.vercel.app';
const HOME = `${SITE}/dashboard`;
const OUR_HOSTS = ['convo-neighborhood.vercel.app', 'convo-neighborhood-portal.vercel.app', 'convoneighborhood.com', 'www.convoneighborhood.com'];
const SUPABASE_HOST = 'kdctghthbbdcnbvkdzdp.supabase.co';

const hostOf = (u) => { try { return new URL(u).host; } catch { return ''; } };

export default function App() {
  const web = useRef(null);
  const [canGoBack, setCanGoBack] = useState(false);
  const [offline, setOffline] = useState(false);

  const go = useCallback((url) => {
    web.current?.injectJavaScript(`window.location.href = ${JSON.stringify(url)}; true;`);
  }, []);

  // Google sign-in comes back as cvnapp://auth-callback?to=/auth/callback?...&code=...
  // The app finishes the sign-in inside itself, so the portal session lives in the app.
  const finishSignIn = useCallback((url) => {
    if (!url || !url.startsWith('cvnapp://auth-callback')) return false;
    const { queryParams = {} } = ExpoLinking.parse(url);
    const to = typeof queryParams.to === 'string' && queryParams.to.startsWith('/') ? queryParams.to : '/auth/callback';
    const rest = Object.entries(queryParams).filter(([k]) => k !== 'to')
      .map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(String(v))}`).join('&');
    go(`${SITE}${to}${to.includes('?') ? '&' : '?'}${rest}`);
    return true;
  }, [go]);

  // Links that open the app (e.g. after Google sign-in on Android).
  useEffect(() => {
    const sub = Linking.addEventListener('url', ({ url }) => finishSignIn(url));
    Linking.getInitialURL().then((url) => url && finishSignIn(url));
    return () => sub.remove();
  }, [finishSignIn]);

  // Android back button goes back inside the portal.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (canGoBack) { web.current?.goBack(); return true; }
      return false;
    });
    return () => sub.remove();
  }, [canGoBack]);

  const onShouldStart = useCallback((req) => {
    const { url } = req;
    if (req.isTopFrame === false) return true; // PDFs and embeds inside a page
    if (url.startsWith('cvnapp://')) { finishSignIn(url); return false; }
    const host = hostOf(url);
    // Google blocks sign-in inside apps, so it opens in the phone's secure browser, then returns to the app.
    if ((host === SUPABASE_HOST && url.includes('/auth/v1/authorize')) || host === 'accounts.google.com') {
      WebBrowser.openAuthSessionAsync(url, 'cvnapp://auth-callback').then((r) => { if (r.type === 'success') finishSignIn(r.url); });
      return false;
    }
    if (OUR_HOSTS.includes(host) || url.startsWith('about:') || url.startsWith('blob:') || url.startsWith('data:')) return true;
    // Everything else (Google Docs, payment links, mail, phone numbers…) opens outside the app.
    Linking.openURL(url).catch(() => {});
    return false;
  }, [finishSignIn]);

  return (
    <SafeAreaProvider>
      <SafeAreaView style={styles.safe} edges={['top', 'left', 'right']}>
        <StatusBar style="light" />
        {offline ? (
          <View style={styles.center}>
            <Text style={styles.title}>You’re offline</Text>
            <Text style={styles.text}>Check your internet connection and try again.</Text>
            <TouchableOpacity style={styles.btn} onPress={() => { setOffline(false); web.current?.reload(); }}>
              <Text style={styles.btnText}>Try again</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <WebView
            ref={web}
            source={{ uri: HOME }}
            applicationNameForUserAgent="CVNApp/1.0"
            originWhitelist={['https://*', 'http://*', 'cvnapp://*', 'about:*', 'blob:*', 'data:*']}
            javaScriptEnabled
            domStorageEnabled
            sharedCookiesEnabled
            thirdPartyCookiesEnabled
            allowsInlineMediaPlayback
            mediaPlaybackRequiresUserAction={false}
            mediaCapturePermissionGrantType="grant"
            allowsBackForwardNavigationGestures
            allowFileAccess
            setSupportMultipleWindows={false}
            pullToRefreshEnabled
            startInLoadingState
            renderLoading={() => <View style={styles.center}><ActivityIndicator size="large" color="#f6d36b" /></View>}
            onNavigationStateChange={(s) => setCanGoBack(s.canGoBack)}
            onShouldStartLoadWithRequest={onShouldStart}
            onError={() => setOffline(true)}
            style={styles.web}
          />
        )}
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: '#2a1a0c' },
  web: { flex: 1, backgroundColor: '#fbf3e1' },
  center: { ...StyleSheet.absoluteFillObject, alignItems: 'center', justifyContent: 'center', backgroundColor: '#2a1a0c', padding: 24 },
  title: { color: '#f6d36b', fontSize: 24, fontWeight: '800', marginBottom: 8 },
  text: { color: '#fbf3e1', fontSize: 16, textAlign: 'center', marginBottom: 16 },
  btn: { backgroundColor: '#e8701a', paddingVertical: 12, paddingHorizontal: 24, borderRadius: 999 },
  btnText: { color: '#fff', fontSize: 16, fontWeight: '700' },
});
