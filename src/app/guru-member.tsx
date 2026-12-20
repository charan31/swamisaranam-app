import { useCallback, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { ApiError, api } from '../lib/api';
import { useT } from '../i18n';
import { dropGroupCache, initials, loadGroup, type Member, type Summary } from '../lib/guru';
import { fmtDay, recTitle, titleFor } from '../lib/profile';
import { BackBtn, Btn, Card, ErrorText, KV, Screen, Sub } from '../components/ui';
import { C, SP } from '../lib/theme';

/** One Swami, read-only, showing only the sections they share. */
export default function GuruMember() {
  const { t } = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [m, setM] = useState<Member | null>(null);
  const [s, setS] = useState<Summary | null>(null);
  const [err, setErr] = useState('');

  useFocusEffect(
    useCallback(() => {
      // The list may be a few seconds old. The summary is always fresh.
      loadGroup()
        .then((g) => {
          const found = g.members.find((x) => x.id === id) ?? null;
          if (!found) return router.back();
          setM(found);
        })
        .catch(() => {});
      api<Summary>('GET', `/guru/associations/${id}/summary`)
        .then(setS)
        .catch((e) => setErr(e instanceof ApiError ? e.message : t.couldNotLoad));
    }, [id, t.couldNotLoad]),
  );

  const remove = () =>
    Alert.alert(t.removeQ, t.removeBody, [
      { text: t.cancel, style: 'cancel' },
      {
        text: t.remove,
        style: 'destructive',
        onPress: async () => {
          try {
            await api('POST', `/guru/associations/${id}/end`);
            dropGroupCache();
            router.back();
          } catch (e) {
            setErr(e instanceof ApiError ? e.message : t.couldNotSave);
          }
        },
      },
    ]);

  const name = s?.swami.name ?? m?.swami.name ?? '';
  const city = s?.swami.city ?? m?.swami.city ?? '';
  const share = m?.share;
  const d = s?.deeksha;
  const hidden = <Sub style={{ fontSize: 14 }}>{t.notShared}</Sub>;

  return (
    <Screen>
      <BackBtn label={t.mySwamis} />
      <View style={styles.row}>
        <View style={styles.avatar} importantForAccessibility="no" accessibilityElementsHidden>
          <Text style={styles.avatarText}>{initials(name || ' ')}</Text>
        </View>
        <View style={{ flex: 1 }}>
          <Text accessibilityRole="header" style={styles.h1}>
            {name}
          </Text>
          {!!city && <Sub>{city}</Sub>}
        </View>
      </View>
      <Sub style={{ fontSize: 14 }}>{t.memberNote}</Sub>
      <ErrorText>{err}</ErrorText>

      <Text style={styles.h2}>{t.currentDeeksha}</Text>
      <Card>
        {!share?.deeksha ? (
          hidden
        ) : d ? (
          <>
            <KV k={t.deekshaCount} v={t.deekshaN(d.number, '')} />
            <KV k={t.swamiTitle} v={d.title || titleFor(d.number, t) || t.swami} />
            <KV k={t.startDate} v={fmtDay(d.startDate, t)} />
            <KV k={t.day} v={d.dayNumber} />
            {!!d.yatraDate && <KV k={t.sabarimala} v={fmtDay(d.yatraDate, t)} />}
          </>
        ) : (
          <Sub style={{ fontSize: 14 }}>{t.noActiveDeeksha}</Sub>
        )}
      </Card>

      <Text style={styles.h2}>{t.poojaToday}</Text>
      <Card>{!share?.pooja ? hidden : <KV k={t.poojaToday} v={s?.poojaToday ? t.done : t.notYet} />}</Card>

      <Text style={styles.h2}>{t.shNia}</Text>
      <Card>
        {!share?.niyamam ? (
          hidden
        ) : s?.niyamamToday && s.niyamamToday.total > 0 ? (
          <>
            <Sub style={{ fontSize: 14 }}>{t.doneOfToday(s.niyamamToday.done, s.niyamamToday.total)}</Sub>
            <View style={styles.bar}>
              <View style={[styles.fill, { width: `${Math.round((100 * s.niyamamToday.done) / s.niyamamToday.total)}%` }]} />
            </View>
          </>
        ) : (
          <Sub style={{ fontSize: 14 }}>{d || !share?.deeksha ? t.notTickedToday : t.noActiveDeeksha}</Sub>
        )}
      </Card>

      <Text style={styles.h2}>{t.shIrumudi}</Text>
      <Card>
        {!share?.irumudi ? (
          hidden
        ) : s?.irumudi && s.irumudi.total > 0 ? (
          <>
            <Sub style={{ fontSize: 14 }}>{t.irumudiTicked(s.irumudi.done, s.irumudi.total)}</Sub>
            <View style={styles.bar}>
              <View style={[styles.fill, { width: `${Math.round((100 * s.irumudi.done) / s.irumudi.total)}%` }]} />
            </View>
          </>
        ) : (
          <Sub style={{ fontSize: 14 }}>{t.noIrumudiList}</Sub>
        )}
      </Card>

      <Text style={styles.h2}>{t.shHistory}</Text>
      <Card>
        {!share?.history ? (
          hidden
        ) : s?.history?.length ? (
          s.history.map((h) => (
            <View key={h.number} style={{ gap: 2 }}>
              <Text style={styles.body}>
                {t.deekshaN(h.number, recTitle(h, t))}
              </Text>
              <Sub style={{ fontSize: 13 }}>{t.dateRange(fmtDay(h.startDate, t), fmtDay(h.endDate, t))}</Sub>
            </View>
          ))
        ) : (
          <Sub style={{ fontSize: 14 }}>{t.noPast}</Sub>
        )}
      </Card>

      <Btn title={t.removeSwami} kind="danger" onPress={remove} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: SP.md },
  avatar: { width: 52, height: 52, borderRadius: 26, backgroundColor: C.soft, alignItems: 'center', justifyContent: 'center' },
  avatarText: { color: C.saffron, fontSize: 18, fontWeight: '700' },
  h1: { color: C.ink, fontSize: 24, fontWeight: '700' },
  h2: { color: C.ink, fontSize: 18, fontWeight: '700', marginTop: SP.sm },
  body: { color: C.ink, fontSize: 16, lineHeight: 23 },
  bar: { height: 6, borderRadius: 3, backgroundColor: C.line, overflow: 'hidden' },
  fill: { height: 6, backgroundColor: C.saffron },
});
