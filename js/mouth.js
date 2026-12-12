// Mouth-shape diagrams for English sounds that Vietnamese speakers find hard.
// Pure data + SVG string builders (no DOM), so it can be unit-tested in node.

// Order = teaching priority (hardest first). Keys are IPA symbols as used in lesson content.
export const SOUND_ORDER = ["θ", "ð", "r", "l", "v", "z", "ʃ", "ʒ", "tʃ", "dʒ", "w", "ŋ", "æ", "ɪ", "iː", "ʊ", "uː", "ʌ", "ɚ"];

// t: tongue top contour after the fixed root point, as [x, y] points ending at the tip.
// jaw: how far the lower jaw drops. round: 0..1 lip rounding. tuck: lower lip rises to the upper teeth.
// front: [halfWidth, halfHeight] of the lip opening seen from the front.
export const SOUNDS = {
  "θ": {
    name: "th (vô thanh)", voiced: false, air: true, jaw: 8, round: 0, tuck: false,
    t: [[78, 114], [106, 108], [132, 98], [158, 86]], contact: [157, 86],
    front: [26, 9], teeth: [1, 1], tongue: "between",
    tip: "Đặt đầu lưỡi nhẹ giữa hai hàm răng, thổi hơi ra. Cổ họng không rung.",
    avoid: "Không đọc thành \"t\" hay \"s\".", ex: ["think", "three", "thirty"], pairs: [["think", "sink"], ["three", "tree"], ["thank", "tank"], ["path", "pass"]],
  },
  "ð": {
    name: "th (hữu thanh)", voiced: true, air: true, jaw: 8, round: 0, tuck: false,
    t: [[78, 114], [106, 108], [132, 98], [158, 86]], contact: [157, 86],
    front: [26, 9], teeth: [1, 1], tongue: "between",
    tip: "Giống \"th\" trên nhưng cổ họng rung. Đặt tay lên cổ để cảm nhận.",
    avoid: "Không đọc thành \"d\" hay \"z\".", ex: ["this", "that", "smoothly"], pairs: [["they", "day"], ["then", "den"], ["breathe", "breeze"]],
  },
  "r": {
    name: "r", voiced: true, air: false, jaw: 6, round: 0.8, tuck: false,
    t: [[78, 94], [100, 108], [118, 96], [134, 76]], contact: null,
    front: [14, 10], teeth: [0, 0], tongue: "none",
    tip: "Chu môi tròn nhẹ, cuộn đầu lưỡi lên nhưng KHÔNG chạm vòm miệng. Lưỡi không rung.",
    avoid: "Không đọc thành \"d\", \"z\" hay r rung của tiếng Việt.", ex: ["red", "right", "driver"], pairs: [["right", "light"], ["rice", "lice"], ["road", "load"], ["fry", "fly"]],
  },
  "l": {
    name: "l", voiced: true, air: false, jaw: 7, round: 0, tuck: false,
    t: [[78, 112], [106, 108], [128, 86], [146, 66]], contact: [147, 64],
    front: [24, 10], teeth: [1, 0], tongue: "up",
    tip: "Đầu lưỡi chạm nướu ngay sau răng trên và giữ lại. Ở cuối từ, lưỡi vẫn chạm nướu.",
    avoid: "Cuối từ không đọc thành \"u\" hay \"âu\".", ex: ["light", "left", "lobby"], pairs: [["light", "right"], ["long", "wrong"], ["fly", "fry"], ["lock", "rock"]],
  },
  "v": {
    name: "v", voiced: true, air: true, jaw: 2, round: 0, tuck: true,
    t: [[78, 116], [106, 116], [128, 112], [142, 112]], contact: [150, 78],
    front: [26, 8], teeth: [1, 0], tongue: "none",
    tip: "Răng trên chạm nhẹ môi dưới, thổi hơi qua khe nhỏ, cổ họng rung.",
    avoid: "Không đọc thành \"d\", \"z\" hay \"b\".", ex: ["very", "drive", "vegetarian"], pairs: [["very", "berry"], ["vote", "boat"], ["van", "ban"], ["vest", "best"]],
  },
  "z": {
    name: "z", voiced: true, air: true, jaw: 2, round: 0, tuck: false,
    t: [[78, 112], [106, 100], [128, 84], [143, 74]], contact: null,
    front: [26, 4], teeth: [1, 1], tongue: "none",
    tip: "Hai hàm răng gần khít, đầu lưỡi gần nướu nhưng không chạm. Thổi hơi, cổ họng rung (như \"s\" có tiếng vo ve).",
    avoid: "Không đọc thành \"s\" hay \"d\".", ex: ["zoo", "buzz", "easy"], pairs: [["zoo", "sue"], ["eyes", "ice"], ["prize", "price"], ["rise", "rice"]],
  },
  "ʃ": {
    name: "sh", voiced: false, air: true, jaw: 4, round: 0.8, tuck: false,
    t: [[78, 108], [106, 96], [124, 82], [132, 70]], contact: null,
    front: [15, 9], teeth: [1, 1], tongue: "none",
    tip: "Chu môi ra phía trước, lưỡi lùi sau nướu, thổi hơi dài. Cổ họng không rung.",
    avoid: "Không đọc thành \"s\" hay \"x\" thường.", ex: ["she", "shop", "intersection"], pairs: [["ship", "sip"], ["she", "see"], ["shoe", "sue"], ["sheet", "seat"]],
  },
  "ʒ": {
    name: "zh", voiced: true, air: true, jaw: 4, round: 0.8, tuck: false,
    t: [[78, 108], [106, 96], [124, 82], [132, 70]], contact: null,
    front: [15, 9], teeth: [1, 1], tongue: "none",
    tip: "Giống \"sh\" nhưng cổ họng rung.",
    avoid: "Không đọc thành \"d\" hay \"gi\" cứng.", ex: ["vision", "usually", "pleasure"], pairs: [],
  },
  "tʃ": {
    name: "ch", voiced: false, air: true, jaw: 4, round: 0.8, tuck: false,
    t: [[78, 108], [106, 96], [122, 74], [133, 60]], contact: [133, 58],
    front: [15, 9], teeth: [1, 1], tongue: "none",
    tip: "Lưỡi chạm vòm miệng sau nướu, môi chu ra, rồi bật hơi mạnh thành \"sh\". Cổ họng không rung.",
    avoid: "Không đọc nhẹ như \"ch\" tiếng Việt: phải bật hơi rõ hơn.", ex: ["check", "church", "catch"], pairs: [["chip", "ship"], ["chair", "share"], ["watch", "wash"], ["cheap", "sheep"]],
  },
  "dʒ": {
    name: "j", voiced: true, air: true, jaw: 4, round: 0.8, tuck: false,
    t: [[78, 108], [106, 96], [122, 74], [133, 60]], contact: [133, 58],
    front: [15, 9], teeth: [1, 1], tongue: "none",
    tip: "Giống \"ch\" nhưng cổ họng rung.",
    avoid: "Không đọc thành \"d\" hay \"gi\" nhẹ.", ex: ["job", "judge", "change"], pairs: [["jeep", "cheap"], ["jam", "yam"], ["joke", "yolk"], ["badge", "batch"]],
  },
  "w": {
    name: "w", voiced: true, air: false, jaw: 4, round: 1, tuck: false,
    t: [[70, 82], [86, 62], [110, 100], [130, 114], [140, 118]], contact: null,
    front: [10, 9], teeth: [0, 0], tongue: "none",
    tip: "Chu môi tròn như đọc \"u\", gốc lưỡi nâng lên, rồi mở môi nhanh sang nguyên âm sau.",
    avoid: "Không đọc thành \"v\" hay \"qu\".", ex: ["we", "water", "want"], pairs: [["wet", "vet"], ["west", "vest"], ["wine", "vine"], ["wheel", "veal"]],
  },
  "ŋ": {
    name: "ng", voiced: true, air: false, nasal: true, jaw: 6, round: 0, tuck: false,
    t: [[70, 72], [88, 48], [112, 92], [134, 112], [142, 118]], contact: [88, 44],
    front: [24, 9], teeth: [0, 0], tongue: "none",
    tip: "Gốc lưỡi chạm vòm mềm phía sau, hơi thoát qua mũi. Giống \"ng\" cuối từ tiếng Việt.",
    avoid: "Không thêm âm \"g\" cứng ở cuối.", ex: ["sing", "long", "driving"], pairs: [["sing", "sin"], ["thing", "thin"], ["rang", "ran"], ["wing", "win"]],
  },
  "æ": {
    name: "æ (cat)", voiced: true, air: false, jaw: 14, round: 0, tuck: false,
    t: [[78, 124], [106, 120], [128, 112], [142, 114]], contact: null,
    front: [28, 17], teeth: [1, 1], tongue: "mid",
    tip: "Mở miệng rộng, hàm dưới hạ thấp, kéo môi sang hai bên. Âm nằm giữa \"a\" và \"e\".",
    avoid: "Không đọc thành \"e\" (bad không phải bed).", ex: ["cat", "taxi", "address"], pairs: [["bad", "bed"], ["man", "men"], ["sad", "said"], ["pan", "pen"]],
  },
  "ɪ": {
    name: "ɪ (sit)", voiced: true, air: false, jaw: 5, round: 0, tuck: false,
    t: [[78, 106], [106, 96], [128, 86], [140, 92]], contact: null,
    front: [26, 8], teeth: [1, 1], tongue: "none",
    tip: "Âm ngắn, thả lỏng, miệng hơi mở. Nằm giữa \"i\" và \"ê\".",
    avoid: "Không kéo dài thành \"ee\" (sit khác seat).", ex: ["sit", "big", "bill"], pairs: [["sit", "seat"], ["ship", "sheep"], ["hit", "heat"], ["fill", "feel"]],
  },
  "iː": {
    name: "iː (see)", voiced: true, air: false, jaw: 3, round: 0, tuck: false,
    t: [[78, 100], [106, 82], [128, 70], [140, 78]], contact: null,
    front: [32, 5], teeth: [1, 1], tongue: "none",
    tip: "Kéo môi sang hai bên như đang cười, lưỡi nâng cao phía trước, giữ âm dài.",
    avoid: "Không rút ngắn thành \"ɪ\".", ex: ["see", "seat", "heat"], pairs: [["seat", "sit"], ["sheep", "ship"], ["heat", "hit"], ["feel", "fill"]],
  },
  "ʊ": {
    name: "ʊ (book)", voiced: true, air: false, jaw: 5, round: 0.5, tuck: false,
    t: [[76, 84], [104, 102], [126, 114], [138, 118]], contact: null,
    front: [17, 8], teeth: [0, 0], tongue: "none",
    tip: "Âm ngắn, môi hơi tròn và thả lỏng, không chu mạnh.",
    avoid: "Không kéo dài thành \"uː\" (full khác fool).", ex: ["book", "good", "football"], pairs: [["full", "fool"], ["pull", "pool"], ["look", "Luke"]],
  },
  "uː": {
    name: "uː (food)", voiced: true, air: false, jaw: 4, round: 1, tuck: false,
    t: [[70, 84], [86, 66], [110, 98], [130, 114], [140, 118]], contact: null,
    front: [11, 8], teeth: [0, 0], tongue: "none",
    tip: "Chu môi tròn chặt hướng ra trước, gốc lưỡi nâng cao, giữ âm dài.",
    avoid: "Không rút ngắn thành \"ʊ\".", ex: ["food", "blue", "booth"], pairs: [["fool", "full"], ["pool", "pull"], ["Luke", "look"]],
  },
  "ʌ": {
    name: "ʌ (cup)", voiced: true, air: false, jaw: 9, round: 0, tuck: false,
    t: [[78, 116], [106, 112], [128, 110], [142, 114]], contact: null,
    front: [24, 13], teeth: [1, 1], tongue: "mid",
    tip: "Âm ngắn, miệng mở vừa, môi thả lỏng. Gần giống \"â\" ngắn của tiếng Việt.",
    avoid: "Không đọc thành \"a\" dài hay \"ô\".", ex: ["bus", "cup", "number"], pairs: [["cup", "cap"], ["bus", "boss"], ["hut", "hat"], ["luck", "lock"]],
  },
  "ɚ": {
    name: "ɚ (driver)", voiced: true, air: false, jaw: 6, round: 0.4, tuck: false,
    t: [[78, 94], [104, 108], [122, 94], [134, 78]], contact: null,
    front: [16, 9], teeth: [0, 0], tongue: "none",
    tip: "Đọc \"ơ\" rồi cuộn đầu lưỡi lên như âm \"r\", giữ ngắn.",
    avoid: "Cuối từ không bỏ âm r (driver không phải \"đrai-vơ\").", ex: ["driver", "teacher", "number"], pairs: [["bird", "bud"], ["hurt", "hut"], ["turn", "ton"], ["shirt", "shut"]],
  },
};

