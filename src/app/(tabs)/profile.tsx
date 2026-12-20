import { useCallback, useState } from 'react';
import { Alert, Pressable, Share as RNShare, StyleSheet, Text, View } from 'react-native';
import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useFocusEffect } from 'expo-router';
import { ApiError, api } from '../../lib/api';
import { useAuth } from '../../lib/auth';
import { useChangeLanguage } from '../../lib/language';
import { useT } from '../../i18n';
import { deekshaCount, fmtDay, recTitle, SHARE_KEYS, titleFor, type Association, type DeekshaView } from '../../lib/profile';
import { Btn, Card, Chip, ErrorText, Field, H1, Screen, Sub, SwitchRow } from '../../components/ui';
import { C, SP } from '../../lib/theme';
import { langLabel, type PoojaLang } from '../../lib/pooja-lang';
import { CityField } from '../../components/CityField';
import { LangSheet } from '../../components/LangSheet';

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
  const active = view?.active ?? null;
  const title = n ? titleFor(n, t) || t.swami : '';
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

      {/* Who you are */}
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

      {/* My Ayyappa Journey */}
      {view && (
        <Card style={{ borderColor: C.gold }}>
          {n === 0 ? (
            <>
              <Text style={styles.cat}>{t.myJourney}</Text>
              <Text style={styles.cardTitle}>{t.journeyStarts}</Text>
              <Sub>{t.journeyStartsSub}</Sub>
              <Btn title={t.startDeeksha} onPress={() => router.push('/start-deeksha')} />
              <Btn title={t.doneBefore} kind="ghost" onPress={() => router.push('/journey')} />
            </>
          ) : (
            <>
              <Text style={styles.cat}>{t.myJourney}</Text>
              <View style={styles.stats}>
                <View>
                  <Sub style={{ fontSize: 13 }}>{t.deekshaCount}</Sub>
                  <Text style={styles.big}>{n}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Sub style={{ fontSize: 13 }}>{t.swamiTitle}</Sub>
                  <Text style={styles.cardTitle}>{active ? recTitle(active, t) : title}</Text>
                </View>
              </View>
              <Sub>{active ? t.currentDay(active.dayNumber ?? 1) : t.currentNotActive}</Sub>
              {active ? <Btn title={t.openDeeksha} onPress={() => router.push('/active-deeksha')} /> : <Btn title={t.startNewDeeksha} onPress={() => router.push('/start-deeksha')} />}
              <View style={styles.row}>
                <View style={{ flex: 1 }}>
                  <Btn title={t.details} kind="ghost" onPress={() => router.push('/journey')} />
                </View>
                <View style={{ flex: 1 }}>
                  <Btn title={t.history} kind="ghost" onPress={() => router.push('/deeksha-history')} />
                </View>
              </View>
            </>
          )}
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

      {/* Guruswami: own code, or the way to apply */}
      {guru && me?.guru && (
        <Card>
          <View style={styles.rowBetween}>
            <Text style={styles.cardTitle}>{t.guruswami}</Text>
            <Chip text={t.verified} tone="gold" />
          </View>
          <Sub>{t.guruswamiCodeLabel}</Sub>
          <Text selectable style={styles.code}>
            {me.guru.code}
          </Text>
          {!me.guru.active && <Text style={styles.warn}>{t.deactivatedByAdmin}</Text>}
          <Btn title={t.openToolkit} onPress={() => router.navigate('/toolkit')} />
          <Btn title={t.shareCode} kind="ghost" onPress={() => RNShare.share({ message: t.shareCodeText(me.guru!.code) }).catch(() => {})} />
        </Card>
      )}
      {swami && (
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
          <SwitchRow label={t.nPooja} value={notif.pooja} onChange={(v) => setNotif('pooja', v)} />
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
  stats: { flexDirection: 'row', alignItems: 'flex-end', gap: SP.xl },
  big: { color: C.saffron, fontSize: 40, fontWeight: '700', lineHeight: 46 },
  code: { color: C.saffron, fontSize: 30, fontWeight: '700', letterSpacing: 2, fontVariant: ['tabular-nums'] },
});
