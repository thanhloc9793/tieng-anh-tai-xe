// How-to-use guide: renders data/how-to-use.md with a small Markdown subset.
import { h } from "../ui.js";

// Inline: **bold**, *italic*, `code`, and bare https links. Builds DOM nodes, never HTML strings.
export function inline(text) {
  const out = [];
  const re = /(\*\*[^*]+\*\*|\*[^*]+\*|`[^`]+`|https:\/\/[^\s*)]+)/g;
  let last = 0;
  for (const m of text.matchAll(re)) {
    if (m.index > last) out.push(text.slice(last, m.index));
    const t = m[0];
    if (t.startsWith("**")) out.push(h("strong", {}, ...inline(t.slice(2, -2))));
    else if (t.startsWith("*")) out.push(h("em", {}, t.slice(1, -1)));
    else if (t.startsWith("`")) out.push(h("code", {}, t.slice(1, -1)));
    else out.push(h("a", { href: t, target: "_blank", rel: "noopener" }, t));
    last = m.index + t.length;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}

const cells = (line) => line.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());

export function renderMarkdown(md) {
  const lines = md.replace(/\r/g, "").split("\n");
  const nodes = [];
  let i = 0;
  while (i < lines.length) {
    const line = lines[i];
    if (!line.trim() || line.trim() === "---") { i++; continue; }
    const head = line.match(/^(#{1,3}) (.*)$/);
    if (head) {
      nodes.push(h(`h${head[1].length}`, {}, ...inline(head[2])));
      i++;
    } else if (line.startsWith("|")) {
      const rows = [];
      while (i < lines.length && lines[i].startsWith("|")) rows.push(lines[i++]);
      const body = rows.slice(2).map((r) => h("tr", {}, ...cells(r).map((c) => h("td", {}, ...inline(c)))));
      nodes.push(h("table.guide", {}, h("thead", {}, h("tr", {}, ...cells(rows[0]).map((c) => h("th", {}, ...inline(c))))), h("tbody", {}, ...body)));
    } else if (/^\d+\. /.test(line) || line.startsWith("- ")) {
      const ordered = /^\d+\. /.test(line);
      const items = [];
      while (i < lines.length && (ordered ? /^\d+\. /.test(lines[i]) : lines[i].startsWith("- "))) {
        items.push(h("li", {}, ...inline(lines[i++].replace(/^(\d+\. |- )/, ""))));
      }
      nodes.push(h(ordered ? "ol" : "ul", {}, ...items));
    } else if (line.startsWith("> ")) {
      const parts = [];
      while (i < lines.length && lines[i].startsWith(">")) parts.push(lines[i++].replace(/^> ?/, ""));
      nodes.push(h("p.note", {}, ...parts.flatMap((p, k) => (k ? [h("br", {}), ...inline(p)] : inline(p)))));
    } else {
      nodes.push(h("p", {}, ...inline(line)));
      i++;
    }
  }
  return nodes;
}

export async function render(ctx, root) {
  root.append(h("div.top", {}, h("a", { href: "#/settings" }, "← Cài đặt"), h("h1", {}, "How to use"), h("span", {})));
  const box = h("section.card.guide", {});
  root.append(box);
  try {
    const res = await fetch("data/how-to-use.md");
    if (!res.ok) throw new Error(String(res.status));
    box.append(...renderMarkdown(await res.text()));
  } catch {
    box.append(h("p", {}, "Không tải được hướng dẫn. Kiểm tra mạng rồi thử lại."));
  }
}
