// Pure SVG mouth-shape diagram builders (no DOM, no imports).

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

export const SLUG = (ipa) => [...String(ipa || "")].map((c) => c.codePointAt(0).toString(16).padStart(4, "0")).join("-");

function blendShapes(a, b, u) {
  if (a.t.length !== b.t.length) {
    throw new Error(`Glide tongue point count mismatch: ${a.t.length} vs ${b.t.length}`);
  }
  const pick = u >= 0.5 ? b : a;
  const contact = a.contact && b.contact
    ? [f(lerp(a.contact[0], b.contact[0], u)), f(lerp(a.contact[1], b.contact[1], u))]
    : (a.contact || b.contact || null);
  return {
    voiced: pick.voiced,
    air: pick.air,
    nasal: pick.nasal,
    jaw: lerp(a.jaw, b.jaw, u),
    round: lerp(a.round, b.round, u),
    tuck: pick.tuck,
    t: a.t.map(([ax, ay], i) => [lerp(ax, b.t[i][0], u), lerp(ay, b.t[i][1], u)]),
    contact,
    front: [lerp(a.front[0], b.front[0], u), lerp(a.front[1], b.front[1], u)],
    teeth: [lerp(a.teeth[0], b.teeth[0], u), lerp(a.teeth[1], b.teeth[1], u)],
    tongue: pick.tongue,
  };
}

function resolveEntry(entry, t) {
  if (!entry) return null;
  if (entry.glide) {
    const [a, b] = entry.glide;
    if (a.t.length !== b.t.length) {
      throw new Error(`Glide tongue point count mismatch: ${a.t.length} vs ${b.t.length}`);
    }
    if (t <= 0.5) return { s: a, t: 2 * t };
    return { s: blendShapes(a, b, 2 * t - 1), t: 1 };
  }
  return { s: entry, t };
}

// Side view: where the tongue, teeth and lips are. t animates from rest (0) to the sound (1).
export function sideSvg(entry, t = 1, label = "") {
  const resolved = resolveEntry(entry, t);
  if (!resolved) return "";
  const { s, t: phase } = resolved;
  const full = phase >= 0.98;
  const j = lerp(REST.jaw, s.jaw, phase), r = lerp(0, s.round, phase), tuck = s.tuck ? phase : 0;
  const upperLipBottom = 76 + r * 5;
  const lowerLipTop = lerp(94 + j - r * 5, 79, tuck);
  const protrude = r * 8;
  const root = [56, 128];
  const last = s.t.length - 1;
  const pts = s.t.map(([x, y], k) => (k === last ? [lerp(REST.tip[0], x, phase), lerp(REST.tip[1], y, phase)] : [x, lerp(REST.tongueY, y, phase)]));
  const tip = pts[last];
  const top = [root, ...pts];
  const floor = 142 + j * 0.4;
  const tongue = `M${root[0]} ${f(floor)}` + ` L${root[0]} ${root[1]}` + spline(top)
    + ` L${f(tip[0] - 3)} ${f(tip[1] + 22)} Q${f(tip[0] - 16)} ${f(floor - 2)} 90 ${f(floor)} Z`;
  const cavity = `M172 74 L152 64 C135 50 105 40 78 42 C55 44 46 62 46 84 L46 ${f(floor + 6)} L150 ${f(floor - 14)} L172 ${f(98 + j)} Z`;
  let svg = `<svg viewBox="28 30 172 130" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Khẩu hình nhìn ngang âm ${label}">`;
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
export function frontSvg(entry, t = 1, label = "") {
  const resolved = resolveEntry(entry, t);
  if (!resolved) return "";
  const { s, t: phase } = resolved;
  const w = f(lerp(REST.front[0], s.front[0], phase)), h = f(lerp(REST.front[1], s.front[1], phase)), cx = 70, cy = 56;
  const clip = label ? `m-${SLUG(label)}` : "m";
  let svg = `<svg viewBox="0 0 140 112" xmlns="http://www.w3.org/2000/svg" role="img" aria-label="Khẩu hình nhìn thẳng âm ${label}">`;
  svg += `<rect width="140" height="112" rx="14" fill="${SKIN}"/>`;
  svg += `<ellipse cx="${cx}" cy="${cy}" rx="${f(w + 9)}" ry="${f(h + 8)}" fill="${LIP}"/>`;
  svg += `<defs><clipPath id="${clip}"><ellipse cx="${cx}" cy="${cy}" rx="${w}" ry="${h}"/></clipPath></defs>`;
  svg += `<ellipse cx="${cx}" cy="${cy}" rx="${w}" ry="${h}" fill="${CAVITY}"/>`;
  svg += `<g clip-path="url(#${clip})">`;
  const tooth = Math.min(8, Math.max(3, h * 0.85));
  if (s.teeth[0]) svg += `<rect x="${f(cx - w)}" y="${f(cy - h)}" width="${f(w * 2)}" height="${f(tooth)}" fill="${TEETH}"/>`;
  if (s.teeth[1] && !(s.tuck && phase > 0.5)) svg += `<rect x="${f(cx - w)}" y="${f(cy + h - tooth)}" width="${f(w * 2)}" height="${f(tooth)}" fill="${TEETH}"/>`;
  if (phase > 0.6) {
    if (s.tongue === "between") svg += `<rect x="${f(cx - w * 0.6)}" y="${cy - 3.5}" width="${f(w * 1.2)}" height="7" rx="3.5" fill="${TONGUE}"/>`;
    if (s.tongue === "up") svg += `<ellipse cx="${cx}" cy="${f(cy - h + tooth + 2)}" rx="${f(w * 0.45)}" ry="3.2" fill="${TONGUE}"/>`;
    if (s.tongue === "mid") svg += `<ellipse cx="${cx}" cy="${f(cy + h * 0.45)}" rx="${f(w * 0.6)}" ry="${f(h * 0.42)}" fill="${TONGUE}"/>`;
  }
  if (s.tuck && phase > 0.5) svg += `<rect x="${f(cx - w)}" y="${f(cy + h * 0.05)}" width="${f(w * 2)}" height="${f(h * 2)}" fill="${LIP}"/>`;
  svg += `</g>`;
  svg += `</svg>`;
  return svg;
}
