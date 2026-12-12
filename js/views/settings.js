// Settings and manual sync (export / import file).
import { h } from "../ui.js";
import { exportState, mergeState, parseExport } from "../sync.js";
import { localDateKey } from "../progress.js";

export async function render(ctx, root) {
  const s = ctx.state.settings;
  const save = async () => { await ctx.save(); };
  const secsLabel = h("b", {}, `${s.reflexSeconds} giây`);
  const msg = h("p.muted");

  const fileInput = h("input", {
    type: "file", accept: "application/json,.json", hidden: true,
    onchange: async (e) => {
      const file = e.target.files[0];
      if (!file) return;
      try {
        const incoming = parseExport(await file.text());
        ctx.state = mergeState(ctx.state, incoming);
        await ctx.save();
        msg.className = "good";
        msg.textContent = "Đã nhập và gộp tiến độ.";
      } catch (err) {
        msg.className = "bad";
        msg.textContent = err.message;
      }
      e.target.value = "";
    },
  });

  root.append(
    h("header.top", {}, h("a", { href: "#/" }, "← Trang chính"), h("span.muted", {}, "Cài đặt")),
    h("section.card", {},
      h("h3", {}, "Đóng vai phản xạ"),
      h("label", {}, h("span", {}, "Thời gian chờ trả lời"), secsLabel),
      h("input", {
        type: "range", min: 3, max: 10, step: 1, value: s.reflexSeconds, style: "width:100%",
        oninput: (e) => { s.reflexSeconds = Number(e.target.value); secsLabel.textContent = `${s.reflexSeconds} giây`; },
        onchange: save,
      })),
    h("section.card", {},
      h("h3", {}, "Phụ đề video"),
      (() => {
        const sel = h("select", { onchange: (e) => { s.subtitles = e.target.value; save(); } },
          h("option", { value: "both" }, "Anh + Việt"), h("option", { value: "en" }, "Anh"),
          h("option", { value: "vi" }, "Việt"), h("option", { value: "off" }, "Tắt"));
        sel.value = s.subtitles;
        return sel;
      })()),
    h("section.card", {},
      h("h3", {}, "Máy chấm giọng nói"),
      h("label", {}, h("span", {}, "Bật nhận dạng giọng nói"),
        h("input", { type: "checkbox", checked: s.speechCheck, onchange: (e) => { s.speechCheck = e.target.checked; save(); } })),
      h("p.note", {}, "Khi bật, Chrome gửi âm thanh lúc bạn bấm \"Máy chấm\" lên máy chủ Google để nhận dạng. Bản thu âm thường vẫn chỉ nằm trên máy bạn.")),
    h("section.card", {},
      h("h3", {}, "Đồng bộ PC và điện thoại"),
      h("p.muted", {}, "Xuất file trên máy này, chuyển file sang máy kia, rồi nhập. Tiến độ được gộp, không ghi đè. File không chứa bản thu âm."),
      h("button.secondary", {
        onclick: () => {
          const text = exportState(ctx.state, Date.now());
          const url = URL.createObjectURL(new Blob([text], { type: "application/json" }));
          h("a", { href: url, download: `tieng-anh-tai-xe-${localDateKey(Date.now())}.json` }).click();
          setTimeout(() => URL.revokeObjectURL(url), 10000);
        },
      }, "⬇ Xuất tiến độ"),
      h("button.secondary", { onclick: () => fileInput.click() }, "⬆ Nhập tiến độ"),
      fileInput, msg),
  );
}