// IPA symbols found in the lesson text, in the order they first appear.
// Diphthongs are skipped as units so the ɪ in /eɪ/ or ʊ in /oʊ/ never counts.
const TOKEN = /aɪ|aʊ|eɪ|oʊ|ɔɪ|tʃ|dʒ|iː|uː|ɝ|ɚ|[θðrlvzʃʒwŋæɪʊʌ]/g;
const DIPHTHONG = new Set(["aɪ", "aʊ", "eɪ", "oʊ", "ɔɪ"]);
const ALIAS = { "ɝ": "ɚ" };

export function soundsInIpa(ipa) {
  const out = [];
  for (const m of String(ipa || "").matchAll(TOKEN)) {
    const id = ALIAS[m[0]] || m[0];
    if (DIPHTHONG.has(id) || !SOUNDS[id] || out.includes(id)) continue;
    out.push(id);
  }
  return out;
}

// Sounds in a phrase's ipa map ({ word: "/ipa/" }), hardest first, at most `limit`.
export function soundsInPhrase(ipaMap, limit = 5) {
  const seen = new Set();
  for (const ipa of Object.values(ipaMap || {})) for (const s of soundsInIpa(ipa)) seen.add(s);
  return SOUND_ORDER.filter((s) => seen.has(s)).slice(0, limit);
}

