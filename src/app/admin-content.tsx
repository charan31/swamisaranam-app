import { useCallback, useState } from 'react';
import { Alert, StyleSheet, Text, View } from 'react-native';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { ApiError, api } from '../lib/api';
import { useT } from '../i18n';
import { CATEGORIES, catName, contentStatus, day, type Category, type ContentItem } from '../lib/admin';
import { fmtDay } from '../lib/profile';
import { BackBtn, Btn, Card, Chip, DateField, ErrorText, Field, KV, Screen, Segments, Sub } from '../components/ui';
import { C, SP } from '../lib/theme';

/** The fields an editor can change, all as text. Dates are YYYY-MM-DD or empty. */
type Form = {
  category: Category;
  titleTe: string;
  titleEn: string;
  textTe: string;
  textEn: string;
  transliteration: string;
  meaningTe: string;
  audioRef: string;
  imageRef: string;
  source: string;
  publishFrom: string;
  expireOn: string;
  festival: string;
  onDate: string;
};
const toForm = (c: ContentItem): Form => ({
  category: c.category,
  titleTe: c.titleTe,
  titleEn: c.titleEn,
  textTe: c.textTe,
  textEn: c.textEn,
  transliteration: c.transliteration,
  meaningTe: c.meaningTe,
  audioRef: c.audioRef,
  imageRef: c.imageRef,
  source: c.source,
  publishFrom: day(c.publishFrom),
  expireOn: day(c.expireOn),
  festival: c.festival,
  onDate: day(c.onDate),
});
/** Empty dates are left out: the server keeps what it has. */
const body = (f: Form) => {
  const { expireOn, onDate, publishFrom, ...rest } = f;
  return { ...rest, ...(publishFrom ? { publishFrom } : {}), ...(expireOn ? { expireOn } : {}), ...(onDate ? { onDate } : {}) };
};

