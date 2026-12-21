import { useCallback, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { ApiError, api } from '../lib/api';
import { useT } from '../i18n';
import { day, isOpen, type Application } from '../lib/admin';
import { fmtDay } from '../lib/profile';
import { BackBtn, Btn, Card, Check, Chip, ErrorText, Field, KV, Screen, Sub } from '../components/ui';
import { C, SP } from '../lib/theme';

/** An administrator reviews one Guruswami application and decides it. */
export default function AdminApplication() {
  const { t } = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [a, setA] = useState<Application | null>(null);
  const [min, setMin] = useState(18);
  // Ticks are a checklist for the reviewer. They are not stored.
  const [ev, setEv] = useState({ ref: false, hist: false, doc: false });
  const [note, setNote] = useState('');
  const [msg, setMsg] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  useFocusEffect(
    useCallback(() => {
      api<Application[]>('GET', '/admin/applications')
        .then((l) => {
          const x = l.find((y) => y.id === id);
          if (!x) return router.back();
          setA(x);
        })
        .catch((e) => setErr(e instanceof ApiError ? e.message : t.couldNotLoad));
      api<{ minPilgrimages: number }>('GET', '/guru/applications/mine')
        .then((r) => setMin(r.minPilgrimages))
        .catch(() => {});
    }, [id, t.couldNotLoad]),
  );

  if (!a) return <Screen>{err ? <ErrorText>{err}</ErrorText> : null}</Screen>;
  const open = isOpen(a.status);

  const send = async (decision: 'APPROVE' | 'REJECT' | 'MORE_INFO') => {
    setBusy(true);
    try {
      await api('POST', `/admin/applications/${a.id}/decision`, { decision, note: decision === 'APPROVE' ? note.trim() || undefined : msg.trim() });
      router.back();
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : t.couldNotSave);
    } finally {
      setBusy(false);
    }
  };
  const decide = (k: 'APPROVE' | 'REJECT' | 'MORE_INFO') => {
    setErr('');
    if (k === 'MORE_INFO' && !msg.trim()) return setErr(t.errMsgInfo);
    if (k === 'REJECT' && !msg.trim()) return setErr(t.errMsgReject);
    if (k === 'APPROVE') {
      if (!(ev.ref || ev.hist || ev.doc)) return setErr(t.errEvidence);
      if (a.pilgrimageCount < min && !note.trim()) return setErr(t.errLowPil);
      return Alert.alert(t.approveQ, t.approveBody(a.fullName), [
        { text: t.cancel, style: 'cancel' },
        { text: t.approve, onPress: () => send('APPROVE') },
      ]);
    }
    send(k);
  };
  const status = a.status === 'SUBMITTED' ? t.underReview : a.status === 'MORE_INFO' ? t.needsMoreInfo : a.status === 'APPROVED' ? t.approved : t.rejected;

  return (
    <Screen>
      <BackBtn label={t.aApps} />
      <View style={styles.rowBetween}>
        <Text accessibilityRole="header" style={[styles.h1, { flex: 1 }]}>
          {a.fullName}
        </Text>
        <Chip text={status} tone={a.status === 'APPROVED' ? 'ok' : a.status === 'REJECTED' ? 'bad' : 'gold'} />
      </View>
      <Sub style={{ fontSize: 14 }}>{t.submittedOn(fmtDay(day(a.submittedAt), t))}</Sub>

      <Card>
        <KV k={t.location} v={a.location} />
        <KV k={t.mobile} v={a.phone} />
        <KV k={t.pilgrimages} v={t.pilWithMin(a.pilgrimageCount, min)} />
        <KV k={t.deekshasDeclared} v={a.deekshaCount} />
        <KV k={t.firstPilgrimage} v={a.firstPilgrimYear ?? t.notSet} />
      </Card>

      <Text style={styles.h2}>{t.experienceRefs}</Text>
      <Card>
        <Text style={styles.body}>{a.experience}</Text>
        <Sub style={{ fontSize: 14 }}>
          <Text style={{ fontWeight: '700' }}>{t.references}:</Text> {a.referees || t.noneGiven}
        </Sub>
      </Card>

      {!!a.decisionNote && !open && (
        <Card>
          <Sub style={{ fontSize: 14 }}>{a.decisionNote}</Sub>
        </Card>
      )}

      {open ? (
        <>
          <Text style={styles.h2}>{t.evidence}</Text>
          <Card>
            <Check label={t.evRef} checked={ev.ref} onToggle={() => setEv((e) => ({ ...e, ref: !e.ref }))} />
            <Check label={t.evHist} checked={ev.hist} onToggle={() => setEv((e) => ({ ...e, hist: !e.hist }))} />
            <Check label={t.evDoc} checked={ev.doc} onToggle={() => setEv((e) => ({ ...e, doc: !e.doc }))} />
            <Sub style={{ fontSize: 13 }}>{t.evNote}</Sub>
          </Card>
          {a.status === 'MORE_INFO' && !!a.decisionNote && (
            <Card>
              <Sub style={{ fontSize: 14 }}>
                <Text style={{ fontWeight: '700' }}>{t.reviewerMessage}</Text> {a.decisionNote}
              </Sub>
            </Card>
          )}
          <Field label={t.approvalNote} value={note} onChangeText={setNote} maxLength={500} multiline style={styles.multi} />
          <Field label={t.msgToApplicant} value={msg} onChangeText={setMsg} maxLength={500} multiline style={styles.multi} />
          <Sub style={{ fontSize: 13 }}>{t.msgHelp}</Sub>
          <ErrorText>{err}</ErrorText>
          <Btn title={t.approve} loading={busy} onPress={() => decide('APPROVE')} />
          <Btn title={t.askMore} kind="ghost" disabled={busy} onPress={() => decide('MORE_INFO')} />
          <Btn title={t.reject} kind="danger" disabled={busy} onPress={() => decide('REJECT')} />
        </>
      ) : (
        <>
          <ErrorText>{err}</ErrorText>
          <Sub>{t.appClosed}</Sub>
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  h1: { color: C.ink, fontSize: 24, fontWeight: '700' },
  h2: { color: C.ink, fontSize: 18, fontWeight: '700', marginTop: SP.sm },
  body: { color: C.ink, fontSize: 16, lineHeight: 23 },
  rowBetween: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: SP.sm },
  multi: { minHeight: 80, paddingTop: 12, textAlignVertical: 'top' },
});