// Words of a phrase whose IPA contains the sound.
export function wordsWithSound(ipaMap, id) {
  return Object.entries(ipaMap || {}).filter(([, ipa]) => soundsInIpa(ipa).includes(id)).map(([w]) => w);
}

const f = (n) => Math.round(n * 10) / 10;

// Catmull-Rom spline through points, as cubic Bezier segments (continues an open path).
function spline(pts) {
  let d = "";
  for (let i = 0; i < pts.length - 1; i++) {
    const p0 = pts[i - 1] || pts[i], p1 = pts[i], p2 = pts[i + 1], p3 = pts[i + 2] || p2;
    d += ` C${f(p1[0] + (p2[0] - p0[0]) / 6)} ${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)} ${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])} ${f(p2[1])}`;
  }
  return d;
}

const SKIN = "#f1d3bd", CAVITY = "#5b2a36", TONGUE = "#ec8a9c", LIP = "#c9485f", TEETH = "#ffffff", OUTLINE = "#7a3b48";

const lerp = (a, b, t) => a + (b - a) * t;
const REST = { jaw: 3, tongueY: 116, tip: [142, 114], front: [22, 4] };

// Side view: where the tongue, teeth and lips are. t animates from rest (0) to the sound (1).
export function sideSvg(id, t = 1) {
  const s = SOUNDS[id];
  if (!s) return "";
  const full = t >= 0.98;
  const j = lerp(REST.jaw, s.jaw, t), r = lerp(0, s.round, t), tuck = s.tuck ? t : 0;
  const upperLipBottom = 76 + r * 5;
  const lowerLipTop = lerp(94 + j - r * 5, 79, tuck);
  const protrude = r * 8;
  const root = [56, 128];
  const last = s.t.length - 1;
  const pts = s.t.map(([x, y], k) => (k === last ? [lerp(REST.tip[0], x, t), lerp(REST.tip[1], y, t)] : [x, lerp(REST.tongueY, y, t)]));
  const tip = pts[last];
  const top = [root, ...pts];
  const floor = 142 + j * 0.4;
  const tongue = `M${root[0]} ${f(floor)}` + ` L${root[0]} ${root[1]}` + spline(top)
    + ` L${f(tip[0] - 3)} ${f(tip[1] + 22)} Q${f(tip[0] - 16)} ${f(floor - 2)} 90 ${f(floor)} Z`;
  const cavity = `M172 74 L152 64 C135 50 105 40 78 42 C55 44 46 62 46 84 L46 ${f(floor + 6)} L150 ${f(floor - 14)} L172 ${f(98 + j)} Z`;
  let svg = `<svg viewBox="28 30 172 130" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Khẩu hình nhìn ngang âm ${id}">`;
  svg += `<rect x="28" y="30" width="172" height="130" rx="14" fill="${SKIN}"/>`;
  svg += `<path d="${cavity}" fill="${CAVITY}"/>`;
  svg += `<path d="M152 64 C135 50 105 40 78 42 C55 44 46 62 46 84" fill="none" stroke="#e9aebb" stroke-width="3" stroke-linecap="round"/>`;
  svg += `<path d="${tongue}" fill="${TONGUE}" stroke="${OUTLINE}" stroke-width="1.5" stroke-linejoin="round"/>`;
  svg += `<rect x="146" y="62" width="9" height="16" rx="3" fill="${TEETH}" stroke="#b9a99c"/>`;
  if (tuck < 0.5) svg += `<rect x="146" y="${f(92 + j)}" width="9" height="16" rx="3" fill="${TEETH}" stroke="#b9a99c"/>`;
  svg += `<path d="M155 56 H${f(178 + protrude)} Q${f(184 + protrude)} 56 ${f(184 + protrude)} 66 Q${f(184 + protrude)} ${f(upperLipBottom)} ${f(176 + protrude)} ${f(upperLipBottom)} H155 Z" fill="${LIP}"/>`;
  svg += `<path d="M${f(lerp(155, 150, tuck))} ${f(lowerLipTop)} H${f(176 + protrude)} Q${f(184 + protrude)} ${f(lowerLipTop)} ${f(184 + protrude)} ${f(lowerLipTop + 9)} V${f(lowerLipTop + 24)} H155 Z" fill="${LIP}"/>`;
  if (full && s.contact) svg += `<circle cx="${s.contact[0]}" cy="${s.contact[1]}" r="5" fill="none" stroke="#ffe066" stroke-width="2.5"/>`;
  if (full && s.air) svg += `<g stroke="#2a6fdb" stroke-width="2.5" stroke-linecap="round" fill="none"><path d="M188 ${f(upperLipBottom + 6)} h10 m-4 -3 l4 3 l-4 3"/><path d="M186 ${f((upperLipBottom + lowerLipTop) / 2 + 4)} h12 m-4 -3 l4 3 l-4 3"/></g>`;
  if (full && s.voiced) svg += `<path d="M52 153 q4 -6 8 0 t8 0 t8 0 t8 0 t8 0" stroke="#1f9d5c" stroke-width="3" fill="none" stroke-linecap="round"/>`;
  if (full && s.nasal) svg += `<path d="M76 40 C100 26 140 26 168 44" stroke="#2a6fdb" stroke-width="2.5" stroke-dasharray="5 4" fill="none" stroke-linecap="round"/><path d="M162 36 l7 9 l-11 1" fill="#2a6fdb"/>`;
  svg += `</svg>`;
  return svg;
}

