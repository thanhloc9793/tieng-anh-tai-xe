// Stage 5: everything the learner wrote, newest first.
import { h } from "../ui.js";

export function render(ctx, root) {
  const list = [...(ctx.state.journal || [])].sort((a, b) => b.at - a.at);
  root.append(
    h("div.top", {}, h("a", { href: "#/" }, "← Hôm nay"), h("h1", {}, "Bài đã viết"), h("span", {})),
    list.length === 0
      ? h("section.card", {}, h("p.muted", {}, "Chưa có bài nào."))
      : h("div", {}, ...list.map((e) => h("section.card", {},
        h("p.muted", {}, `Ngày ${e.day} · ${e.kind === "summary" ? "Tóm tắt sách" : "Nhật ký"} · ${e.words} từ · ${e.passed ? "Đạt" : "Chưa đạt"} · ${new Date(e.at).toLocaleDateString("vi-VN")}`),
        h("p", {}, h("i", {}, e.prompt)),
        h("p", { style: "white-space:pre-wrap;" }, e.text),
      ))),
  );
}
