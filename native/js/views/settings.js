// Settings screen: Azure key/region, monthly quota, Vietnamese setup guide, and progress backup.
import { exportProgress, importProgress } from "../state.js";
import { localDate } from "../plan.js";
import { h } from "../ui.js";
import { normalizeRegion } from "../azure.js";

// Only with ?dev=1: jump between stage 1 and 2 to try stage 2 on a real phone.
function devStageCard(ctx) {
  if (!new URLSearchParams(location.search).has("dev")) return h("span", {});
  // Trying a later stage keeps the real position, so "Về giai đoạn thật" puts it back.
  const tryStage = async (stage) => {
    const s = ctx.state;
    if (!s.devBackup) s.devBackup = { stage: s.stage, lessonDay: s.lessonDay, soundsDoneOn: s.soundsDoneOn };
    Object.assign(s, { stage, lessonDay: 1, soundsDoneOn: null });
    await ctx.save();
    location.hash = "#/";
    location.reload();
  };
  const restore = async () => {
    const s = ctx.state;
    if (!s.devBackup) return;
    Object.assign(s, s.devBackup);
    delete s.devBackup;
    await ctx.save();
    location.hash = "#/";
    location.reload();
  };
  return h("section.card", {},
    h("h2", {}, "Thử giai đoạn"),
    h("button.secondary", { type: "button", onclick: () => tryStage(2) }, "Học thử GĐ2"),
    h("button.secondary", { type: "button", onclick: () => tryStage(3) }, "Học thử GĐ3"),
    h("button.secondary", { type: "button", onclick: () => tryStage(4) }, "Học thử GĐ4"),
    h("button.secondary", { type: "button", onclick: () => tryStage(5) }, "Học thử GĐ5"),
    h("button.secondary", { type: "button", onclick: restore }, "Về giai đoạn thật"),
  );
}

export function render(ctx, root) {
  const monthKey = localDate().slice(0, 7);
  const usedMins = Math.round((ctx.state.azureSecs?.[monthKey] || 0) / 60);
  const statusEl = h("p.muted", {});

  const keyInput = h("input", {
    type: "password",
    autocomplete: "off",
    value: ctx.state.settings.azureKey || "",
    onchange: async () => {
      ctx.state.settings.azureKey = keyInput.value.trim();
      await ctx.save();
    },
  });

  const regionInput = h("input", {
    type: "text",
    placeholder: "southeastasia",
    autocomplete: "off",
    autocapitalize: "none",
    autocorrect: "off",
    spellcheck: "false",
    value: ctx.state.settings.azureRegion || "",
    onchange: async () => {
      ctx.state.settings.azureRegion = normalizeRegion(regionInput.value);
      regionInput.value = ctx.state.settings.azureRegion;
      await ctx.save();
    },
  });

  const exportBtn = h("button.secondary", {
    type: "button",
    onclick: () => {
      const json = exportProgress(ctx.state);
      const blob = new Blob([json], { type: "application/json" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `duong-ban-xu-${localDate()}.json`;
      a.click();
      URL.revokeObjectURL(url);
    },
  }, "Xuất tiến độ");

  const fileInput = h("input", {
    type: "file",
    accept: ".json,application/json",
    onchange: async () => {
      const file = fileInput.files?.[0];
      fileInput.value = "";
      if (!file) return;
      try {
        const text = await file.text();
        const next = importProgress(text);
        next.settings.azureKey = ctx.state.settings.azureKey || "";
        ctx.state = next;
        await ctx.save();
        statusEl.className = "good";
        statusEl.textContent = "Đã nhập tiến độ.";
      } catch {
        statusEl.className = "bad";
        statusEl.textContent = "File sao lưu không hợp lệ, tiến độ hiện tại giữ nguyên.";
      }
    },
  });

  root.append(
    h("div.top", {},
      h("a", { href: "#/" }, "← Hôm nay"),
      h("h1", {}, "Cài đặt"),
      h("span", {}),
    ),
    h("section.card", {},
      h("a", { href: "#/guide" }, "How to use the app (hướng dẫn) →"),
    ),
    h("section.card", {},
      h("h2", {}, "Chấm phát âm Azure"),
      h("label.field", {}, "Khóa Azure", keyInput),
      h("label.field", {}, "Vùng", regionInput),
      h("p.muted", {}, `Đã dùng tháng này: ${usedMins} / 300 phút chấm`),
    ),
    h("section.card", {},
      h("h2", {}, "Cách lấy khóa Azure miễn phí"),
      h("ol", {},
        h("li", {}, "Tạo tài khoản ở azure.microsoft.com/free"),
        h("li", {}, "Vào portal.azure.com chọn Create a resource, tìm Speech, Create"),
        h("li", {}, "Resource group mới, Region Southeast Asia, Pricing tier Free F0"),
        h("li", {}, "Review + create"),
        h("li", {}, "Mở Keys and Endpoint, chép KEY 1 và Location/Region"),
      ),
      h("p.note", {}, "Mỗi người tự tạo khóa riêng. Không đưa khóa cho ai, kể cả người học cùng."),
    ),
    devStageCard(ctx),
    h("section.card", {},
      h("h2", {}, "Sao lưu tiến độ"),
      exportBtn,
      h("label.filebtn", {}, "Nhập tiến độ", fileInput),
      statusEl,
    ),
  );
}
