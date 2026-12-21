import { useCallback, useState } from 'react';
import { Alert, Pressable, Share as RNShare, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import MaterialCommunityIcons from '@expo/vector-icons/MaterialCommunityIcons';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import { ApiError, api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useChangeLanguage } from '../../lib/language';
import { useT } from '../../i18n';
import { deekshaCount, fmtDay, SHARE_KEYS, type Association, type DeekshaView } from '../../lib/profile';
import { Btn, Card, Chip, ErrorText, Field, H1, Screen, Sub, SwitchRow } from '../../components/ui';
import { C, SP } from '../../lib/theme';
import { langLabel, type PoojaLang } from '../../lib/pooja-lang';
import { CityField } from '../../components/CityField';
import { LangSheet } from '../../components/LangSheet';
import { JourneyCard } from '../../components/JourneyCard';

/** Deekshas (earlier ones, completed and current) a Swami needs before Become a Guru Swamy shows. Same as the server's. */
const MIN_GURU_DEEKSHAS = 5;

type Notify = { pooja: boolean; niyamam: boolean; deeksha: boolean; request: boolean };

export default function Profile() {
  const { me, reload, signOut } = useAuth();
  const { t, lang: pref } = useT();
  const changeLanguage = useChangeLanguage();
  const [langOpen, setLangOpen] = useState(false);
  const swami = me?.role === 'SWAMI';
  const guru = me?.role === 'GURUSWAMI';
  const admin = me?.role === 'ADMIN';

  const [view, setView] = useState<DeekshaView | null>(null);
  const [assoc, setAssoc] = useState<Association | null>(null);
  const [notify, setNotify] = useState<Notify | null>(null);
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const [city, setCity] = useState('');
  const [placeId, setPlaceId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const load = useCallback(async () => {
    setBusy(true);
    try {
      await reload().catch(() => {});
      if (!admin) setView(await api<DeekshaView>('GET', '/deeksha'));
      if (swami) setAssoc((await api<Association[]>('GET', '/associations'))[0] ?? null);
      setErr('');
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : t.couldNotLoad);
    } finally {
      setBusy(false);
    }
  }, [admin, swami, reload, t.couldNotLoad]);
  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const n = view ? deekshaCount(view) : 0;
  const offApp = view?.active?.guruTags?.find((g) => !g.to && !g.code) ?? null;
  const notif: Notify = notify ?? me?.guru?.notify ?? { pooja: true, niyamam: true, deeksha: true, request: true };

  const saveDetails = async () => {
    const nm = name.trim();
    if (!nm) return;
    try {
      await api('PATCH', '/me', { displayName: nm, city: city.trim(), placeId });
      await reload();
      setEditing(false);
      setErr('');
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : t.couldNotSave);
    }
  };
  const setLang = async (l: PoojaLang) => {
    setLangOpen(false);
    try {
      await changeLanguage(l); // every screen follows the profile's language
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : t.couldNotSave);
    }
  };
  const setNotif = async (k: keyof Notify, v: boolean) => {
    const before = notif;
    setNotify({ ...notif, [k]: v });
    const field = { pooja: 'notifyPooja', niyamam: 'notifyNiyamam', deeksha: 'notifyDeeksha', request: 'notifyRequest' }[k];
    try {
      await api('PATCH', '/guru/profile', { [field]: v });
    } catch (e) {
      setNotify(before);
      setErr(e instanceof ApiError ? e.message : t.couldNotSave);
    }
  };
  const cancelLink = () =>
    Alert.alert(assoc?.status === 'ACTIVE' ? t.leaveQ : t.cancelRequest, assoc?.status === 'ACTIVE' ? t.leaveBody : '', [
      { text: t.cancel, style: 'cancel' },
      {
        text: assoc?.status === 'ACTIVE' ? t.leave : t.cancelRequest,
        style: 'destructive',
        onPress: async () => {
          try {
            await api('DELETE', `/associations/${assoc!.id}`);
            setAssoc(null);
          } catch (e) {
            setErr(e instanceof ApiError ? e.message : t.couldNotSave);
          }
        },
      },
    ]);
  const deleteAccount = () =>
    Alert.alert(t.deleteTitle, t.deleteBody, [
      { text: t.keepAccount, style: 'cancel' },
      {
        text: t.delete,
        style: 'destructive',
        onPress: async () => {
          try {
            await api('DELETE', '/me');
            await signOut();
          } catch (e) {
            setErr(e instanceof ApiError ? e.message : t.couldNotSave);
          }
        },
      },
    ]);

  const app = me?.application;
  return (
    <Screen onRefresh={load} refreshing={busy}>
      <H1>{t.profile}</H1>
      <ErrorText>{err}</ErrorText>

      {/* Who you are. A verified Guruswami gets one card with their details, the verified badge and their code. */}
      {guru && me?.guru && !editing ? (
        <View style={styles.guruCard}>
          <LinearGradient colors={['rgba(212,173,85,0.2)', 'rgba(240,144,58,0.05)', 'rgba(0,0,0,0)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={StyleSheet.absoluteFill} />
          <View style={styles.who}>
            <View style={styles.guruAvatar} accessibilityElementsHidden importantForAccessibility="no">
              <Text style={styles.guruAvatarText}>{(me.displayName || 'G').slice(0, 1).toUpperCase()}</Text>
              <View style={styles.tick}>
                <MaterialCommunityIcons name="check-decagram" size={20} color={C.gold} />
              </View>
            </View>
            <View style={{ flex: 1, gap: 4 }}>
              <Text style={styles.guruName}>{me.displayName || t.guruswami}</Text>
              <View style={styles.verifiedPill} accessibilityRole="text">
                <MaterialCommunityIcons name="shield-check" size={15} color="#000" />
                <Text style={styles.verifiedText}>{t.verifiedGuru}</Text>
              </View>
              {!!(me.city || me.phone) && <Sub>{[me.city, me.phone].filter(Boolean).join(' · ')}</Sub>}
            </View>
          </View>

          <View style={styles.codeBox}>
            <Text style={styles.codeLabel}>{t.guruswamiCodeLabel}</Text>
            <Text selectable style={styles.code}>
              {me.guru.code}
            </Text>
          </View>
          {!me.guru.active && <Text style={styles.warn}>{t.deactivatedByAdmin}</Text>}

          <Btn title={t.openToolkit} onPress={() => router.navigate('/toolkit')} />
          <View style={styles.btnRow}>
            <View style={{ flex: 1 }}>
              <Btn title={t.shareCode} kind="ghost" onPress={() => RNShare.share({ message: t.shareCodeText(me.guru!.code) }).catch(() => {})} />
            </View>
            <View style={{ flex: 1 }}>
              <Btn
                title={t.editDetails}
                kind="ghost"
                onPress={() => {
                  setName(me.displayName ?? '');
                  setCity(me.city ?? '');
                  setPlaceId(me.placeId ?? null);
                  setEditing(true);
                }}
              />
            </View>
          </View>
        </View>
      ) : (
      <Card>
        {editing ? (
          <>
            <Text style={styles.cardTitle}>{t.yourDetails}</Text>
            <Field label={t.name} value={name} onChangeText={setName} maxLength={80} />
            <CityField label={t.cityTown} value={city} placeId={placeId} onChange={(c, id) => { setCity(c); setPlaceId(id); }} />
            <View style={styles.row}>
              <View style={{ flex: 1 }}>
                <Btn title={t.cancel} kind="ghost" onPress={() => setEditing(false)} />
              </View>
              <View style={{ flex: 1 }}>
                <Btn title={t.save} onPress={saveDetails} disabled={!name.trim()} />
              </View>
            </View>
          </>
        ) : (
          <>
            <View style={styles.who}>
              <View style={styles.avatar} accessibilityElementsHidden importantForAccessibility="no">
                <Text style={styles.avatarText}>{(me?.displayName || 'S').slice(0, 1).toUpperCase()}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.cardTitle}>{me?.displayName || t.swami}</Text>
                <Sub>{[me?.city, me?.phone].filter(Boolean).join(' · ')}</Sub>
              </View>
            </View>
            <Btn
              title={t.editDetails}
              kind="ghost"
              onPress={() => {
                setName(me?.displayName ?? '');
                setCity(me?.city ?? '');
                setPlaceId(me?.placeId ?? null);
                setEditing(true);
              }}
            />
          </>
        )}
      </Card>
      )}

      {/* My Ayyappa Journey */}
      {view && n > 0 && <JourneyCard view={view} />}
      {view && n === 0 && (
        <Card style={{ borderColor: C.gold }}>
          <Text style={styles.cat}>{t.myJourney}</Text>
          <Text style={styles.cardTitle}>{t.journeyStarts}</Text>
          <Sub>{t.journeyStartsSub}</Sub>
          <Btn title={t.startDeeksha} onPress={() => router.push('/start-deeksha')} />
          <Btn title={t.doneBefore} kind="ghost" onPress={() => router.push('/journey')} />
        </Card>
      )}

      {/* My Guruswami (Swamis) */}
      {swami && (
        <Card>
          <View style={styles.rowBetween}>
            <Text style={styles.cardTitle}>{t.myGuruswami}</Text>
            {assoc && <Chip text={assoc.status === 'ACTIVE' ? t.active : t.requested} tone={assoc.status === 'ACTIVE' ? 'ok' : 'gold'} />}
          </View>
          {!assoc ? (
            <>
              {/* A Guruswami not on the app, tagged on the current Deeksha, is still the Swami's Guruswami. */}
              {offApp ? (
                <>
                  <Text style={[styles.body, { fontWeight: '700' }]}>{offApp.name}</Text>
                  <Sub style={{ fontSize: 14 }}>{t.offAppGuru}</Sub>
                </>
              ) : null}
              <Sub>{t.findGuruSub}</Sub>
              <Btn title={t.findGuru} onPress={() => router.push('/join-guru')} />
            </>
          ) : (
            <>
              <View style={styles.row}>
                <Text style={[styles.body, { fontWeight: '700' }]}>{assoc.guru.name}</Text>
                <Chip text={t.verified} tone="gold" />
              </View>
              {assoc.status === 'ACTIVE' ? (
                <>
                  <Sub>{t.sharingN(SHARE_KEYS.filter((k) => assoc.share[k]).length, SHARE_KEYS.length)}</Sub>
                  <Btn title={t.detailsAndSharing} onPress={() => router.push('/my-guru')} />
                  <Btn title={t.leave} kind="ghost" onPress={cancelLink} />
                </>
              ) : (
                <>
                  <Sub>{t.waitingApproval}</Sub>
                  <Btn title={t.cancelRequest} kind="ghost" onPress={cancelLink} />
                </>
              )}
            </>
          )}
        </Card>
      )}

      {/* A Swami: the way to apply to be a Guruswami */}
      {/* Becoming a Guru Swamy is offered from the 5th Deeksha on. An application already made always shows its status. */}
      {swami && ((app && app.status !== 'APPROVED') || n >= MIN_GURU_DEEKSHAS) && (
        <Card>
          {!app || app.status === 'APPROVED' ? (
            <>
              <Text style={styles.cardTitle}>{t.becomeGuru}</Text>
              <Sub>{t.becomeGuruSub}</Sub>
              <Btn title={t.becomeGuru} kind="ghost" onPress={() => router.push('/apply-guru')} />
            </>
          ) : (
            <>
              <View style={styles.rowBetween}>
                <Text style={styles.cardTitle}>{t.guruApplication}</Text>
                <Chip text={app.status === 'SUBMITTED' ? t.underReview : app.status === 'MORE_INFO' ? t.needsMoreInfo : t.rejected} tone={app.status === 'REJECTED' ? 'bad' : 'gold'} />
              </View>
              {app.status === 'SUBMITTED' && (
                <Sub>
                  {app.submittedAt ? t.submittedOn(fmtDay(String(app.submittedAt).slice(0, 10), t)) + ' ' : ''}
                  {t.reviewingSub}
                </Sub>
              )}
              {app.status !== 'SUBMITTED' && !!app.decisionNote && (
                <Text style={styles.body}>
                  <Text style={{ fontWeight: '700' }}>{app.status === 'MORE_INFO' ? t.reviewerMessage : t.reason}</Text> {app.decisionNote}
                </Text>
              )}
              {app.status === 'MORE_INFO' && <Btn title={t.updateResubmit} onPress={() => router.push('/apply-guru')} />}
              {app.status === 'REJECTED' && <Btn title={t.submitNew} onPress={() => router.push('/apply-guru')} />}
            </>
          )}
        </Card>
      )}

      {/* Language */}
      <Card>
        <Text style={styles.cardTitle}>{t.language}</Text>
        <Pressable accessibilityRole="button" accessibilityLabel={`${t.language}: ${langLabel(pref)}`} onPress={() => setLangOpen(true)} style={({ pressed }) => [styles.langRow, pressed && { opacity: 0.7 }]}>
          <Ionicons name="language" size={22} color={C.gold} />
          <Text style={styles.langValue}>{langLabel(pref)}</Text>
          <Ionicons name="chevron-forward" size={20} color={C.muted} />
        </Pressable>
      </Card>
      <LangSheet visible={langOpen} value={pref} title={t.language} onPick={setLang} onClose={() => setLangOpen(false)} />

      {/* What a Guruswami is told about */}
      {guru && (
        <Card>
          <Text style={styles.cardTitle}>{t.notifications}</Text>
          <Sub>{t.notifyMeWhen}</Sub>
          <SwitchRow label={t.nNia} value={notif.niyamam} onChange={(v) => setNotif('niyamam', v)} />
          <SwitchRow label={t.nDeek} value={notif.deeksha} onChange={(v) => setNotif('deeksha', v)} />
          <SwitchRow label={t.nReq} value={notif.request} onChange={(v) => setNotif('request', v)} />
        </Card>
      )}

      {admin && (
        <Card>
          <Text style={styles.cardTitle}>{t.administrator}</Text>
          <Sub>{t.adminBody}</Sub>
        </Card>
      )}

      {!admin && (
        <Card>
          <Text style={styles.cardTitle}>{t.privacy}</Text>
          <Sub>{t.privacyBody}</Sub>
        </Card>
      )}

      {!admin && (
        <Card>
          <Text style={styles.cardTitle}>{t.yourData}</Text>
          <Btn title={t.deleteAccount} kind="danger" onPress={deleteAccount} />
        </Card>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  cat: { color: C.saffron, fontSize: 13, fontWeight: '700', letterSpacing: 0.6, textTransform: 'uppercase' },
  langRow: { flexDirection: 'row', alignItems: 'center', gap: SP.md, minHeight: 52, paddingHorizontal: SP.md, borderRadius: 14, borderWidth: 1, borderColor: C.line, backgroundColor: C.soft },
  langValue: { flex: 1, color: C.ink, fontSize: 17, fontWeight: '600' },
  cardTitle: { color: C.ink, fontSize: 18, fontWeight: '700', lineHeight: 24 },
  body: { color: C.ink, fontSize: 15, lineHeight: 22 },
  warn: { color: C.warn, fontSize: 14, lineHeight: 20 },
  row: { flexDirection: 'row', alignItems: 'center', gap: SP.sm, flexWrap: 'wrap' },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SP.sm },
  who: { flexDirection: 'row', alignItems: 'center', gap: SP.md },
  avatar: { width: 52, height: 52, borderRadius: 26, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: C.saffron, fontSize: 22, fontWeight: '700' },
  guruCard: { backgroundColor: C.card, borderColor: C.gold, borderWidth: 1, borderRadius: 20, padding: SP.lg, gap: SP.md, overflow: 'hidden' },
  guruAvatar: { width: 64, height: 64, borderRadius: 32, borderWidth: 2, borderColor: C.gold, backgroundColor: '#1a140b', alignItems: 'center', justifyContent: 'center' },
  guruAvatarText: { color: C.gold, fontSize: 26, fontWeight: '800' },
  tick: { position: 'absolute', right: -6, bottom: -6, width: 26, height: 26, borderRadius: 13, backgroundColor: C.card, alignItems: 'center', justifyContent: 'center' },
  guruName: { color: C.ink, fontSize: 21, fontWeight: '800', lineHeight: 26 },
  verifiedPill: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: 5, paddingHorizontal: 10, paddingVertical: 4, borderRadius: 999, backgroundColor: C.gold },
  verifiedText: { color: '#000', fontSize: 13, fontWeight: '800', letterSpacing: 0.3 },
  codeBox: { borderRadius: 14, borderWidth: 1, borderColor: C.line, backgroundColor: 'rgba(0,0,0,0.35)', paddingVertical: SP.md, paddingHorizontal: SP.md, gap: 2 },
  codeLabel: { color: C.muted, fontSize: 12, fontWeight: '600', letterSpacing: 0.6, textTransform: 'uppercase' },
  btnRow: { flexDirection: 'row', gap: SP.sm },
  code: { color: C.saffron, fontSize: 32, fontWeight: '800', letterSpacing: 3, fontVariant: ['tabular-nums'] },
});