// Front view: what the lips and teeth look like to the person you talk to.
export function frontSvg(id, t = 1) {
  const s = SOUNDS[id];
  if (!s) return "";
  const w = f(lerp(REST.front[0], s.front[0], t)), h = f(lerp(REST.front[1], s.front[1], t)), cx = 70, cy = 56;
  const clip = `m${id.replace(/[^a-z]/gi, (c) => c.codePointAt(0).toString(16))}`;
  let svg = `<svg viewBox="0 0 140 112" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Khẩu hình nhìn thẳng âm ${id}">`;
  svg += `<rect width="140" height="112" rx="14" fill="${SKIN}"/>`;
  svg += `<ellipse cx="${cx}" cy="${cy}" rx="${f(w + 9)}" ry="${f(h + 8)}" fill="${LIP}"/>`;
  svg += `<defs><clipPath id="${clip}"><ellipse cx="${cx}" cy="${cy}" rx="${w}" ry="${h}"/></clipPath></defs>`;
  svg += `<ellipse cx="${cx}" cy="${cy}" rx="${w}" ry="${h}" fill="${CAVITY}"/>`;
  svg += `<g clip-path="url(#${clip})">`;
  const tooth = Math.min(8, Math.max(3, h * 0.85));
  if (s.teeth[0]) svg += `<rect x="${f(cx - w)}" y="${f(cy - h)}" width="${f(w * 2)}" height="${f(tooth)}" fill="${TEETH}"/>`;
  if (s.teeth[1] && !(s.tuck && t > 0.5)) svg += `<rect x="${f(cx - w)}" y="${f(cy + h - tooth)}" width="${f(w * 2)}" height="${f(tooth)}" fill="${TEETH}"/>`;
  if (t > 0.6) {
    if (s.tongue === "between") svg += `<rect x="${f(cx - w * 0.6)}" y="${cy - 3.5}" width="${f(w * 1.2)}" height="7" rx="3.5" fill="${TONGUE}"/>`;
    if (s.tongue === "up") svg += `<ellipse cx="${cx}" cy="${f(cy - h + tooth + 2)}" rx="${f(w * 0.45)}" ry="3.2" fill="${TONGUE}"/>`;
    if (s.tongue === "mid") svg += `<ellipse cx="${cx}" cy="${f(cy + h * 0.45)}" rx="${f(w * 0.6)}" ry="${f(h * 0.42)}" fill="${TONGUE}"/>`;
  }
  if (s.tuck && t > 0.5) svg += `<rect x="${f(cx - w)}" y="${f(cy + h * 0.05)}" width="${f(w * 2)}" height="${f(h * 2)}" fill="${LIP}"/>`;
  svg += `</g>`;
  svg += `</svg>`;
  return svg;
}

