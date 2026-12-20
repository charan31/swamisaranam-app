// Makes a PDF of one pooja in the chosen language and opens the share sheet, where it can be saved to
// Files, sent on a messaging app or printed.
import * as Print from 'expo-print';
import * as Sharing from 'expo-sharing';
import { File, Paths } from 'expo-file-system';
import { POOJA, POOJA_TYPES, type PoojaType } from './pooja-data';
import { POOJA_LANGS, poojaText, script, type PoojaLang } from './pooja-lang';

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function html(pt: PoojaType, lang: PoojaLang, footer: string): string {
  const L = POOJA_LANGS.find((l) => l.id === lang)!;
  const title = poojaText(POOJA_TYPES.find((p) => p.id === pt)!.name, lang);
  let n = 0;
  const body = POOJA[pt]
    .map((sec) => {
      const head = sec.title ? `<h2>${esc(poojaText(sec.title, lang))}</h2>` : '';
      const steps = sec.steps
        .map((st) => {
          n += 1;
          const lines = st.lines.length
            ? `<div class="script">${st.lines.map((l) => (l ? `<p>${esc(script(l, lang))}</p>` : '<div class="gap"></div>')).join('')}</div>`
            : '';
          const note = st.note ? `<p class="note">${esc(poojaText(st.note, lang))}</p>` : '';
          return `<section class="step"><h3>${n}. ${esc(poojaText(st.title, lang))}</h3>${st.about ? `<p class="about">${esc(poojaText(st.about, lang))}</p>` : ''}<p class="how">${esc(poojaText(st.how, lang))}</p>${lines}${note}</section>`;
        })
        .join('');
      return head + steps;
    })
    .join('');

  return `<!DOCTYPE html><html lang="${lang}"><head><meta charset="utf-8"><title>${esc(title)}</title><style>
  @page { margin: 18mm 16mm; }
  body { font-family: -apple-system, system-ui, 'Noto Sans', sans-serif; color: #1d1a16; font-size: 12pt; line-height: 1.5; }
  .top { text-align: center; border-bottom: 2px solid #c99a2e; padding-bottom: 10px; margin-bottom: 14px; }
  .top .om { color: #c26a12; font-size: 11pt; letter-spacing: 2px; text-transform: uppercase; }
  .top h1 { margin: 4px 0 2px; font-size: 22pt; }
  .top .lang { color: #6b6358; font-size: 11pt; }
  h2 { color: #8a5a10; font-size: 13pt; text-transform: uppercase; letter-spacing: 1px; margin: 20px 0 6px; border-bottom: 1px solid #e6d8b8; padding-bottom: 3px; }
  .step { break-inside: avoid-page; margin: 10px 0 14px; }
  h3 { font-size: 14pt; margin: 0 0 2px; }
  .how { color: #5a5248; margin: 0 0 6px; }
  .script { border-left: 3px solid #c99a2e; background: #fbf6ea; padding: 6px 12px; border-radius: 0 8px 8px 0; }
  .script p { margin: 2px 0; font-size: 13.5pt; }
  .about { color: #8a6a1f; font-style: italic; margin: 2px 0 4px; }
  .gap { height: 8px; }
  .note { color: #9a4d00; font-size: 11pt; font-weight: 600; margin: 6px 0 0; }
  .foot { margin-top: 24px; padding-top: 8px; border-top: 1px solid #e6d8b8; color: #6b6358; font-size: 10pt; font-style: italic; text-align: center; }
</style></head><body>
  <div class="top"><div class="om">Swamiye Saranam Ayyappa</div><h1>${esc(title)}</h1><div class="lang">${esc(L.label)}${L.label !== L.name ? ` · ${esc(L.name)}` : ''}</div></div>
  ${body}
  <p class="foot">${esc(footer)}</p>
</body></html>`;
}

/** Builds the PDF and opens the share sheet. `footer` is the draft notice in the app's language. */
export async function sharePoojaPdf(pt: PoojaType, lang: PoojaLang, footer: string): Promise<void> {
  const { uri } = await Print.printToFileAsync({ html: html(pt, lang, footer), width: 595, height: 842 });
  // A readable file name, such as "Swamy Connect - Ganesha - Tamil.pdf", instead of the random one.
  const typeName = poojaText(POOJA_TYPES.find((p) => p.id === pt)!.name, 'en');
  const langName = POOJA_LANGS.find((l) => l.id === lang)!.name;
  let shareUri = uri;
  try {
    const dest = new File(Paths.cache, `Swamy Connect - ${typeName} - ${langName}.pdf`);
    if (dest.exists) dest.delete();
    const src = new File(uri);
    await src.move(dest);
    shareUri = src.uri;
  } catch {
    // Keep the original name if the file cannot be renamed.
  }
  await Sharing.shareAsync(shareUri, { mimeType: 'application/pdf', UTI: 'com.adobe.pdf', dialogTitle: `${typeName} - ${langName}` });
}
