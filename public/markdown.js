// Turns the reply into page elements. It never uses innerHTML, so replies can't inject code.

const INLINE = /(`+)([\s\S]+?)\1|\*\*([\s\S]+?)\*\*|\*([^\s*](?:[^*\n]*[^\s*])?)\*|\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g;

const make = (tag, ...children) => { const el = document.createElement(tag); el.append(...children); return el; };

function inline(parent, text) {
  let last = 0;
  for (const m of text.matchAll(INLINE)) {
    parent.append(text.slice(last, m.index));
    if (m[2] !== undefined) parent.append(make("code", m[2]));
    else if (m[3] !== undefined) parent.append(inline(make("strong"), m[3]));
    else if (m[4] !== undefined) parent.append(inline(make("em"), m[4]));
    else {
      const a = make("a", m[5]);
      Object.assign(a, { href: m[6], target: "_blank", rel: "noopener noreferrer" });
      parent.append(a);
    }
    last = m.index + m[0].length;
  }
  parent.append(text.slice(last));
  return parent;
}

function codeBlock(lang, code) {
  const button = make("button", "Copy code");
  button.type = "button";
  button.className = "copy-code";
  const box = make("div", make("div", make("span", lang || "code"), button), make("pre", make("code", code)));
  box.className = "code";
  box.firstChild.className = "code-bar";
  return box;
}

const ITEM = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
const cells = (row) => row.trim().replace(/^\||\|$/g, "").split("|").map((c) => c.trim());

function list(lines, start) {
  const [, indent, mark] = lines[start].match(ITEM);
  const ordered = /\d/.test(mark);
  const el = make(ordered ? "ol" : "ul");
  if (ordered) el.start = parseInt(mark, 10);
  let i = start;
  while (i < lines.length) {
    const m = lines[i].match(ITEM);
    if (m && m[1].length > indent.length + 1 && el.lastChild) {
      const [child, next] = list(lines, i);
      el.lastChild.append(child);
      i = next;
    } else if (m && m[1].length >= indent.length && /\d/.test(m[2]) === ordered) {
      el.append(inline(make("li"), m[3]));
      i++;
    } else if (!m && /^\s{2,}\S/.test(lines[i]) && !/^\s*```/.test(lines[i]) && el.lastChild) {
      el.lastChild.append(make("br"));
      inline(el.lastChild, lines[i].trim());
      i++;
    } else if (!lines[i].trim() && ITEM.test(lines[i + 1] || "")) i++;
    else break;
  }
  return [el, i];
}

export function renderMarkdown(source) {
  const out = document.createDocumentFragment();
  const lines = source.replace(/\r/g, "").split("\n");
  for (let i = 0; i < lines.length;) {
    const line = lines[i];
    const fence = line.match(/^\s*(`{3,})\s*([\w+#.-]*)/);
    const heading = line.match(/^(#{1,6})\s+(.*)$/);
    if (!line.trim()) i++;
    else if (fence) {
      const code = [];
      for (i++; i < lines.length && !lines[i].trim().startsWith(fence[1]); i++) code.push(lines[i]);
      i++;
      out.append(codeBlock(fence[2], code.join("\n")));
    } else if (heading) {
      out.append(inline(make(heading[1].length < 3 ? "h3" : "h4"), heading[2]));
      i++;
    } else if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(line)) { out.append(make("hr")); i++; }
    else if (ITEM.test(line)) { const [el, next] = list(lines, i); out.append(el); i = next; }
    else if (/^\s*>/.test(line)) {
      const quote = [];
      for (; i < lines.length && /^\s*>/.test(lines[i]); i++) quote.push(lines[i].replace(/^\s*>\s?/, ""));
      out.append(make("blockquote", renderMarkdown(quote.join("\n"))));
    } else if (line.includes("|") && /^\s*\|?\s*:?-+:?\s*(\|\s*:?-+:?\s*)+\|?\s*$/.test(lines[i + 1] || "")) {
      const table = make("table", make("thead", make("tr", ...cells(line).map((c) => inline(make("th"), c)))), make("tbody"));
      for (i += 2; i < lines.length && lines[i].includes("|"); i++) table.lastChild.append(make("tr", ...cells(lines[i]).map((c) => inline(make("td"), c))));
      const wrap = make("div", table);
      wrap.className = "table";
      out.append(wrap);
    } else {
      const text = [line];
      for (i++; i < lines.length && lines[i].trim() && !/^\s*(```|#{1,6}\s|>)/.test(lines[i]) && !ITEM.test(lines[i]); i++) text.push(lines[i]);
      const p = make("p");
      text.forEach((t, n) => { if (n) p.append(make("br")); inline(p, t.trim()); });
      out.append(p);
    }
  }
  return out;
}
