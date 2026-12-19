import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Linking, StyleSheet, View } from 'react-native';
import { useFocusEffect } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView, type WebViewMessageEvent, type WebViewNavigation } from 'react-native-webview';
import { APP_HTML } from '../html';
import { getAccessToken, refreshSession } from '../lib/api';
import { API_URL } from '../lib/config';
import { useAuth } from '../lib/auth';

// react-native-webview 14 ships platform prop types that intersect into `never` under strict TypeScript,
// so the component is typed loosely here.
const Web = WebView as unknown as React.ComponentType<Record<string, unknown> & { ref?: React.Ref<WebView> }>;

/**
 * Screens that are not native yet. They run the existing page inside the app. The native app owns the sign-in:
 * the page gets a short-lived access token and asks the app for a new one when it expires. It never sees the
 * refresh token, so the two cannot rotate it against each other.
 */
export function ProtoWebView({ screen, ownHeader }: { screen: 'community' | 'toolkit' | 'profile' | 'bhakti'; ownHeader?: boolean }) {
  const insets = useSafeAreaInsets();
  const ref = useRef<WebView>(null);
  const { signOut } = useAuth();
  const [ready, setReady] = useState(false);
  // Fixed on first render. A later token is delivered through __ssTok, not by reloading.
  const first = useRef(getAccessToken() ?? '');

  const before = `
    window.__SS_API__=${JSON.stringify(API_URL)};
    window.__SS_NATIVE__=true;
    window.__SS_TAB=${JSON.stringify(screen)};
    try{localStorage.setItem('ss_at',${JSON.stringify(first.current)});localStorage.setItem('ss_rt','native');}catch(e){}
    document.addEventListener('DOMContentLoaded',function(){var st=document.createElement('style');st.textContent='#nav{display:none!important}body{padding-bottom:16px!important}';document.head.appendChild(st);});
    true;`;

  // Bring the page up to date with changes made in the native screens.
  useFocusEffect(
    useCallback(() => {
      ref.current?.injectJavaScript('window.__ssSync&&window.__ssSync();true;');
    }, []),
  );

  const onMessage = useCallback(
    async (e: WebViewMessageEvent) => {
      let m: any;
      try {
        m = JSON.parse(e.nativeEvent.data);
      } catch {
        return;
      }
      if (m.t === 'refresh') {
        let tok: string | null = null;
        try {
          if (await refreshSession()) tok = getAccessToken();
        } catch {
          tok = null; // offline: the page keeps its current screen and the person can retry
        }
        ref.current?.injectJavaScript(`window.__ssTok&&window.__ssTok(${JSON.stringify(tok)});true;`);
      } else if (m.t === 'signout' && !m.quiet) {
        signOut();
      }
    },
    [signOut],
  );

  const onRequest = useCallback((req: WebViewNavigation) => {
    const url = req.url;
    if (url === 'about:blank' || url.startsWith(API_URL) || url.startsWith('data:')) return true;
    Linking.openURL(url).catch(() => {});
    return false;
  }, []);

  return (
    <View style={[styles.root, { paddingTop: ownHeader ? 0 : insets.top }]}>
      <Web
        ref={ref}
        source={{ html: APP_HTML, baseUrl: API_URL }}
        injectedJavaScriptBeforeContentLoaded={before}
        onMessage={onMessage}
        originWhitelist={['*']}
        javaScriptEnabled
        domStorageEnabled
        setSupportMultipleWindows={false}
        onShouldStartLoadWithRequest={onRequest}
        onLoadEnd={() => setReady(true)}
        onContentProcessDidTerminate={() => ref.current?.reload()}
        onRenderProcessGone={() => ref.current?.reload()}
        bounces={false}
        overScrollMode="never"
        textZoom={100}
        mixedContentMode="never"
        style={styles.web}
        containerStyle={styles.web}
      />
      {!ready && (
        <View style={styles.loading} pointerEvents="none">
          <ActivityIndicator color="#f0903a" />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000000' },
  web: { flex: 1, backgroundColor: '#000000' },
  loading: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: '#000000' },
});