// Listening drill: n rounds of [target, contrast] pairs, each with the word that gets played.
// only: restrict to one sound. weak: sound ids drawn three times as often. rand: injectable for tests.
export function earRounds({ only = null, weak = [], n = 10, rand = Math.random } = {}) {
  const pool = [];
  for (const id of only ? [only] : SOUND_ORDER) {
    const s = SOUNDS[id];
    if (!s) continue;
    for (const pair of s.pairs) for (let k = 0; k < (weak.includes(id) ? 3 : 1); k++) pool.push({ id, pair });
  }
  if (!pool.length) return [];
  const rounds = [];
  let prev = null;
  for (let i = 0; i < n; i++) {
    let pick = pool[Math.floor(rand() * pool.length)];
    for (let tries = 0; tries < 5 && pool.length > 1 && pick.pair === prev; tries++) pick = pool[Math.floor(rand() * pool.length)];
    prev = pick.pair;
    const word = pick.pair[rand() < 0.5 ? 0 : 1];
    const order = rand() < 0.5 ? [...pick.pair] : [pick.pair[1], pick.pair[0]];
    rounds.push({ id: pick.id, pair: pick.pair, word, order });
  }
  return rounds;
}

export const audioUrl = (word, slow = false) => `sounds/${word.toLowerCase()}${slow ? "-slow" : ""}.mp3`;
