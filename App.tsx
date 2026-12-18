import React, { useCallback, useRef, useState } from 'react';
import { ActivityIndicator, Linking, StyleSheet, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { WebView, type WebViewNavigation } from 'react-native-webview';
import { APP_HTML } from './src/html';

// Placeholder origin. It gives the embedded app one stable place to keep its saved
// settings (favourites, Deeksha progress). Replace it with your real domain later.
// react-native-webview 14 ships platform prop types that intersect into `never` under
// strict TypeScript, so the component is typed loosely here. The props are documented at
// https://github.com/react-native-webview/react-native-webview
const Web = WebView as unknown as React.ComponentType<Record<string, unknown> & { ref?: React.Ref<WebView> }>;

// The server the app talks to. Set EXPO_PUBLIC_API_URL when you start or build the app, for example
// EXPO_PUBLIC_API_URL=https://api.example.com. Leave it empty to run on the built-in sample data.
// When it is set, the page is loaded with the server's own address as its origin, so no cross-origin
// (CORS) setup is needed for the app itself.
const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? '').replace(/\/$/, '');
const APP_ORIGIN = API_URL || 'https://app.swamisaranam.example';

function Shell() {
  const insets = useSafeAreaInsets();
  const ref = useRef<WebView>(null);
  const [ready, setReady] = useState(false);

  // Links that leave the app (WhatsApp share, websites) open outside it.
  const onRequest = useCallback((req: WebViewNavigation) => {
    const url = req.url;
    if (url === 'about:blank' || url.startsWith(APP_ORIGIN) || url.startsWith('data:')) return true;
    Linking.openURL(url).catch(() => {});
    return false;
  }, []);

  return (
    <View style={[styles.root, { paddingTop: insets.top, paddingBottom: insets.bottom }]}>
      <StatusBar style="light" />
      <Web
        ref={ref}
        source={{ html: APP_HTML, baseUrl: APP_ORIGIN }}
        injectedJavaScriptBeforeContentLoaded={`window.__SS_API__=${JSON.stringify(API_URL)};true;`}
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
        allowsInlineMediaPlayback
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

export default function App() {
  return (
    <SafeAreaProvider>
      <Shell />
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#000000' },
  web: { flex: 1, backgroundColor: '#000000' },
  loading: { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: '#000000' },
});
