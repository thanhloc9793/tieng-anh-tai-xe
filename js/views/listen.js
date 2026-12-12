// Listen-only mode: one pre-rendered mp3 per lesson, controlled from the lock screen via Media Session.
import { h } from "../ui.js";
import { allLessons, findLesson } from "../content.js";

export async function render(ctx, root, id) {
  const lessons = allLessons();
  let lesson = findLesson(id);
  if (!lesson) {
    root.append(h("p", {}, "Không tìm thấy bài này."), h("a", { href: "#/" }, "← Về trang chính"));
    return;
  }
  const audio = h("audio", { controls: true, preload: "auto", style: "width:100%" });
  const title = h("h2");
  const load = (l, autoplay) => {
    lesson = l;
    audio.src = l.listen;
    title.textContent = l.title_vi;
    if ("mediaSession" in navigator) {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: l.title_vi, artist: `Tiếng Anh tài xế · Tuần ${l.week}`, artwork: [{ src: l.image, sizes: "640x640", type: "image/png" }],
      });
    }
    if (autoplay) audio.play().catch(() => {});
  };
  const step = (d) => {
    const i = lessons.findIndex((l) => l.id === lesson.id) + d;
    if (i >= 0 && i < lessons.length) load(lessons[i], true);
  };
  if ("mediaSession" in navigator) {
    navigator.mediaSession.setActionHandler("play", () => audio.play());
    navigator.mediaSession.setActionHandler("pause", () => audio.pause());
    navigator.mediaSession.setActionHandler("nexttrack", () => step(1));
    navigator.mediaSession.setActionHandler("previoustrack", () => step(-1));
  }
  audio.addEventListener("ended", () => step(1));
  root.append(
    h("header.top", {}, h("a", { href: "#/" }, "← Trang chính"), h("span.muted", {}, "🎧 Chế độ chỉ nghe")),
    h("p.note", {}, "Không nhìn hoặc chạm màn hình khi đang lái xe. Bấm phát trước khi chạy, rồi để điện thoại yên."),
    h("section.card", {}, title, h("p.muted", {}, "Mỗi câu: đọc chậm, đọc thường, khoảng lặng để bạn nói theo. Sau đó: câu khách hỏi, 5 giây để bạn trả lời, rồi câu trả lời mẫu."), audio,
      h("div.row", {}, h("button", { onclick: () => step(-1) }, "⏮ Bài trước"), h("button", { onclick: () => step(1) }, "Bài sau ⏭"))),
  );
  load(lesson, false);
  return () => {
    audio.pause();
    audio.removeAttribute("src");
    audio.load();
    if ("mediaSession" in navigator) {
      for (const a of ["play", "pause", "nexttrack", "previoustrack"]) navigator.mediaSession.setActionHandler(a, null);
      navigator.mediaSession.metadata = null;
    }
  };
}
