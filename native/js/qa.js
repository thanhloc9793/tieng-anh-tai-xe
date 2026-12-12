// Stage 2 question and answer: which questions to ask, and whether a spoken reply means the right thing.

const CONTRACTIONS = [
  [/\bdon't\b/g, "do not"],
  [/\bdoesn't\b/g, "does not"],
  [/\bi'm\b/g, "i am"],
  [/\bit's\b/g, "it is"],
  [/\bthat's\b/g, "that is"],
  [/\bwhat's\b/g, "what is"],
  [/\bcan't\b/g, "cannot"],
  [/\bcan not\b/g, "cannot"],
  [/\blet's\b/g, "let us"],
  [/\byou're\b/g, "you are"],
  [/\bi'd\b/g, "i would"],
];
const SYNONYMS = [
  [/\b(yeah|yep|yup|yea)\b/g, "yes"],
  [/\b(nope|nah)\b/g, "no"],
  [/\b(ok|o k)\b/g, "okay"],
];

export function normalize(text) {
  let t = String(text || "").toLowerCase().replace(/[\u2018\u2019]/g, "'");
  for (const [re, rep] of CONTRACTIONS) t = t.replace(re, rep);
  t = t.replace(/[^a-z' ]+/g, " ").replace(/'/g, "");
  for (const [re, rep] of SYNONYMS) t = t.replace(re, rep);
  return t.replace(/\s+/g, " ").trim();
}

function containsPhrase(hay, needle) {
  if (!needle) return false;
  return ` ${hay} `.includes(` ${needle} `);
}

export function matchedAnswer(recognized, item) {
  const said = normalize(recognized);
  if (!said) return null;
  for (const a of item?.answers || []) {
    if (normalize(a) === said) return a;
  }
  for (const k of item?.keys || []) {
    if (containsPhrase(said, normalize(k))) return (item.answers || [])[0] || k;
  }
  return null;
}

export function matchAnswer(recognized, item) {
  return matchedAnswer(recognized, item) !== null;
}

export function judgeTake(parsed, item) {
  const text = parsed?.text || "";
  if (!normalize(text)) return { status: "unheard", reference: item?.model || "" };
  const hit = matchedAnswer(text, item);
  return hit ? { status: "right", reference: hit } : { status: "wrong", reference: item?.model || "" };
}

export function qaForDay(qa, day) {
  const unit = Math.max(1, Math.ceil(day / 5));
  const items = (qa?.items || []).filter((q) => q.unit <= unit);
  return [...items.filter((q) => q.unit === unit), ...items.filter((q) => q.unit < unit)];
}