/** Edit one daily content item and move it through draft, review and approval. */
export default function AdminContent() {
  const { t, te } = useT();
  const { id } = useLocalSearchParams<{ id: string }>();
  const [item, setItem] = useState<ContentItem | null>(null);
  const [f, setF] = useState<Form | null>(null);
  const [reviewer, setReviewer] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [err, setErr] = useState('');

  const show = (c: ContentItem) => {
    setItem(c);
    setF(toForm(c));
    setReviewer(c.reviewerName);
  };
  useFocusEffect(
    useCallback(() => {
      api<ContentItem[]>('GET', '/admin/content')
        .then((l) => {
          const c = l.find((x) => x.id === id);
          if (!c) return router.back();
          show(c);
        })
        .catch((e) => setErr(e instanceof ApiError ? e.message : t.couldNotLoad));
    }, [id, t.couldNotLoad]),
  );

  if (!item || !f) return <Screen>{err ? <ErrorText>{err}</ErrorText> : null}</Screen>;
  const editable = item.status === 'DRAFT' || item.status === 'WITHDRAWN';
  const dirty = editable && JSON.stringify(f) !== JSON.stringify(toForm(item));
  const set = (k: keyof Form) => (v: string) => setF((x) => (x ? { ...x, [k]: v } : x));

  const run = async (fn: () => Promise<ContentItem | void>, done?: string) => {
    setBusy(true);
    setErr('');
    setMsg('');
    try {
      const r = await fn();
      if (r) show(r);
      if (done) setMsg(done);
    } catch (e) {
      setErr(e instanceof ApiError ? e.message : t.couldNotSave);
    } finally {
      setBusy(false);
    }
  };
  const save = () => run(() => api<ContentItem>('PATCH', `/admin/content/${item.id}`, body(f)), t.draftSaved);
  const submit = () => {
    if (!(f.textTe.trim() || f.textEn.trim()) || !f.source.trim() || !f.publishFrom) return setErr(t.errSubmit);
    run(async () => {
      await api('PATCH', `/admin/content/${item.id}`, body(f));
      return api<ContentItem>('POST', `/admin/content/${item.id}/submit`);
    });
  };
  const approve = () => {
    if (reviewer.trim().length < 3) return setErr(t.errReviewer);
    run(() => api<ContentItem>('POST', `/admin/content/${item.id}/approve`, { reviewerName: reviewer.trim() }));
  };
  const withdraw = () =>
    run(async () => {
      await api('POST', `/admin/content/${item.id}/withdraw`);
      return { ...item, status: 'WITHDRAWN' as const };
    });
  const back = () => {
    if (!dirty) return router.back();
    Alert.alert(t.unsavedQ, '', [
      { text: t.discard, style: 'destructive', onPress: () => router.back() },
      { text: t.save, onPress: () => api('PATCH', `/admin/content/${item.id}`, body(f)).then(() => router.back(), (e) => setErr(e instanceof ApiError ? e.message : t.couldNotSave)) },
    ]);
  };

  const title = (te ? f.titleTe || f.titleEn : f.titleEn || f.titleTe) || t.untitled;
  const big = { minHeight: 110, paddingTop: 12, textAlignVertical: 'top' as const };

  return (
    <Screen>
      {dirty ? <Btn title={`← ${t.aContent}`} kind="ghost" onPress={back} /> : <BackBtn label={t.aContent} />}
      <Text accessibilityRole="header" style={styles.h1}>
        {title}
      </Text>
      <View style={styles.tags}>
        <Chip text={contentStatus(t, item.status)} tone={item.status === 'APPROVED' ? 'ok' : item.status === 'IN_REVIEW' ? 'gold' : 'muted'} />
        <Chip text={catName(f.category, t)} />
      </View>

      {editable ? (
        <Card>
          <Segments label={t.category} value={f.category} onChange={(v) => setF((x) => (x ? { ...x, category: v } : x))} options={CATEGORIES.map((c) => ({ id: c, label: catName(c, t) }))} />
          <Field label={t.titleTe} value={f.titleTe} onChangeText={set('titleTe')} maxLength={120} />
          <Field label={t.titleEn} value={f.titleEn} onChangeText={set('titleEn')} maxLength={120} />
          <Field label={t.textTe} value={f.textTe} onChangeText={set('textTe')} maxLength={4000} multiline style={big} />
          <Field label={t.textEn} value={f.textEn} onChangeText={set('textEn')} maxLength={4000} multiline style={big} />
          <Field label={t.translit} value={f.transliteration} onChangeText={set('transliteration')} maxLength={4000} multiline style={big} />
          <Field label={t.meaningTe} value={f.meaningTe} onChangeText={set('meaningTe')} maxLength={4000} multiline style={big} />
          <Field label={t.audioRef} value={f.audioRef} onChangeText={set('audioRef')} maxLength={300} autoCapitalize="none" />
          <Field label={t.imageRef} value={f.imageRef} onChangeText={set('imageRef')} maxLength={300} autoCapitalize="none" />
          <Field label={t.sourceRef} value={f.source} onChangeText={set('source')} maxLength={300} />
          <DateField label={t.publishFrom} value={f.publishFrom} onChange={set('publishFrom')} />
          <DateField label={t.expireOn} value={f.expireOn} onChange={set('expireOn')} min={f.publishFrom || undefined} optional />
          <DateField label={t.onDate} value={f.onDate} onChange={set('onDate')} optional />
          <Field label={t.festivalOpt} value={f.festival} onChangeText={set('festival')} maxLength={80} />
        </Card>
      ) : (
        <Card>
          <KV k={t.category} v={catName(f.category, t)} />
          {!!f.titleTe && <KV k={t.titleTe} v={f.titleTe} />}
          {!!f.titleEn && <KV k={t.titleEn} v={f.titleEn} />}
          {!!f.textTe && <Text style={styles.body}>{f.textTe}</Text>}
          {!!f.textEn && <Text style={styles.body}>{f.textEn}</Text>}
          {!!f.meaningTe && <Sub style={{ fontSize: 14 }}>{f.meaningTe}</Sub>}
          <KV k={t.sourceRef} v={f.source || t.notSet} />
          <KV k={t.publishFrom} v={fmtDay(f.publishFrom, t) || t.notSet} />
          <KV k={t.expireOn} v={f.expireOn ? fmtDay(f.expireOn, t) : t.evergreen} />
          {!!f.onDate && <KV k={t.onDate} v={fmtDay(f.onDate, t)} />}
          {!!f.festival && <KV k={t.festivalOpt} v={f.festival} />}
          {item.status === 'APPROVED' && <KV k={t.reviewer} v={item.reviewerName || t.notSet} />}
          <Sub style={{ fontSize: 13 }}>{t.lockedNote}</Sub>
        </Card>
      )}

      {item.status === 'IN_REVIEW' && <Field label={t.reviewerName} value={reviewer} onChangeText={setReviewer} maxLength={80} />}

      {!!msg && <Text style={styles.ok}>{msg}</Text>}
      <ErrorText>{err}</ErrorText>

      {editable && (
        <>
          <Btn title={t.submitReview} loading={busy} onPress={submit} />
          <Btn title={t.saveDraft} kind="ghost" disabled={busy || !dirty} onPress={save} />
        </>
      )}
      {item.status === 'IN_REVIEW' && (
        <>
          <Btn title={t.approvePublish} loading={busy} onPress={approve} />
          <Btn title={t.returnDraft} kind="ghost" disabled={busy} onPress={withdraw} />
        </>
      )}
      {item.status === 'APPROVED' && <Btn title={t.withdrawDraft} kind="ghost" loading={busy} onPress={withdraw} />}
      <Sub style={{ fontSize: 13 }}>{t.contentNote}</Sub>
    </Screen>
  );
}

const styles = StyleSheet.create({
  h1: { color: C.ink, fontSize: 24, fontWeight: '700' },
  body: { color: C.ink, fontSize: 16, lineHeight: 24 },
  ok: { color: C.ok, fontSize: 14 },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: SP.sm },
});
