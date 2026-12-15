// USA-myyjän käsittelymaksu (Dealer Doc Fee) VAIN ilmoitustekstistä (Patrik 14.12.2026). Ei koskaan arvauksia:
// palauttaa null, ellei tekstissä ole selvää dollarisummaa maksun nimen yhteydessä ja summa ole välillä min–max (oletus 50–1 500 $).
// Ei import-lauseita eikä Node-kirjastoja (selain voi ladata tiedoston).
const KW = "(?:dealer\\s+)?(?:doc(?:ument(?:ation|ary)?)?\\.?\\s+fees?|dealer\\s+(?:processing\\s+|handling\\s+|admin\\w*\\s+)?fees?|processing\\s+fees?)";
const AMT = "\\$\\s?(\\d{1,3}(?:,\\d{3})+|\\d+)(?:\\.\\d{1,2})?";
const AFTER = new RegExp("\\b" + KW + "[^$\\d\\n]{0,25}" + AMT, "ig");
const BEFORE = new RegExp(AMT + "\\s*(?:\\(?plus\\)?\\s*)?" + KW, "ig");
const NEG = /\b(no|zero|without|waived?|waiving|free|not\s+charg\w*|never)\b[^.\n]{0,25}$/i;
export function docFee(text, min = 50, max = 1500) {
  const t = String(text || "").replace(/\s+/g, " ");
  if (!t) return null;
  for (const re of [AFTER, BEFORE]) {
    re.lastIndex = 0;
    for (const m of t.matchAll(re)) {
      if (/\b(waived?|waiving|free|included|n\/a)\b/i.test(m[0]) || NEG.test(t.slice(Math.max(0, m.index - 30), m.index))) continue;
      const usd = Number(m[1].replace(/,/g, ""));
      if (usd >= min && usd <= max) return { usd, match: m[0].trim().slice(0, 80) };
    }
  }
  return null;
}
// Ilmoitus kertoo selvästi, ettei käsittelymaksua ole ("no doc fee", "doc fee waived", "no dealer fees", "no hidden fees"): silloin ei lisätä arviota.
// Palauttaa true vain selvästä kiellosta; hiljaisuus ei ole kielto (arvio lisätään, Patrik 15.12.2026).
const NOFEE = [/\b(?:no|zero|without|\$\s?0)\s+(?:dealer\s+|documentation\s+|doc(?:ument)?\.?\s+|processing\s+|handling\s+|admin\w*\s+)*fees?\b/i,
  /\b(?:doc(?:ument(?:ation)?)?\.?|dealer|processing|handling)\s+fees?\s+(?:is\s+|are\s+)?(?:waived|free|included|\$\s?0\b|not\s+charged|none)/i,
  /\b(?:waive[sd]?|waiving)\s+(?:the\s+|all\s+|any\s+)?(?:dealer\s+|documentation\s+|doc(?:ument)?\.?\s+|processing\s+)*fees?\b/i,
  /\b(?:fees?\s+(?:are\s+)?waived|doc\s+fees?\s+waived)/i];
export function docFeeNo(text) {
  const t = String(text || "").replace(/\s+/g, " ");
  return !!t && NOFEE.some((re) => re.test(t));
}
