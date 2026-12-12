// Shared DOM helper, Vietnamese hour formatter, and activity labels.

export const ACTIVITY_VI = {
  read: "Đọc truyện",
  write: "Chính tả",
  listen: "Nghe video",
  sounds: "Âm và khẩu hình",
  review: "Ôn thẻ",
  speak: "Nhại + chấm",
  test: "Bài kiểm tra",
};

const ROUTES_BY_STAGE = {
  1: { listen: "listen", sounds: "sound", review: "review", speak: "speak", test: "test" },
  2: { listen: "listen", sounds: "words", review: "review", speak: "qa", test: "test2" },
  3: { listen: "listen", sounds: "phonics", read: "read", write: "dictation", review: "review", speak: "talk", test: "test3" },
  4: { listen: "listen", read: "read", write: "dictation", review: "review", speak: "talk", test: "test4" },
  5: { listen: "listen", read: "chapter", write: "write5", review: "review", speak: "talk5", test: "test5" },
};

export function routeFor(stage, activity) {
  const map = ROUTES_BY_STAGE[stage] || ROUTES_BY_STAGE[1];
  return map[activity] || activity;
}

const ACTIVITY_VI_BY_STAGE = {
  2: { sounds: "Từ và cụm", speak: "Hỏi đáp" },
  3: { sounds: "Âm và chữ", read: "Đọc truyện", write: "Chính tả", speak: "Nói câu" },
  4: { read: "Chữ và truyện", write: "Chính tả", speak: "Nói" },
  5: { read: "Đọc sách", write: "Viết", speak: "Nói", test: "Bài kiểm tra mốc" },
};

export function activityLabel(stage, activity) {
  return ACTIVITY_VI_BY_STAGE[stage]?.[activity] || ACTIVITY_VI[activity] || activity;
}

export function h(tag, attrs = {}, ...kids) {
  const [name, ...classes] = tag.split(".");
  const el = document.createElement(name || "div");
  if (classes.length) el.className = classes.join(" ");
  for (const [k, v] of Object.entries(attrs || {})) {
    if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (v === true) el.setAttribute(k, "");
    else if (v !== false && v != null) el.setAttribute(k, v);
  }
  for (const k of kids.flat()) if (k != null && k !== false) el.append(k.nodeType ? k : String(k));
  return el;
}

export function fmtHours(hours) {
  const n = Number.isFinite(hours) ? hours : 0;
  return n.toFixed(1).replace(".", ",");
}
