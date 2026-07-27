import React, { useState, useRef, useEffect, useCallback, useContext } from "react";
import { createRoot } from "react-dom/client";
const C = {
  paper: "#ffffff",
  pane: "#ffffff",
  paneAlt: "#f1f1ee",
  ink: "#23262b",
  faint: "#7b8087",
  line: "#d9d9d4",
  sage: "#7cae9b",
  blue: "#7aa6c9",
  rose: "#d59a86",
  mustard: "#e0b95c",
  lavender: "#a99fc9",
  mint: "#8fc7b0",
  red: "#c2503a",
  green: "#3f9d6b",
  sel: "#fdeec6"
};
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const fmt = (v, d = 2) => {
  if (typeof v !== "number") return String(v);
  if (Number.isInteger(v) && Math.abs(v) < 1e6) return String(v);
  return Math.abs(v) >= 100 ? v.toFixed(0) : Math.abs(v) >= 10 ? v.toFixed(1) : v.toFixed(d);
};
const CAT_TONES = [C.blue, C.red, C.mustard, C.sage, C.lavender, C.rose, C.mint, "#8892a8"];
const TYPE_LABEL = { q: "quant", n: "nominal", t: "temporal" };
const TYPE_TONE = { q: C.blue, n: C.mustard, t: C.sage };
const UICtx = React.createContext(null);
const useUI = () => useContext(UICtx);
const typeMatches = (want, have) => want === "any" || (Array.isArray(want) ? want.includes(have) : want === have);
function P({ ptype, value, doc, children, block, svg, onActivate, activateDoc }) {
  const ui = useUI();
  const acceptable = ui.accepting && typeMatches(ui.accepting.ptype, ptype);
  const Tag = svg ? "g" : block ? "div" : "span";
  const clickDoc = acceptable ? "L: ACCEPT   R: menu" : onActivate ? "L: " + (activateDoc || "activate") + "   R: menu" : "L/R: menu";
  return /* @__PURE__ */ React.createElement(
    Tag,
    {
      className: (svg ? "pres-svg" : "pres") + (acceptable ? " acceptable" : ""),
      onContextMenu: (e) => {
        e.preventDefault();
        e.stopPropagation();
        ui.openMenu(ptype, value, e.clientX, e.clientY);
      },
      onClick: (e) => {
        e.stopPropagation();
        if (acceptable) {
          e.preventDefault();
          ui.accepting.resolve({ ptype, value });
          ui.setAccepting(null);
        } else if (onActivate) onActivate();
        else ui.openMenu(ptype, value, e.clientX, e.clientY);
      },
      onMouseEnter: () => ui.setMouseDoc((doc || "<" + ptype + "> " + ui.labelFor(ptype, value)) + "   \u2014   " + clickDoc),
      onMouseLeave: () => ui.setMouseDoc(null)
    },
    children
  );
}
function Pres({ ptype, value }) {
  const ui = useUI();
  const label = ui.labelFor(ptype, value);
  const tone = ptype === "field" ? C.blue : ptype === "dataset" ? C.sage : ptype === "chart" ? C.mustard : ptype === "doc" ? C.red : ptype === "step" ? C.lavender : ptype === "cat" ? C.rose : C.paneAlt;
  return /* @__PURE__ */ React.createElement(P, { ptype, value }, /* @__PURE__ */ React.createElement("span", { style: { background: C.pane, border: "1px solid " + C.ink, borderLeft: "4px solid " + tone, padding: "0 5px", fontSize: 11, whiteSpace: "nowrap" } }, label));
}
function rng(seed) {
  return function() {
    seed |= 0;
    seed = seed + 1831565813 | 0;
    let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
    t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
    return ((t ^ t >>> 14) >>> 0) / 4294967296;
  };
}
const gauss = (r, m, sd) => {
  const u = 1 - r(), v = 1 - r();
  return m + sd * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
};
function makeSeabirds() {
  const r = rng(4021);
  const rows = [];
  const spec = [
    { species: "Petrel", wing: [212, 9], mass: [3720, 340], bill: [39, 2.2] },
    { species: "Skua", wing: [231, 8], mass: [4460, 390], bill: [47, 2.6] },
    { species: "Tern", wing: [196, 7], mass: [3110, 270], bill: [34, 1.9] }
  ];
  const islands = ["Brant", "Corr", "Dune"];
  spec.forEach((s, si) => {
    for (let i = 0; i < 30; i++) {
      const sex = r() < 0.5 ? "F" : "M";
      const k = sex === "M" ? 1.05 : 0.96;
      rows.push({
        species: s.species,
        island: islands[Math.floor(r() * (si === 2 ? 2 : 3))],
        sex,
        wing_mm: +gauss(r, s.wing[0] * k, s.wing[1]).toFixed(1),
        mass_g: Math.round(gauss(r, s.mass[0] * k, s.mass[1])),
        bill_mm: +gauss(r, s.bill[0] * k, s.bill[1]).toFixed(1)
      });
    }
  });
  return rows;
}
function makeClimate() {
  const r = rng(977);
  const cities = [
    { city: "Aster", base: 11, amp: 9, rain: 74 },
    { city: "Brine", base: 16, amp: 5, rain: 38 },
    { city: "Cobalt", base: 4, amp: 13, rain: 52 },
    { city: "Dell", base: 21, amp: 3, rain: 110 }
  ];
  const rows = [];
  cities.forEach((c) => {
    for (let m = 0; m < 24; m++) {
      const yr = 1 + Math.floor(m / 12), mo = m % 12 + 1;
      const season = Math.sin(m % 12 / 12 * 2 * Math.PI - Math.PI / 2);
      rows.push({
        city: c.city,
        month: "Y" + yr + "-" + String(mo).padStart(2, "0"),
        temp_c: +(c.base + c.amp * season + gauss(r, 0, 1.1)).toFixed(1),
        rain_mm: Math.max(2, Math.round(c.rain * (1 - 0.5 * season) + gauss(r, 0, 12)))
      });
    }
  });
  return rows;
}
function makeEngines() {
  const r = rng(15300);
  const origins = [
    { origin: "NA", hp: [175, 45], wt: [1620, 260], eff: 0.86 },
    { origin: "EU", hp: [128, 34], wt: [1330, 190], eff: 1.04 },
    { origin: "JP", hp: [108, 26], wt: [1180, 150], eff: 1.16 }
  ];
  const rows = [];
  origins.forEach((o) => {
    for (let i = 0; i < 14; i++) {
      const hp = Math.round(clamp(gauss(r, o.hp[0], o.hp[1]), 55, 320));
      const wt = Math.round(clamp(gauss(r, o.wt[0] + hp * 1.6, o.wt[1]), 850, 2600));
      const cyl = hp > 190 ? "8" : hp > 120 ? "6" : "4";
      rows.push({
        origin: o.origin,
        cyl,
        hp,
        weight_kg: wt,
        mpg: +clamp(5200 / wt * 12 * o.eff + gauss(r, 0, 2.2), 9, 52).toFixed(1)
      });
    }
  });
  return rows;
}
const DATASETS = {
  seabirds: {
    id: "seabirds",
    name: "seabirds",
    note: "90 field observations of 3 fictional seabird species",
    fields: [
      { name: "species", type: "n" },
      { name: "island", type: "n" },
      { name: "sex", type: "n" },
      { name: "wing_mm", type: "q" },
      { name: "mass_g", type: "q" },
      { name: "bill_mm", type: "q" }
    ],
    rows: makeSeabirds()
  },
  climate: {
    id: "climate",
    name: "climate",
    note: "24 months \xD7 4 fictional cities, temperature & rainfall",
    fields: [
      { name: "city", type: "n" },
      { name: "month", type: "t" },
      { name: "temp_c", type: "q" },
      { name: "rain_mm", type: "q" }
    ],
    rows: makeClimate()
  },
  engines: {
    id: "engines",
    name: "engines",
    note: "42 fictional car models: power, weight, economy",
    fields: [
      { name: "origin", type: "n" },
      { name: "cyl", type: "n" },
      { name: "hp", type: "q" },
      { name: "weight_kg", type: "q" },
      { name: "mpg", type: "q" }
    ],
    rows: makeEngines()
  }
};
const OPFS_DIR = "pbui-datasets";
const LS_INDEX_KEY = "pbui-datasets-index";
const LS_SPACES_KEY = "pbui-workspaces";
function loadSpaces(world) {
  try {
    const raw = localStorage.getItem(LS_SPACES_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || !Array.isArray(parsed.spaces) || !parsed.spaces.length) return null;
    let maxN = 0;
    const visit = (n) => {
      const m = Number(String(n.id).replace(/^n/, ""));
      if (Number.isFinite(m) && m > maxN) maxN = m;
      if (n.type === "split") {
        visit(n.a);
        visit(n.b);
      }
    };
    parsed.spaces.forEach((s) => visit(s.tree));
    if (maxN >= idc) idc = maxN + 1;
    return { spaces: parsed.spaces, cur: parsed.cur && parsed.spaces.some((s) => s.id === parsed.cur) ? parsed.cur : parsed.spaces[0].id };
  } catch (e) {
    console.warn("could not restore workspaces", e);
    return null;
  }
}
function saveSpaces(spaces, cur) {
  try {
    localStorage.setItem(LS_SPACES_KEY, JSON.stringify({ spaces, cur }));
  } catch (e) {
    console.warn("could not save workspaces", e);
  }
}
const opfsSupported = () => typeof navigator !== "undefined" && navigator.storage && navigator.storage.getDirectory;
async function opfsWrite(name, text) {
  if (!opfsSupported()) throw new Error("OPFS unavailable");
  const root = await navigator.storage.getDirectory();
  const dir = await root.getDirectoryHandle(OPFS_DIR, { create: true });
  const fh = await dir.getFileHandle(name + ".csv", { create: true });
  const w = await fh.createWritable();
  await w.write(text);
  await w.close();
}
async function opfsRead(name) {
  if (!opfsSupported()) throw new Error("OPFS unavailable");
  const root = await navigator.storage.getDirectory();
  const dir = await root.getDirectoryHandle(OPFS_DIR, { create: false });
  const fh = await dir.getFileHandle(name + ".csv", { create: false });
  const f = await fh.getFile();
  return f.text();
}
async function opfsDelete(name) {
  if (!opfsSupported()) return false;
  const root = await navigator.storage.getDirectory();
  const dir = await root.getDirectoryHandle(OPFS_DIR, { create: false });
  return dir.removeEntry(name + ".csv");
}
function lsReadIndex() {
  try {
    return JSON.parse(localStorage.getItem(LS_INDEX_KEY) || "[]");
  } catch {
    return [];
  }
}
function lsWriteIndex(idx) {
  try {
    localStorage.setItem(LS_INDEX_KEY, JSON.stringify(idx));
  } catch (e) {
    console.warn("localStorage full, CSV index not saved", e);
  }
}
function lsReadCSV(name) {
  try {
    return localStorage.getItem("pbui-dataset-" + name + ".csv");
  } catch {
    return null;
  }
}
function lsWriteCSV(name, text) {
  try {
    localStorage.setItem("pbui-dataset-" + name + ".csv", text);
    return true;
  } catch (e) {
    console.warn("localStorage full for CSV", name, e);
    return false;
  }
}
function lsDeleteCSV(name) {
  try {
    localStorage.removeItem("pbui-dataset-" + name + ".csv");
  } catch {
  }
}
function parseCSVRows(text) {
  const rows = [];
  let cur = [], field = "", inQ = false;
  const push = () => {
    cur.push(field);
    field = "";
  };
  const pushRow = () => {
    push();
    rows.push(cur);
    cur = [];
  };
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQ) {
      if (c === '"') {
        if (text[i + 1] === '"') {
          field += '"';
          i++;
        } else inQ = false;
      } else field += c;
    } else {
      if (c === '"') inQ = true;
      else if (c === ",") push();
      else if (c === "\r") {
      } else if (c === "\n") pushRow();
      else field += c;
    }
  }
  if (field !== "" || cur.length) pushRow();
  if (rows.length && rows[rows.length - 1].every((c) => c === "")) rows.pop();
  return rows;
}
const isNum = (s) => s !== "" && s !== null && s !== void 0 && !isNaN(Number(s));
const isISODate = (s) => {
  if (typeof s !== "string") return false;
  if (!/^\d{4}-\d{2}(-\d{2})?([ T]\d{2}:\d{2}(:\d{2})?)?/.test(s)) return false;
  const d = new Date(s);
  return !isNaN(d.getTime());
};
function inferType(values) {
  const nonEmpty = values.filter((v) => v !== "" && v != null);
  if (!nonEmpty.length) return "n";
  if (nonEmpty.every(isNum)) return "q";
  if (nonEmpty.length >= 3 && nonEmpty.filter(isISODate).length / nonEmpty.length > 0.8) return "t";
  return "n";
}
function parseCSV(text, name) {
  const rows = parseCSVRows(text);
  if (rows.length < 2) throw new Error("CSV needs a header row and at least one data row");
  const header = rows[0].map((h, i) => h && h.trim() || "col" + (i + 1));
  const body = rows.slice(1);
  const cols = header.length;
  const out = body.map((r) => {
    const o = {};
    for (let i = 0; i < cols; i++) {
      const raw = r[i];
      o[header[i]] = raw === void 0 || raw === "" ? null : raw;
    }
    return o;
  });
  const fields = header.map((h) => {
    const vals = out.map((r) => r[h]);
    const t = inferType(vals);
    return { name: h, type: t };
  });
  fields.forEach((f) => {
    if (f.type === "q") out.forEach((r) => {
      if (r[f.name] != null) r[f.name] = Number(r[f.name]);
    });
  });
  return {
    id: name,
    name,
    note: "uploaded CSV \xB7 " + out.length + " rows \xD7 " + fields.length + " cols",
    fields,
    rows: out
  };
}
const slugify = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "") || "dataset";
function uniqueDatasetName(base) {
  let s = slugify(base).slice(0, 28) || "dataset";
  if (!DATASETS[s]) return s;
  let n = 2;
  while (DATASETS[s + "_" + n]) n++;
  return s + "_" + n;
}
function registerDataset(ds) {
  DATASETS[ds.id] = ds;
}
async function persistDataset(ds, csvText) {
  const entry = { id: ds.id, name: ds.name, rows: ds.rows.length, cols: ds.fields.length, fields: ds.fields };
  const idx = lsReadIndex().filter((e) => e.id !== ds.id);
  idx.push(entry);
  lsWriteIndex(idx);
  if (opfsSupported()) {
    try {
      await opfsWrite(ds.id, csvText);
      return true;
    } catch (e) {
      console.warn("OPFS write failed, falling back to localStorage", e);
    }
  }
  return lsWriteCSV(ds.id, csvText);
}
async function deletePersistedDataset(id) {
  const idx = lsReadIndex().filter((e) => e.id !== id);
  lsWriteIndex(idx);
  lsDeleteCSV(id);
  if (opfsSupported()) {
    try {
      await opfsDelete(id);
    } catch (e) {
    }
  }
}
async function loadPersistedDatasets() {
  const idx = lsReadIndex();
  const loaded = [];
  for (const e of idx) {
    let text = null;
    if (opfsSupported()) {
      try {
        text = await opfsRead(e.id);
      } catch {
      }
    }
    if (text == null) text = lsReadCSV(e.id);
    if (text == null) continue;
    try {
      const ds = parseCSV(text, e.id);
      if (e.name && e.name !== ds.name) ds.name = e.name;
      registerDataset(ds);
      loaded.push(ds);
    } catch (err) {
      console.warn("could not re-parse persisted dataset", e.id, err);
    }
  }
  return loaded;
}
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 3988292384 ^ c >>> 1 : c >>> 1;
    t[n] = c >>> 0;
  }
  return t;
})();
function crc32(bytes) {
  let c = 4294967295;
  for (let i = 0; i < bytes.length; i++) c = CRC_TABLE[(c ^ bytes[i]) & 255] ^ c >>> 8;
  return (c ^ 4294967295) >>> 0;
}
const u16 = (v) => [v & 255, v >>> 8 & 255];
const u32 = (v) => [v & 255, v >>> 8 & 255, v >>> 16 & 255, v >>> 24 & 255];
const DOS_TIME = u16(0);
const DOS_DATE = u16(33);
const canDeflate = typeof CompressionStream !== "undefined";
async function deflateRaw(bytes) {
  const cs = new CompressionStream("deflate-raw");
  const w = cs.writable.getWriter();
  w.write(bytes);
  w.close();
  const out = [];
  const r = cs.readable.getReader();
  for (; ; ) {
    const { done, value } = await r.read();
    if (done) break;
    out.push(value);
  }
  const len = out.reduce((a, b) => a + b.length, 0);
  const res = new Uint8Array(len);
  let p = 0;
  for (const b of out) {
    res.set(b, p);
    p += b.length;
  }
  return res;
}
class ZipWriter {
  constructor() {
    this.entries = [];
    this.offset = 0;
    this.chunks = [];
  }
  async add(name, data, { store = false } = {}) {
    const bytes = typeof data === "string" ? new TextEncoder().encode(data) : data instanceof Uint8Array ? data : new Uint8Array(data);
    const crc = crc32(bytes);
    let payload, method;
    if (store || !canDeflate) {
      payload = bytes;
      method = 0;
    } else {
      payload = await deflateRaw(bytes);
      method = 8;
    }
    const nameBytes = new TextEncoder().encode(name);
    const local = [
      ...u32(67324752),
      ...u16(20),
      ...u16(0),
      ...u16(method),
      ...DOS_TIME,
      ...DOS_DATE,
      ...u32(crc),
      ...u32(payload.length),
      ...u32(bytes.length),
      ...u16(nameBytes.length),
      ...u16(0)
    ];
    this.chunks.push(new Uint8Array(local), nameBytes, payload);
    this.entries.push({ name: nameBytes, crc, compSize: payload.length, uncompSize: bytes.length, method, offset: this.offset });
    this.offset += local.length + nameBytes.length + payload.length;
  }
  async blob() {
    const cd = [];
    let cdSize = 0;
    for (const e of this.entries) {
      const rec = [
        ...u32(33639248),
        ...u16(20),
        ...u16(20),
        ...u16(0),
        ...u16(e.method),
        ...DOS_TIME,
        ...DOS_DATE,
        ...u32(e.crc),
        ...u32(e.compSize),
        ...u32(e.uncompSize),
        ...u16(e.name.length),
        ...u16(0),
        ...u16(0),
        ...u16(0),
        ...u16(0),
        ...u32(0),
        ...u32(e.offset)
      ];
      cd.push(new Uint8Array(rec), e.name);
      cdSize += rec.length + e.name.length;
    }
    const cdOffset = this.offset;
    const eocd = [
      ...u32(101010256),
      ...u16(0),
      ...u16(0),
      ...u16(this.entries.length),
      ...u16(this.entries.length),
      ...u32(cdSize),
      ...u32(cdOffset),
      ...u16(0)
    ];
    this.chunks.push(...cd, new Uint8Array(eocd));
    return new Blob(this.chunks, { type: "application/zip" });
  }
}
function csvField(v) {
  const s = v == null ? "" : String(v);
  return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
function datasetToCSV(ds) {
  const head = ds.fields.map((f) => csvField(f.name)).join(",");
  const rows = ds.rows.map((r) => ds.fields.map((f) => csvField(r[f.name])).join(","));
  return [head, ...rows].join("\n") + "\n";
}
async function svgToPngBlob(svgEl, scale = 2) {
  const clone = svgEl.cloneNode(true);
  const w = svgEl.viewBox.baseVal.width || svgEl.clientWidth || 560;
  const h = svgEl.viewBox.baseVal.height || svgEl.clientHeight || 300;
  clone.setAttribute("width", w);
  clone.setAttribute("height", h);
  if (!clone.getAttribute("xmlns")) clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
  const xml = new XMLSerializer().serializeToString(clone);
  const dataUrl = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(xml);
  const img = new Image();
  await new Promise((res, rej) => {
    img.onload = res;
    img.onerror = rej;
    img.src = dataUrl;
  });
  const canvas = document.createElement("canvas");
  canvas.width = w * scale;
  canvas.height = h * scale;
  const ctx = canvas.getContext("2d");
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
  return new Promise((res) => canvas.toBlob(res, "image/png"));
}
function downloadBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1e3);
}
let stepc = 0;
const mkStep = (kind, cfg) => ({ id: "s" + ++stepc, kind, on: true, ...cfg });
const AGGS = ["mean", "sum", "min", "max", "count"];
const DOPS = ["+", "-", "*", "/", "log10"];
const FOPS = ["=", "\u2260", ">", "<"];
function applyAgg(fn, vals) {
  if (fn === "count") return vals.length;
  if (!vals.length) return 0;
  if (fn === "sum") return vals.reduce((a, b) => a + b, 0);
  if (fn === "mean") return vals.reduce((a, b) => a + b, 0) / vals.length;
  if (fn === "min") return Math.min(...vals);
  return Math.max(...vals);
}
const aggName = (fn, field) => fn === "count" ? "count" : fn + "_" + field;
function schemaAfter(datasetId, steps, uptoExclusive) {
  let fields = DATASETS[datasetId].fields.map((f) => ({ ...f }));
  const n = uptoExclusive == null ? steps.length : uptoExclusive;
  for (let i = 0; i < n; i++) {
    const s = steps[i];
    if (!s.on) continue;
    if (s.kind === "derive") fields = [...fields.filter((f) => f.name !== s.name), { name: s.name, type: "q" }];
    if (s.kind === "summarize") {
      const by = fields.find((f) => f.name === s.by);
      fields = [...by ? [by] : [], { name: aggName(s.fn, s.field), type: "q" }];
    }
  }
  return fields;
}
function evaluate(datasetId, steps) {
  const ds = DATASETS[datasetId];
  let rows = ds.rows;
  let fields = ds.fields.map((f) => ({ ...f }));
  const fmap = () => Object.fromEntries(fields.map((f) => [f.name, f.type]));
  let err = null;
  for (const s of steps) {
    if (!s.on) continue;
    if (s.kind === "filter") {
      const t = fmap()[s.field];
      if (t === void 0) {
        err = "filter refers to missing field " + s.field;
        continue;
      }
      if (s.value === "" || s.value == null) continue;
      const val = t === "q" ? +s.value : s.value;
      rows = rows.filter((r) => {
        const v = r[s.field];
        if (s.op === "=") return String(v) === String(val);
        if (s.op === "\u2260") return String(v) !== String(val);
        if (s.op === ">") return +v > +val;
        return +v < +val;
      });
    } else if (s.kind === "derive") {
      rows = rows.map((r) => {
        let v;
        if (s.op === "log10") {
          const a = +r[s.a];
          v = a > 0 ? Math.log10(a) : NaN;
        } else {
          const a = +r[s.a], b = +r[s.b];
          v = s.op === "+" ? a + b : s.op === "-" ? a - b : s.op === "*" ? a * b : b === 0 ? NaN : a / b;
        }
        return { ...r, [s.name]: Number.isFinite(v) ? +v.toFixed(3) : null };
      }).filter((r) => r[s.name] !== null);
      fields = [...fields.filter((f) => f.name !== s.name), { name: s.name, type: "q" }];
    } else if (s.kind === "summarize") {
      const groups = /* @__PURE__ */ new Map();
      rows.forEach((r) => {
        const k = String(r[s.by]);
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k).push(r);
      });
      const out = [];
      const byType = fmap()[s.by] || "n";
      groups.forEach((grp, k) => {
        const vals = s.fn === "count" ? grp : grp.map((r) => +r[s.field]).filter(Number.isFinite);
        out.push({ [s.by]: k, [aggName(s.fn, s.field)]: +applyAgg(s.fn, vals).toFixed(3) });
      });
      rows = out;
      fields = [{ name: s.by, type: byType }, { name: aggName(s.fn, s.field), type: "q" }];
    } else if (s.kind === "sort") {
      const t = fmap()[s.field];
      rows = [...rows].sort((a, b) => {
        const va = a[s.field], vb = b[s.field];
        const c = t === "q" ? +va - +vb : String(va).localeCompare(String(vb));
        return s.dir === "asc" ? c : -c;
      });
    } else if (s.kind === "limit") {
      rows = rows.slice(0, Math.max(1, +s.n || 10));
    }
  }
  return { rows, fields, err };
}
const stepLabel = (s) => {
  if (s.kind === "filter") return "filter " + s.field + " " + s.op + " " + s.value;
  if (s.kind === "derive") return "derive " + s.name + " = " + (s.op === "log10" ? "log10(" + s.a + ")" : s.a + " " + s.op + " " + s.b);
  if (s.kind === "summarize") return "group " + s.by + " \u2192 " + aggName(s.fn, s.field);
  if (s.kind === "sort") return "sort " + s.field + " " + (s.dir === "asc" ? "\u2191" : "\u2193");
  return "limit " + s.n;
};
let seqc = 0, notec = 0, snapc = 0, docc = 0, deckc = 0, slidec = 0;
const GEOMS = ["point", "line", "bar", "area"];
const SLOTS = ["x", "y", "color", "size", "facet"];
const DOC_NAMES = ["\u03B1", "\u03B2", "\u03B3", "\u03B4", "\u03B5", "\u03B6", "\u03B7", "\u03B8", "\u03B9", "\u03BA", "\u03BB", "\u03BC"];
function defaultChart(datasetId) {
  const ds = DATASETS[datasetId];
  const qs = ds.fields.filter((f) => f.type === "q").map((f) => f.name);
  const nom = ds.fields.find((f) => f.type === "n");
  const temp = ds.fields.find((f) => f.type === "t");
  return {
    datasetId,
    steps: [],
    geom: temp ? "line" : "point",
    mapping: { x: temp ? temp.name : qs[0] || null, y: qs[temp ? 0 : 1] || qs[0] || null, color: nom ? nom.name : null, size: null, facet: null },
    yScale: "linear"
  };
}
const cloneChart = (c) => JSON.parse(JSON.stringify(c));
class World {
  constructor() {
    this.notify = null;
    this.trace = [];
    this.docs = [];
    this.activeId = null;
    this.snaps = [];
    this.pins = [null, null];
    this.watch = [{ id: ++notec, ptype: "dataset", value: "seabirds" }, { id: ++notec, ptype: "field", value: "mass_g" }];
    this.decks = [];
    this.activeDeckId = null;
    this.presentingDeck = null;
    const a = this.newDoc("seabirds", true);
    const b = this.newDoc("climate", true);
    b.chart.mapping = { x: "month", y: "temp_c", color: "city", size: null, facet: null };
    b.chart.geom = "line";
    this.activeId = a.id;
    this.seedSnaps();
    this.trace = [];
    this.inspected = { title: "<dataset> seabirds", value: describeDataset("seabirds") };
    this.seedDeck();
  }
  bump() {
    this.notify && this.notify();
  }
  log(type, data) {
    this.trace.push({ seq: ++seqc, type, data: data || {} });
    this.bump();
  }
  inspect(title, value) {
    this.inspected = { title, value };
    this.log("inspected", { title });
  }
  /* ---- documents ---- */
  doc(id) {
    return this.docs.find((d) => d.id === id) || this.docs.find((d) => d.id === this.activeId) || this.docs[0];
  }
  active() {
    return this.doc(this.activeId);
  }
  newDoc(datasetId, quiet) {
    const d = { id: "d" + ++docc, name: DOC_NAMES[(docc - 1) % DOC_NAMES.length] + (docc > DOC_NAMES.length ? "'" : ""), chart: defaultChart(datasetId || "seabirds") };
    this.docs.push(d);
    this.activeId = d.id;
    if (!quiet) this.log("doc_added", { chart: d.name, dataset: d.chart.datasetId });
    return d;
  }
  setActive(id) {
    const d = this.doc(id);
    if (d && this.activeId !== d.id) {
      this.activeId = d.id;
      this.log("doc_activated", { chart: d.name, note: "object-menu verbs now act on it" });
    }
  }
  renameDoc(id, name) {
    const d = this.doc(id);
    if (d && name) {
      d.name = name;
      this.log("doc_renamed", { chart: name });
    }
  }
  dupDoc(id) {
    const src = this.doc(id);
    if (!src) return;
    const d = { id: "d" + ++docc, name: src.name + "\u2032", chart: cloneChart(src.chart) };
    this.docs.push(d);
    this.activeId = d.id;
    this.log("doc_duplicated", { from: src.name, chart: d.name });
    return d;
  }
  deleteDoc(id) {
    if (this.docs.length < 2) return;
    const d = this.doc(id);
    if (!d) return;
    this.docs = this.docs.filter((x) => x.id !== d.id);
    if (this.activeId === d.id) this.activeId = this.docs[0].id;
    this.log("doc_removed", { chart: d.name, note: "tiles that showed it fall back to " + this.active().name });
  }
  /* ---- per-document chart mutation (docId first; falls back to active) ---- */
  setDataset(docId, id) {
    const d = this.doc(docId);
    if (!d || d.chart.datasetId === id) return;
    d.chart = defaultChart(id);
    this.log("source_set", { chart: d.name, dataset: id, note: "pipeline reset, default encoding inferred" });
  }
  addStep(docId, step) {
    const d = this.doc(docId);
    d.chart.steps.push(step);
    this.log("step_added", { chart: d.name, step: stepLabel(step) });
  }
  updateStep(docId, id, patch) {
    const d = this.doc(docId);
    d.chart.steps = d.chart.steps.map((s) => s.id === id ? { ...s, ...patch } : s);
    this.bump();
  }
  toggleStep(docId, id) {
    const d = this.doc(docId);
    const s = d.chart.steps.find((x) => x.id === id);
    if (s) {
      s.on = !s.on;
      this.log("step_toggled", { chart: d.name, step: stepLabel(s), on: s.on });
    }
  }
  removeStep(docId, id) {
    const d = this.doc(docId);
    const s = d.chart.steps.find((x) => x.id === id);
    d.chart.steps = d.chart.steps.filter((x) => x.id !== id);
    this.log("step_removed", { chart: d.name, step: s ? stepLabel(s) : id });
  }
  moveStep(docId, id, dir) {
    const d = this.doc(docId);
    const i = d.chart.steps.findIndex((s) => s.id === id);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= d.chart.steps.length) return;
    const a = d.chart.steps;
    [a[i], a[j]] = [a[j], a[i]];
    this.log("step_moved", { chart: d.name, step: stepLabel(a[j]), dir: dir < 0 ? "up" : "down" });
  }
  setMapping(docId, slot, field) {
    const d = this.doc(docId);
    d.chart.mapping = { ...d.chart.mapping, [slot]: field };
    this.log("encoded", { chart: d.name, slot, field: field || "(none)" });
  }
  setGeom(docId, g) {
    const d = this.doc(docId);
    d.chart.geom = g;
    this.log("geom_set", { chart: d.name, geom: g });
  }
  setYScale(docId, s) {
    const d = this.doc(docId);
    d.chart.yScale = s;
    this.log("scale_set", { chart: d.name, y: s });
  }
  filterToCat(docId, field, value, keep) {
    this.addStep(docId, mkStep("filter", { field, op: keep ? "=" : "\u2260", value: String(value) }));
  }
  /* find which document owns a step (object menus don't know) */
  docOfStep(stepId) {
    return this.docs.find((d) => d.chart.steps.some((s) => s.id === stepId));
  }
  /* ---- snapshots ---- */
  snapshot(docId, name) {
    const d = this.doc(docId);
    const s = { id: "snap" + ++snapc, name: name || d.name + "-" + snapc, chart: cloneChart(d.chart), at: (/* @__PURE__ */ new Date()).toLocaleTimeString() };
    this.snaps.push(s);
    this.log("snapshotted", { from: d.name, chart: s.name });
    return s;
  }
  restoreSnap(id, docId) {
    const s = this.snaps.find((x) => x.id === id);
    if (s) {
      const d = this.doc(docId);
      d.chart = cloneChart(s.chart);
      this.log("restored", { chart: s.name, into: d.name });
    }
  }
  restoreAsNew(id) {
    const s = this.snaps.find((x) => x.id === id);
    if (!s) return;
    const d = this.newDoc(s.chart.datasetId, true);
    d.chart = cloneChart(s.chart);
    this.log("restored", { chart: s.name, into: d.name + " (new document)" });
    return d;
  }
  deleteSnap(id) {
    const s = this.snaps.find((x) => x.id === id);
    this.snaps = this.snaps.filter((x) => x.id !== id);
    this.pins = this.pins.map((p) => p === id ? null : p);
    this.log("snap_deleted", { chart: s ? s.name : id });
  }
  pinSnap(slot, id) {
    this.pins[slot] = id;
    this.log("pinned", { slot: slot === 0 ? "A" : "B", chart: (this.snaps.find((s) => s.id === id) || {}).name });
  }
  /* ---- slide decks ---- */
  activeDeck() {
    return this.decks.find((d) => d.id === this.activeDeckId) || this.decks[0];
  }
  deck(id) {
    return this.decks.find((d) => d.id === id) || this.activeDeck();
  }
  newDeck(name) {
    const d = { id: "deck" + ++deckc, name: name || "deck-" + deckc, slides: [], activeSlideIdx: 0 };
    this.decks.push(d);
    this.activeDeckId = d.id;
    this.log("deck_added", { deck: d.name });
    return d;
  }
  renameDeck(id, name) {
    const d = this.deck(id);
    if (d && name) {
      d.name = name;
      this.log("deck_renamed", { deck: name });
    }
  }
  deleteDeck(id) {
    if (this.decks.length < 2) return;
    const d = this.deck(id);
    if (!d) return;
    this.decks = this.decks.filter((x) => x.id !== d.id);
    if (this.activeDeckId === d.id) this.activeDeckId = this.decks[0].id;
    if (this.presentingDeck === d.id) this.presentingDeck = null;
    this.log("deck_removed", { deck: d.name });
  }
  addSlide(deckId, snapId) {
    const d = this.deck(deckId);
    if (!d) return;
    const s = { id: "slide" + ++slidec, snapId: snapId || null, markdown: "" };
    d.slides.push(s);
    d.activeSlideIdx = d.slides.length - 1;
    this.log("slide_added", { deck: d.name, snap: snapId ? (this.snaps.find((x) => x.id === snapId) || {}).name : "(text)" });
    return s;
  }
  /* add the given snapshot as a NEW slide on the active deck (accept-flow target) */
  addSnapToActiveDeck(snapId) {
    if (!this.activeDeck()) this.newDeck();
    return this.addSlide(this.activeDeckId, snapId);
  }
  removeSlide(deckId, slideId) {
    const d = this.deck(deckId);
    if (!d) return;
    const s = d.slides.find((x) => x.id === slideId);
    d.slides = d.slides.filter((x) => x.id !== slideId);
    d.activeSlideIdx = Math.max(0, Math.min(d.activeSlideIdx, d.slides.length - 1));
    this.log("slide_removed", { deck: d.name, had_snap: s && s.snapId ? "yes" : "no" });
  }
  moveSlide(deckId, slideId, dir) {
    const d = this.deck(deckId);
    if (!d) return;
    const i = d.slides.findIndex((s) => s.id === slideId);
    const j = i + dir;
    if (i < 0 || j < 0 || j >= d.slides.length) return;
    const a = d.slides;
    [a[i], a[j]] = [a[j], a[i]];
    d.activeSlideIdx = j;
    this.log("slide_moved", { deck: d.name, dir: dir < 0 ? "up" : "down" });
  }
  setSlideSnap(deckId, slideId, snapId) {
    const d = this.deck(deckId);
    if (!d) return;
    const s = d.slides.find((x) => x.id === slideId);
    if (!s) return;
    s.snapId = snapId;
    this.log("slide_snap_set", { deck: d.name, snap: (this.snaps.find((x) => x.id === snapId) || {}).name });
  }
  setSlideMarkdown(deckId, slideId, md) {
    const d = this.deck(deckId);
    const s = d && d.slides.find((x) => x.id === slideId);
    if (s) {
      s.markdown = md;
      this.bump();
    }
  }
  setActiveSlide(deckId, idx) {
    const d = this.deck(deckId);
    if (d) {
      d.activeSlideIdx = Math.max(0, Math.min(idx, d.slides.length - 1));
      this.bump();
    }
  }
  startPresent(deckId) {
    this.presentingDeck = deckId;
    const d = this.deck(deckId);
    if (d) d.activeSlideIdx = Math.max(0, Math.min(d.activeSlideIdx, d.slides.length - 1));
    this.log("present_started", { deck: (this.deck(deckId) || {}).name });
  }
  stopPresent() {
    if (this.presentingDeck) {
      this.log("present_stopped", { deck: (this.deck(this.presentingDeck) || {}).name });
      this.presentingDeck = null;
    }
  }
  watchAdd(ptype, value) {
    this.watch.push({ id: ++notec, ptype, value });
    this.log("watched", { ptype });
  }
  watchRemove(id) {
    this.watch = this.watch.filter((n) => n.id !== id);
    this.log("watch_removed", { id });
  }
  /* ---- uploaded CSV datasets (OPFS-persisted) ---- */
  importDataset(ds, csvText) {
    registerDataset(ds);
    this.log("dataset_imported", { dataset: ds.id, rows: ds.rows.length, cols: ds.fields.length });
  }
  removeDataset(id) {
    if (DATASETS[id].note && DATASETS[id].note.startsWith("uploaded")) {
      delete DATASETS[id];
      const fallback = Object.keys(DATASETS)[0];
      this.docs.forEach((d) => {
        if (d.chart.datasetId === id) {
          d.chart = defaultChart(fallback);
        }
      });
      this.log("dataset_removed", { dataset: id });
    }
  }
  seedSnaps() {
    const c1 = defaultChart("climate");
    c1.mapping = { x: "month", y: "temp_c", color: "city", size: null, facet: null };
    c1.geom = "line";
    this.snaps.push({ id: "snap" + ++snapc, name: "city-temps", chart: c1, at: "seed" });
    const c2 = defaultChart("engines");
    c2.steps = [mkStep("summarize", { by: "origin", field: "mpg", fn: "mean" })];
    c2.mapping = { x: "origin", y: "mean_mpg", color: "origin", size: null, facet: null };
    c2.geom = "bar";
    this.snaps.push({ id: "snap" + ++snapc, name: "mpg-by-origin", chart: c2, at: "seed" });
  }
  seedDeck() {
    const d = { id: "deck" + ++deckc, name: "intro", slides: [], activeSlideIdx: 0 };
    const s0 = this.snaps[0], s1 = this.snaps[1];
    d.slides.push({ id: "slide" + ++slidec, snapId: s0 ? s0.id : null, markdown: "# City temperatures\n\nSeasonal **temperature** by city over 24 months." });
    d.slides.push({ id: "slide" + ++slidec, snapId: null, markdown: "## A text-only slide\n\nBullet points work:\n\n- first point\n- *italic* and `code`\n- third" });
    d.slides.push({ id: "slide" + ++slidec, snapId: s1 ? s1.id : null, markdown: "# MPG by origin\n\nMean `mpg` grouped by origin, as a bar chart." });
    this.decks.push(d);
    this.activeDeckId = d.id;
  }
}
function fieldStats(datasetId, steps, name) {
  const { rows, fields } = evaluate(datasetId, steps);
  const f = fields.find((x) => x.name === name);
  if (!f) return null;
  const vals = rows.map((r) => r[name]);
  if (f.type === "q") {
    const nums = vals.map(Number).filter(Number.isFinite);
    const mean = nums.reduce((a, b) => a + b, 0) / (nums.length || 1);
    const sd = Math.sqrt(nums.reduce((a, b) => a + (b - mean) * (b - mean), 0) / (nums.length || 1));
    return { type: "quantitative", n: nums.length, min: +Math.min(...nums).toFixed(2), max: +Math.max(...nums).toFixed(2), mean: +mean.toFixed(2), sd: +sd.toFixed(2) };
  }
  const counts = {};
  vals.forEach((v) => {
    counts[v] = (counts[v] || 0) + 1;
  });
  return { type: f.type === "t" ? "temporal" : "nominal", n: vals.length, distinct: Object.keys(counts).length, levels: counts };
}
function describeDataset(id) {
  const d = DATASETS[id];
  return { presentationType: "dataset", name: d.name, rows: d.rows.length, note: d.note, fields: Object.fromEntries(d.fields.map((f) => [f.name, TYPE_LABEL[f.type]])) };
}
function niceTicks(lo, hi, n = 5) {
  if (!(hi > lo)) return [lo];
  const span = hi - lo, raw = span / n;
  const mag = Math.pow(10, Math.floor(Math.log10(raw)));
  const norm = raw / mag;
  const step = (norm < 1.5 ? 1 : norm < 3.5 ? 2 : norm < 7.5 ? 5 : 10) * mag;
  const t0 = Math.ceil(lo / step) * step;
  const out = [];
  for (let v = t0; v <= hi + 1e-9; v += step) out.push(+v.toFixed(10));
  return out;
}
const hexLerp = (a, b, t) => {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return "#" + pa.map((v, i) => Math.round(v + (pb[i] - v) * t).toString(16).padStart(2, "0")).join("");
};
function buildPlot(chart, W, H, mini) {
  const { rows, fields, err } = evaluate(chart.datasetId, chart.steps);
  const ftype = Object.fromEntries(fields.map((f) => [f.name, f.type]));
  const m = chart.mapping, geom = chart.geom;
  const problems = [];
  if (err) problems.push(err);
  for (const slot of SLOTS) if (m[slot] && !ftype[m[slot]]) problems.push(slot + " \u21A6 " + m[slot] + " is not in the pipeline output");
  if (!m.x || !ftype[m.x]) problems.push("map x to a field");
  if (!m.y || !ftype[m.y]) problems.push("map y to a field");
  if (rows.length === 0) problems.push("pipeline output is empty \u2014 a filter step is too strict");
  if (problems.length) return { problems, rows };
  const xT = ftype[m.x], yT = ftype[m.y];
  if (geom === "bar" && xT === "q") problems.push("bar wants a nominal/temporal x (or group+summarize first)");
  if (yT !== "q") problems.push("y must be quantitative for geom " + geom);
  if (problems.length) return { problems, rows };
  let facetVals = [null];
  if (m.facet && ftype[m.facet] !== "q") {
    facetVals = [...new Set(rows.map((r) => String(r[m.facet])))].sort().slice(0, 6);
  }
  const nf = facetVals.length;
  const cols = nf <= 1 ? 1 : nf === 2 ? 2 : nf <= 4 ? 2 : 3;
  const rws = Math.ceil(nf / cols);
  let colorMode = null, cats = [], cramp = null;
  if (m.color) {
    if (ftype[m.color] === "q") {
      const vals = rows.map((r) => +r[m.color]).filter(Number.isFinite);
      const lo = Math.min(...vals), hi = Math.max(...vals);
      colorMode = "q";
      cramp = { lo, hi };
    } else {
      colorMode = "n";
      cats = [...new Set(rows.map((r) => String(r[m.color])))].sort().slice(0, 8);
    }
  }
  const colorOf = (r) => {
    if (!colorMode) return C.blue;
    if (colorMode === "q") {
      const t = cramp.hi > cramp.lo ? (+r[m.color] - cramp.lo) / (cramp.hi - cramp.lo) : 0.5;
      return hexLerp(C.blue, C.red, clamp(t, 0, 1));
    }
    const i = cats.indexOf(String(r[m.color]));
    return i < 0 ? C.faint : CAT_TONES[i % CAT_TONES.length];
  };
  let xCats = null, xLo = 0, xHi = 1;
  if (xT === "q") {
    const vals = rows.map((r) => +r[m.x]).filter(Number.isFinite);
    xLo = Math.min(...vals);
    xHi = Math.max(...vals);
    if (xLo === xHi) {
      xLo -= 1;
      xHi += 1;
    }
    const pad = (xHi - xLo) * 0.05;
    xLo -= pad;
    xHi += pad;
  } else {
    xCats = [...new Set(rows.map((r) => String(r[m.x])))];
    if (xT === "n") xCats.sort();
    else xCats.sort();
  }
  const yvals = rows.map((r) => +r[m.y]).filter(Number.isFinite);
  let yLo = Math.min(...yvals), yHi = Math.max(...yvals);
  const log = chart.yScale === "log" && yLo > 0;
  if (geom === "bar" || geom === "area") {
    if (!log) {
      yLo = Math.min(0, yLo);
      yHi = Math.max(0, yHi);
    }
  }
  if (yLo === yHi) {
    yLo -= 1;
    yHi += 1;
  }
  if (!log) {
    const pad = (yHi - yLo) * 0.06;
    yHi += pad;
    if (!(geom === "bar" || geom === "area")) yLo -= pad;
  }
  const ly = (v) => Math.log10(v);
  let sLo = 0, sHi = 1;
  if (m.size && ftype[m.size] === "q") {
    const vals = rows.map((r) => +r[m.size]).filter(Number.isFinite);
    sLo = Math.min(...vals);
    sHi = Math.max(...vals);
  }
  const rOf = (r) => {
    if (!m.size || ftype[m.size] !== "q") return mini ? 2.4 : 4;
    const t = sHi > sLo ? (+r[m.size] - sLo) / (sHi - sLo) : 0.5;
    return (mini ? 1.6 : 3) + Math.sqrt(clamp(t, 0, 1)) * (mini ? 4 : 8);
  };
  const legendW = colorMode && !mini ? 96 : 0;
  const padL = mini ? 26 : 40, padB = mini ? 14 : 24, padT = nf > 1 ? mini ? 12 : 16 : mini ? 4 : 8, padR = mini ? 4 : 8;
  const gapX = mini ? 6 : 12, gapY = mini ? 6 : 14;
  const plotW = W - legendW;
  const pw = (plotW - padL - padR - gapX * (cols - 1)) / cols;
  const ph = (H - padT * rws - padB - gapY * (rws - 1)) / rws;
  const sx = (v) => {
    if (xT === "q") return (+v - xLo) / (xHi - xLo) * pw;
    const i = xCats.indexOf(String(v));
    return (i + 0.5) / xCats.length * pw;
  };
  const syRaw = (v) => {
    if (log) return (1 - (ly(+v) - ly(yLo)) / (ly(yHi) - ly(yLo))) * ph;
    return (1 - (+v - yLo) / (yHi - yLo)) * ph;
  };
  const yTicks = log ? niceTicks(ly(yLo), ly(yHi), 4).map((e) => ({ v: Math.pow(10, e), label: fmt(Math.pow(10, e)) })) : niceTicks(yLo, yHi, mini ? 3 : 5).map((v) => ({ v, label: fmt(v) }));
  const xTicks = xT === "q" ? niceTicks(xLo, xHi, mini ? 3 : 5).map((v) => ({ pos: sx(v), label: fmt(v) })) : xCats.map((c, i) => ({ pos: sx(c), label: c, i })).filter((t, i) => {
    const max = mini ? 4 : Math.max(3, Math.floor(pw / 34));
    const stride = Math.ceil(xCats.length / max);
    return i % stride === 0;
  });
  const panels = facetVals.map((fv, pi) => {
    const col = pi % cols, row = Math.floor(pi / cols);
    const x0 = padL + col * (pw + gapX);
    const py0 = padT + row * (ph + gapY + (nf > 1 ? padT : 0));
    const prows = fv === null ? rows : rows.filter((r) => String(r[m.facet]) === fv);
    const marks = [];
    const baseline = log ? ph : syRaw(clamp(0, yLo, yHi));
    if (geom === "point") {
      prows.forEach((r) => {
        if (!Number.isFinite(+r[m.y])) return;
        marks.push({ kind: "c", x: sx(r[m.x]), y: syRaw(r[m.y]), r: rOf(r), fill: colorOf(r), row: r });
      });
    } else if (geom === "line" || geom === "area") {
      const groups = /* @__PURE__ */ new Map();
      prows.forEach((r) => {
        const k = colorMode === "n" ? String(r[m.color]) : "\xB7";
        if (!groups.has(k)) groups.set(k, []);
        groups.get(k).push(r);
      });
      groups.forEach((grp, k) => {
        const sorted = [...grp].sort((a, b) => xT === "q" ? +a[m.x] - +b[m.x] : xCats.indexOf(String(a[m.x])) - xCats.indexOf(String(b[m.x])));
        const pts = sorted.filter((r) => Number.isFinite(+r[m.y])).map((r) => [sx(r[m.x]), syRaw(r[m.y]), r]);
        if (pts.length < 2) {
          pts.forEach(([x, y, r]) => marks.push({ kind: "c", x, y, r: rOf(r), fill: colorOf(r), row: r }));
          return;
        }
        const tone = colorMode === "n" ? CAT_TONES[Math.max(0, cats.indexOf(k)) % CAT_TONES.length] : colorMode === "q" ? C.faint : C.blue;
        const d = pts.map(([x, y], i) => (i ? "L" : "M") + x.toFixed(1) + " " + y.toFixed(1)).join(" ");
        if (geom === "area") {
          const ad = d + " L" + pts[pts.length - 1][0].toFixed(1) + " " + baseline.toFixed(1) + " L" + pts[0][0].toFixed(1) + " " + baseline.toFixed(1) + " Z";
          marks.push({ kind: "p", d: ad, fill: tone, fillOpacity: 0.25, stroke: "none" });
        }
        marks.push({ kind: "p", d, stroke: tone, fill: "none" });
        pts.forEach(([x, y, r]) => marks.push({ kind: "c", x, y, r: mini ? 1.8 : 3.2, fill: colorOf(r), row: r }));
      });
    } else if (geom === "bar") {
      const byX = /* @__PURE__ */ new Map();
      prows.forEach((r) => {
        const k = String(r[m.x]);
        if (!byX.has(k)) byX.set(k, []);
        byX.get(k).push(r);
      });
      const band = pw / xCats.length;
      byX.forEach((grp, k) => {
        const cx = sx(k);
        const n = grp.length;
        const bw = band * 0.72 / n;
        grp.forEach((r, i) => {
          if (!Number.isFinite(+r[m.y])) return;
          const yv = syRaw(r[m.y]);
          const top = Math.min(yv, baseline), h = Math.abs(baseline - yv);
          marks.push({ kind: "r", x: cx - band * 0.72 / 2 + i * bw, y: top, w: Math.max(1, bw - 1), h: Math.max(0.5, h), fill: colorOf(r), row: r });
        });
      });
    }
    return { x0, y0: py0, w: pw, h: ph, title: fv, marks };
  });
  const legend = colorMode === "n" ? cats.map((c, i) => ({ label: c, value: c, color: CAT_TONES[i % CAT_TONES.length] })) : colorMode === "q" ? [{ label: fmt(cramp.lo), color: C.blue }, { label: fmt(cramp.hi), color: C.red }] : [];
  return {
    panels,
    legend,
    colorMode,
    colorField: m.color,
    W,
    H,
    padL,
    padB,
    legendW,
    yTicks: yTicks.map((t) => ({ pos: syRaw(t.v), label: t.label })),
    xTicks,
    rowsOut: rows.length,
    problems: []
  };
}
let idc = 1;
const nid = () => "n" + idc++;
const DOC_APPS = ["chart", "table", "pipeline", "encode"];
const leaf = (app, doc) => ({ id: nid(), type: "leaf", app, doc: doc || null });
const split = (dir, a, b, ratio = 0.5) => ({ id: nid(), type: "split", dir, a, b, ratio });
function updateNode(node, id, fn) {
  if (node.id === id) return fn(node);
  if (node.type === "split") {
    const a = updateNode(node.a, id, fn), b = updateNode(node.b, id, fn);
    if (a !== node.a || b !== node.b) return { ...node, a, b };
  }
  return node;
}
function removeLeaf(node, id) {
  if (node.type === "split") {
    if (node.a.id === id) return node.b;
    if (node.b.id === id) return node.a;
    const a = removeLeaf(node.a, id), b = removeLeaf(node.b, id);
    if (a !== node.a || b !== node.b) return { ...node, a, b };
  }
  return node;
}
function findLeaf(node, id) {
  if (node.type === "leaf") return node.id === id ? node : null;
  return findLeaf(node.a, id) || findLeaf(node.b, id);
}
function countLeaves(node) {
  return node.type === "leaf" ? 1 : countLeaves(node.a) + countLeaves(node.b);
}
function cloneTree(node) {
  return node.type === "leaf" ? { ...node, id: nid() } : { ...node, id: nid(), a: cloneTree(node.a), b: cloneTree(node.b) };
}
const SNAPS_R = [0.25, 1 / 3, 0.5, 2 / 3, 0.75];
const STICK = 0.022;
function snapFrac(f) {
  for (const s of SNAPS_R) if (Math.abs(f - s) < STICK) return { f: s, snapped: true };
  return { f, snapped: false };
}
function WMDivider({ dir, containerRef, onRatio }) {
  const [mode, setMode] = useState(0);
  const row = dir === "row";
  const down = (e) => {
    e.preventDefault();
    const prev = document.body.style.userSelect;
    document.body.style.userSelect = "none";
    const move = (ev) => {
      const el = containerRef.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      let f = row ? (ev.clientX - r.left) / r.width : (ev.clientY - r.top) / r.height;
      f = clamp(f, 0.1, 0.9);
      const s = snapFrac(f);
      setMode(s.snapped ? 3 : 2);
      onRatio(s.f);
    };
    const up = () => {
      document.body.style.userSelect = prev;
      setMode(0);
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
    };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
  };
  const size = row ? { width: 8, cursor: "col-resize", alignSelf: "stretch" } : { height: 8, cursor: "row-resize" };
  return /* @__PURE__ */ React.createElement(
    "div",
    {
      onMouseDown: down,
      onMouseEnter: () => mode === 0 && setMode(1),
      onMouseLeave: () => mode === 1 && setMode(0),
      style: { ...size, flexShrink: 0, background: mode === 3 ? C.mustard : mode === 2 ? C.sage : mode === 1 ? C.paneAlt : "transparent", display: "flex", alignItems: "center", justifyContent: "center" }
    },
    /* @__PURE__ */ React.createElement("div", { style: row ? { width: 2, height: 26, borderLeft: "2px dotted " + C.line } : { height: 2, width: 26, borderTop: "2px dotted " + C.line } })
  );
}
function NodeView({ node }) {
  return node.type === "leaf" ? /* @__PURE__ */ React.createElement(TileView, { leafNode: node }) : /* @__PURE__ */ React.createElement(SplitView, { node });
}
function SplitView({ node }) {
  const ui = useUI();
  const ref = useRef(null);
  const row = node.dir === "row";
  return /* @__PURE__ */ React.createElement("div", { ref, style: { flex: 1, display: "flex", flexDirection: row ? "row" : "column", minWidth: 0, minHeight: 0, alignItems: "stretch" } }, /* @__PURE__ */ React.createElement("div", { style: { flex: node.ratio + " 1 0px", display: "flex", minWidth: 0, minHeight: 0 } }, /* @__PURE__ */ React.createElement(NodeView, { node: node.a })), /* @__PURE__ */ React.createElement(WMDivider, { dir: node.dir, containerRef: ref, onRatio: (r) => ui.wm.setRatio(node.id, r) }), /* @__PURE__ */ React.createElement("div", { style: { flex: 1 - node.ratio + " 1 0px", display: "flex", minWidth: 0, minHeight: 0 } }, /* @__PURE__ */ React.createElement(NodeView, { node: node.b })));
}
function TBtn({ onClick, children, doc, disabled }) {
  const ui = useUI();
  return /* @__PURE__ */ React.createElement(
    "span",
    {
      onMouseEnter: () => ui.setMouseDoc(doc),
      onMouseLeave: () => ui.setMouseDoc(null),
      onClick: disabled ? void 0 : (e) => {
        e.stopPropagation();
        onClick();
      },
      style: { cursor: disabled ? "default" : "pointer", opacity: disabled ? 0.35 : 1, border: "1px solid " + C.ink, background: C.paneAlt, padding: "0 5px", fontSize: 10, fontWeight: 700, userSelect: "none", lineHeight: "15px" }
    },
    children
  );
}
function TileView({ leafNode }) {
  const ui = useUI();
  const app = APPS[leafNode.app];
  const Comp = app.comp;
  const drag = ui.drag;
  const docBound = DOC_APPS.includes(leafNode.app);
  const boundDoc = docBound ? ui.world.doc(leafNode.doc) : null;
  const isTarget = drag && drag.over === leafNode.id && drag.from !== leafNode.id;
  const isSource = drag && drag.from === leafNode.id;
  const zone = isTarget ? drag.zone : null;
  const zoneRect = zone === "left" ? { left: 0, top: 0, bottom: 0, width: "50%" } : zone === "right" ? { right: 0, top: 0, bottom: 0, width: "50%" } : zone === "top" ? { top: 0, left: 0, right: 0, height: "50%" } : zone === "bottom" ? { bottom: 0, left: 0, right: 0, height: "50%" } : zone === "center" ? { inset: 0 } : null;
  return /* @__PURE__ */ React.createElement("div", { ref: (el) => ui.wm.registerRef(leafNode.id, el), style: {
    flex: 1,
    display: "flex",
    flexDirection: "column",
    border: "2px solid " + C.ink,
    background: C.pane,
    minWidth: 0,
    minHeight: 0,
    position: "relative",
    opacity: isSource ? 0.75 : 1
  } }, zoneRect && /* @__PURE__ */ React.createElement("div", { style: { position: "absolute", ...zoneRect, zIndex: 5, pointerEvents: "none", background: "rgba(194,80,58,0.16)", border: "3px dashed " + C.red, display: "flex", alignItems: "center", justifyContent: "center" } }, /* @__PURE__ */ React.createElement("span", { style: { background: C.pane, border: "2px solid " + C.ink, boxShadow: "2px 2px 0 " + C.ink, padding: "1px 8px", fontSize: 10.5, fontWeight: 700 } }, zone === "center" ? "\u21C4 swap apps" : "split-dock here \xB7 old tile closes")), /* @__PURE__ */ React.createElement("div", { style: { display: "flex", alignItems: "center", gap: 6, background: app.color, borderBottom: "2px solid " + C.ink, padding: "2px 6px", flexShrink: 0 } }, /* @__PURE__ */ React.createElement(
    "span",
    {
      onMouseDown: (e) => ui.wm.startDrag(leafNode.id, e),
      onMouseEnter: () => ui.setMouseDoc("drag \u283F \u2014 drop on a tile's CENTER to swap apps, or near an EDGE to split-dock there"),
      onMouseLeave: () => ui.setMouseDoc(null),
      style: { cursor: "grab", fontWeight: 700, userSelect: "none" }
    },
    "\u283F"
  ), /* @__PURE__ */ React.createElement(P, { ptype: "tile", value: leafNode.id, doc: "tile [" + app.title + (boundDoc ? " \xB7 " + boundDoc.name : "") + "] \u2014 split / close / swap" }, /* @__PURE__ */ React.createElement("b", { style: { fontSize: 11, letterSpacing: "0.05em", textTransform: "uppercase" } }, app.title, boundDoc ? " \xB7 " + boundDoc.name : "")), /* @__PURE__ */ React.createElement("span", { style: { flex: 1 } }), /* @__PURE__ */ React.createElement(
    "select",
    {
      value: leafNode.app,
      onChange: (e) => ui.wm.setLeafApp(leafNode.id, e.target.value),
      onMouseDown: (e) => e.stopPropagation(),
      style: { border: "1px solid " + C.ink, background: C.pane, fontSize: 10, padding: "0 2px", fontFamily: "inherit" }
    },
    Object.entries(APPS).map(([id, a]) => /* @__PURE__ */ React.createElement("option", { key: id, value: id }, a.title))
  ), /* @__PURE__ */ React.createElement(TBtn, { doc: "split this tile: new tile to the RIGHT", onClick: () => ui.wm.splitLeaf(leafNode.id, "row") }, "\u2B0C"), /* @__PURE__ */ React.createElement(TBtn, { doc: "split this tile: new tile BELOW", onClick: () => ui.wm.splitLeaf(leafNode.id, "col") }, "\u2B0D"), /* @__PURE__ */ React.createElement(TBtn, { doc: "close this tile (its sibling absorbs the space)", disabled: !ui.wm.canClose, onClick: () => ui.wm.closeLeaf(leafNode.id) }, "\u2715")), /* @__PURE__ */ React.createElement("div", { style: { flex: 1, minHeight: 0, display: "flex", flexDirection: "column" } }, /* @__PURE__ */ React.createElement(Comp, { leafId: leafNode.id, docId: boundDoc ? boundDoc.id : null })));
}
const AppBody = ({ children, style }) => /* @__PURE__ */ React.createElement("div", { style: { flex: 1, minHeight: 0, overflow: "auto", padding: "6px 8px", ...style } }, children);
const Hint = ({ children }) => /* @__PURE__ */ React.createElement("div", { style: { color: C.faint, fontSize: 10.5, marginBottom: 6, lineHeight: 1.35 } }, children);
function Btn({ onClick, children, tone, disabled, title }) {
  return /* @__PURE__ */ React.createElement("button", { title, disabled, onClick, style: {
    fontFamily: "inherit",
    fontSize: 11,
    fontWeight: 700,
    letterSpacing: "0.03em",
    background: disabled ? C.paneAlt : tone || C.blue,
    color: C.ink,
    border: "2px solid " + C.ink,
    boxShadow: "2px 2px 0 " + C.ink,
    padding: "3px 10px",
    cursor: disabled ? "default" : "pointer",
    opacity: disabled ? 0.5 : 1
  } }, children);
}
function Sel({ value, onChange, options, width }) {
  return /* @__PURE__ */ React.createElement(
    "select",
    {
      value: value == null ? "" : value,
      onChange: (e) => onChange(e.target.value),
      style: { border: "1px solid " + C.ink, background: C.pane, fontSize: 10.5, padding: "1px 2px", fontFamily: "inherit", maxWidth: width || 110 }
    },
    options.map((o) => /* @__PURE__ */ React.createElement("option", { key: o.v, value: o.v }, o.l))
  );
}
function Num({ value, onChange, width }) {
  return /* @__PURE__ */ React.createElement(
    "input",
    {
      type: "number",
      value,
      onChange: (e) => onChange(e.target.value),
      style: { border: "1px solid " + C.ink, background: C.pane, fontSize: 10.5, padding: "1px 3px", fontFamily: "inherit", width: width || 58 }
    }
  );
}
function FieldChip({ name, type, doc }) {
  return /* @__PURE__ */ React.createElement(P, { ptype: "field", value: name, doc: doc || "field " + name + " (" + (TYPE_LABEL[type] || "?") + ")" }, /* @__PURE__ */ React.createElement("span", { style: { border: "1px solid " + C.ink, background: C.pane, borderLeft: "4px solid " + (TYPE_TONE[type] || C.paneAlt), padding: "0 5px", fontSize: 10.5, whiteSpace: "nowrap" } }, name, /* @__PURE__ */ React.createElement("span", { style: { color: C.faint, fontSize: 8.5 } }, " ", type || "?")));
}
function DatasetChip({ id, big, docId }) {
  const ui = useUI();
  const d = ui.world.doc(docId);
  return /* @__PURE__ */ React.createElement(
    P,
    {
      ptype: "dataset",
      value: id,
      onActivate: () => ui.world.setDataset(docId, id),
      activateDoc: "use as source of chart " + (d ? d.name : ""),
      doc: "dataset " + id + " \xB7 " + DATASETS[id].rows.length + " rows"
    },
    /* @__PURE__ */ React.createElement("span", { style: { border: "1px solid " + C.ink, background: d && d.chart.datasetId === id ? C.sel : C.paneAlt, fontWeight: 700, padding: big ? "1px 8px" : "0 6px", fontSize: big ? 12 : 10.5 } }, id)
  );
}
function DocChip({ id, big }) {
  const ui = useUI();
  const w = ui.world;
  const d = w.doc(id);
  if (!d) return null;
  const isActive = w.activeId === d.id;
  return /* @__PURE__ */ React.createElement(
    P,
    {
      ptype: "doc",
      value: d.id,
      onActivate: () => w.setActive(d.id),
      activateDoc: "make it the ACTIVE chart (object-menu verbs act on it)",
      doc: "chart document " + d.name + " \xB7 " + d.chart.datasetId + " \u22B3 " + d.chart.steps.filter((s) => s.on).length + " steps \u22B3 geom_" + d.chart.geom + (isActive ? " \xB7 ACTIVE" : "")
    },
    /* @__PURE__ */ React.createElement("span", { style: { border: "1px solid " + C.ink, borderLeft: "4px solid " + (isActive ? C.red : C.line), background: isActive ? C.sel : C.pane, fontWeight: 700, padding: big ? "1px 9px" : "0 6px", fontSize: big ? 12 : 10.5 } }, d.name)
  );
}
function DocBar({ docId, leafId }) {
  const ui = useUI();
  const w = ui.world;
  return /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 5, alignItems: "center", padding: "4px 8px 0", flexShrink: 0, flexWrap: "wrap" } }, /* @__PURE__ */ React.createElement("span", { style: { fontSize: 9, fontWeight: 700, color: C.faint, letterSpacing: "0.08em" } }, "DOC"), /* @__PURE__ */ React.createElement(DocChip, { id: docId }), /* @__PURE__ */ React.createElement(
    "select",
    {
      value: docId || "",
      onChange: (e) => ui.wm.setLeafDoc(leafId, e.target.value),
      onMouseDown: (e) => e.stopPropagation(),
      style: { border: "1px solid " + C.ink, background: C.pane, fontSize: 10, padding: "0 2px", fontFamily: "inherit" },
      title: "re-point this tile at another chart document"
    },
    w.docs.map((d) => /* @__PURE__ */ React.createElement("option", { key: d.id, value: d.id }, d.name, " \xB7 ", d.chart.datasetId))
  ), /* @__PURE__ */ React.createElement(TBtn, { doc: "new chart document \u2014 this tile re-points to it", onClick: () => {
    const d = w.newDoc();
    ui.wm.setLeafDoc(leafId, d.id);
  } }, "\uFF0B"), w.activeId !== docId && /* @__PURE__ */ React.createElement(TBtn, { doc: "make " + (w.doc(docId) || {}).name + " the ACTIVE chart", onClick: () => w.setActive(docId) }, "set active"));
}
function PanelFrame({ p, plot }) {
  return /* @__PURE__ */ React.createElement("g", null, /* @__PURE__ */ React.createElement("rect", { x: p.x0, y: p.y0, width: p.w, height: p.h, fill: C.pane, stroke: C.ink, strokeWidth: "1.4" }), plot.yTicks.map((t, i) => t.pos >= -1 && t.pos <= p.h + 1 && /* @__PURE__ */ React.createElement("line", { key: i, x1: p.x0, y1: p.y0 + t.pos, x2: p.x0 + p.w, y2: p.y0 + t.pos, stroke: C.line, strokeWidth: "0.7" })), p.title != null && /* @__PURE__ */ React.createElement("text", { x: p.x0 + 3, y: p.y0 - 3, fontSize: "9", fontWeight: "700", fill: C.ink }, p.title));
}
function AxisLabels({ plot, first, last }) {
  return /* @__PURE__ */ React.createElement("g", null, plot.yTicks.map((t, i) => t.pos >= -1 && t.pos <= first.h + 1 && /* @__PURE__ */ React.createElement("text", { key: "y" + i, x: first.x0 - 4, y: first.y0 + t.pos + 3, fontSize: "8.5", fill: C.faint, textAnchor: "end" }, t.label)), plot.panels.map((p, pi) => plot.xTicks.map((t, i) => /* @__PURE__ */ React.createElement("text", { key: pi + "x" + i, x: p.x0 + t.pos, y: p.y0 + p.h + 10, fontSize: "8.5", fill: C.faint, textAnchor: "middle" }, String(t.label).slice(0, 7)))));
}
function markKey(mk, i) {
  return mk.kind + i;
}
function PlotSVG({ chart, W, H, docId }) {
  const plot = buildPlot(chart, W, H, false);
  if (plot.problems && plot.problems.length) {
    return /* @__PURE__ */ React.createElement("div", { style: { border: "2px dashed " + C.line, padding: 14, fontSize: 11.5, color: C.faint, lineHeight: 1.5 } }, /* @__PURE__ */ React.createElement("b", { style: { color: C.ink } }, "chart not drawable yet:"), plot.problems.map((p, i) => /* @__PURE__ */ React.createElement("div", { key: i }, "\xB7 ", p)));
  }
  const first = plot.panels[0];
  const mkDatum = (r) => ({ row: r, docId });
  const datumDoc = (r) => {
    const keys = Object.keys(r).slice(0, 3);
    return "datum " + keys.map((k) => k + "=" + fmt(r[k])).join(" \xB7 ") + "  \u2014 R: filter this chart's pipeline to it";
  };
  return /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 8, alignItems: "flex-start", flexWrap: "wrap" } }, /* @__PURE__ */ React.createElement("svg", { viewBox: "0 0 " + (W - plot.legendW) + " " + H, "data-chart-doc": docId, style: { width: "100%", maxWidth: W - plot.legendW, display: "block" } }, plot.panels.map((p, pi) => /* @__PURE__ */ React.createElement(PanelFrame, { key: pi, p, plot })), /* @__PURE__ */ React.createElement(AxisLabels, { plot, first, last: plot.panels[plot.panels.length - 1] }), plot.panels.map((p, pi) => /* @__PURE__ */ React.createElement("g", { key: "m" + pi }, p.marks.map((mk, i) => {
    if (mk.kind === "p") return /* @__PURE__ */ React.createElement("path", { key: markKey(mk, i), d: mk.d, transform: "translate(" + p.x0 + " " + p.y0 + ")", fill: mk.fill || "none", fillOpacity: mk.fillOpacity, stroke: mk.stroke, strokeWidth: "2" });
    if (mk.kind === "r") return /* @__PURE__ */ React.createElement(P, { key: markKey(mk, i), svg: true, ptype: "datum", value: mkDatum(mk.row), doc: datumDoc(mk.row) }, /* @__PURE__ */ React.createElement("rect", { x: p.x0 + mk.x, y: p.y0 + mk.y, width: mk.w, height: mk.h, fill: mk.fill, fillOpacity: "0.75", stroke: C.ink, strokeWidth: "0.8", style: { cursor: "pointer" } }));
    return /* @__PURE__ */ React.createElement(P, { key: markKey(mk, i), svg: true, ptype: "datum", value: mkDatum(mk.row), doc: datumDoc(mk.row) }, /* @__PURE__ */ React.createElement("circle", { cx: p.x0 + mk.x, cy: p.y0 + mk.y, r: mk.r, fill: mk.fill, fillOpacity: "0.72", stroke: C.ink, strokeWidth: "0.8", style: { cursor: "pointer" } }));
  })))), plot.legend.length > 0 && /* @__PURE__ */ React.createElement("div", { style: { minWidth: 86, display: "flex", flexDirection: "column", gap: 3 } }, /* @__PURE__ */ React.createElement("div", { style: { fontSize: 9, fontWeight: 700, color: C.faint, letterSpacing: "0.06em" } }, plot.colorField), plot.colorMode === "n" ? plot.legend.map((l) => /* @__PURE__ */ React.createElement(
    P,
    {
      key: l.value,
      ptype: "cat",
      value: { field: plot.colorField, value: l.value, docId },
      doc: "category " + plot.colorField + "=" + l.value + "  \u2014 R: keep / exclude via a filter step"
    },
    /* @__PURE__ */ React.createElement("span", { style: { display: "inline-flex", alignItems: "center", gap: 5, fontSize: 10.5, cursor: "pointer" } }, /* @__PURE__ */ React.createElement("span", { style: { width: 11, height: 11, background: l.color, border: "1px solid " + C.ink, flexShrink: 0 } }), l.label)
  )) : /* @__PURE__ */ React.createElement("div", { style: { fontSize: 10 } }, /* @__PURE__ */ React.createElement("div", { style: { height: 10, width: 70, border: "1px solid " + C.ink, background: "linear-gradient(90deg," + C.blue + "," + C.red + ")" } }), /* @__PURE__ */ React.createElement("span", null, plot.legend[0].label, " \u2026 ", plot.legend[1].label))));
}
function MiniPlot({ chart, W, H }) {
  const plot = buildPlot(chart, W, H, true);
  if (plot.problems && plot.problems.length) return /* @__PURE__ */ React.createElement("div", { style: { width: W, height: H, border: "1px dashed " + C.line, fontSize: 9, color: C.faint, padding: 4 } }, "not drawable");
  return /* @__PURE__ */ React.createElement("svg", { viewBox: "0 0 " + W + " " + H, style: { width: W, height: H, display: "block" } }, plot.panels.map((p, pi) => /* @__PURE__ */ React.createElement("g", { key: pi }, /* @__PURE__ */ React.createElement("rect", { x: p.x0, y: p.y0, width: p.w, height: p.h, fill: C.pane, stroke: C.ink, strokeWidth: "1" }), p.title != null && /* @__PURE__ */ React.createElement("text", { x: p.x0 + 2, y: p.y0 - 2, fontSize: "7", fontWeight: "700", fill: C.ink }, p.title), p.marks.map((mk, i) => {
    if (mk.kind === "p") return /* @__PURE__ */ React.createElement("path", { key: i, d: mk.d, transform: "translate(" + p.x0 + " " + p.y0 + ")", fill: mk.fill || "none", fillOpacity: mk.fillOpacity, stroke: mk.stroke, strokeWidth: "1.3" });
    if (mk.kind === "r") return /* @__PURE__ */ React.createElement("rect", { key: i, x: p.x0 + mk.x, y: p.y0 + mk.y, width: mk.w, height: mk.h, fill: mk.fill, fillOpacity: "0.8", stroke: C.ink, strokeWidth: "0.5" });
    return /* @__PURE__ */ React.createElement("circle", { key: i, cx: p.x0 + mk.x, cy: p.y0 + mk.y, r: mk.r, fill: mk.fill, fillOpacity: "0.8", stroke: C.ink, strokeWidth: "0.4" });
  }))));
}
function renderInline(text, key) {
  const parts = [];
  let rest = text;
  let i = 0;
  const push = (node) => {
    parts.push(/* @__PURE__ */ React.createElement("span", { key: key + "-" + i++ }, node));
  };
  while (rest.length) {
    const m = rest.match(/^(.*?)(\*\*(.+?)\*\*|\*(.+?)\*|`(.+?)`)(.*)$/s);
    if (!m) {
      push(rest);
      break;
    }
    if (m[1]) push(m[1]);
    if (m[3] != null) push(/* @__PURE__ */ React.createElement("b", null, m[3]));
    else if (m[4] != null) push(/* @__PURE__ */ React.createElement("i", null, m[4]));
    else if (m[5] != null) push(/* @__PURE__ */ React.createElement("code", { style: { background: C.paneAlt, padding: "0 3px", border: "1px solid " + C.line, fontSize: "0.95em" } }, m[5]));
    rest = m[6] || "";
  }
  return parts;
}
function renderMarkdown(md, baseKey = "md") {
  if (!md || !md.trim()) return /* @__PURE__ */ React.createElement("div", { style: { color: C.faint, fontStyle: "italic" } }, "(no text)");
  const blocks = md.split(/\n\n+/);
  const out = [];
  blocks.forEach((blk, bi) => {
    const lines = blk.split(/\n/);
    const k = baseKey + "-" + bi;
    if (/^### /.test(blk)) out.push(/* @__PURE__ */ React.createElement("h4", { key: k, style: { margin: "4px 0 2px", fontSize: 13 } }, renderInline(blk.replace(/^### /m, ""), k)));
    else if (/^## /.test(blk)) out.push(/* @__PURE__ */ React.createElement("h3", { key: k, style: { margin: "5px 0 3px", fontSize: 14 } }, renderInline(blk.replace(/^## /m, ""), k)));
    else if (/^# /.test(blk)) out.push(/* @__PURE__ */ React.createElement("h2", { key: k, style: { margin: "6px 0 4px", fontSize: 16 } }, renderInline(blk.replace(/^# /m, ""), k)));
    else if (lines.every((l) => /^[-*] /.test(l)))
      out.push(/* @__PURE__ */ React.createElement("ul", { key: k, style: { margin: "3px 0 3px 18px", padding: 0, listStyle: "disc" } }, lines.map((l, li) => /* @__PURE__ */ React.createElement("li", { key: li, style: { margin: "1px 0" } }, renderInline(l.replace(/^[-*] /, ""), k + "-" + li)))));
    else if (lines.every((l) => /^\d+\. /.test(l)))
      out.push(/* @__PURE__ */ React.createElement("ol", { key: k, style: { margin: "3px 0 3px 18px", padding: 0, listStyle: "decimal" } }, lines.map((l, li) => /* @__PURE__ */ React.createElement("li", { key: li, style: { margin: "1px 0" } }, renderInline(l.replace(/^\d+\. /, ""), k + "-" + li)))));
    else out.push(/* @__PURE__ */ React.createElement("p", { key: k, style: { margin: "3px 0", lineHeight: 1.5 } }, renderInline(blk, k)));
  });
  return out;
}
async function exportDeck(world, deckId) {
  const deck = world.deck(deckId);
  if (!deck) return;
  const zip = new ZipWriter();
  const mdParts = [];
  for (let i = 0; i < deck.slides.length; i++) {
    const s = deck.slides[i];
    const snap = s.snapId ? world.snaps.find((x) => x.id === s.snapId) : null;
    let part = "## Slide " + (i + 1) + "\n\n";
    if (snap) {
      part += "![" + snap.name + "](slide-" + (i + 1) + ".png)\n\n";
      try {
        const holder = document.createElement("div");
        holder.style.cssText = "position:absolute;left:-99999px;top:0;width:1px;height:1px;overflow:hidden";
        document.body.appendChild(holder);
        const root = createRoot(holder);
        if (root) {
          await new Promise((res) => {
            root.render(React.createElement(MiniPlot, { chart: snap.chart, W: 560, H: 340 }));
            setTimeout(res, 30);
          });
          const svg = holder.querySelector("svg");
          if (svg) {
            const png = await svgToPngBlob(svg, 2);
            const bytes = new Uint8Array(await png.arrayBuffer());
            await zip.add("slide-" + (i + 1) + ".png", bytes, { store: true });
          }
          root.unmount();
        }
        document.body.removeChild(holder);
      } catch (e) {
        console.warn("slide " + (i + 1) + " PNG skipped", e);
      }
    }
    part += s.markdown || "";
    mdParts.push(part);
  }
  const md = "# " + deck.name + "\n\n" + mdParts.join("\n\n---\n\n") + "\n";
  await zip.add("deck.md", md);
  const blob = await zip.blob();
  downloadBlob(blob, deck.name + "-deck.zip");
  world.log("deck_exported", { deck: deck.name, slides: deck.slides.length });
}
async function bundleDataset(world, datasetId) {
  const ds = DATASETS[datasetId];
  if (!ds) return;
  const zip = new ZipWriter();
  await zip.add(datasetId + ".csv", datasetToCSV(ds));
  const docs = world.docs.filter((d) => d.chart.datasetId === datasetId);
  if (docs.length) {
    const specs = docs.map((d) => ({ name: d.name, datasetId: d.chart.datasetId, steps: d.chart.steps, mapping: d.chart.mapping, geom: d.chart.geom, yScale: d.chart.yScale }));
    await zip.add(datasetId + "-specs.json", JSON.stringify(specs, null, 2));
  }
  const svg = docs.map((d) => document.querySelector('svg[data-chart-doc="' + d.id + '"]')).find(Boolean);
  if (svg) {
    try {
      const png = await svgToPngBlob(svg, 2);
      const bytes = new Uint8Array(await png.arrayBuffer());
      await zip.add(datasetId + "-chart.png", bytes, { store: true });
    } catch (e) {
      console.warn("chart PNG rasterization skipped", e);
    }
  }
  const blob = await zip.blob();
  downloadBlob(blob, datasetId + "-bundle.zip");
}
function DataApp() {
  const ui = useUI();
  const w = ui.world;
  const act = w.active();
  const [uploadName, setUploadName] = useState("");
  const [uploadErr, setUploadErr] = useState("");
  const fileRef = useRef(null);
  const ingestText = async (text, suggestedName) => {
    setUploadErr("");
    if (!text || !text.trim()) {
      setUploadErr("empty CSV");
      return;
    }
    const name = uniqueDatasetName(suggestedName || uploadName || "dataset");
    try {
      const ds = parseCSV(text, name);
      w.importDataset(ds, text);
      await persistDataset(ds, text);
      setUploadName("");
      if (fileRef.current) fileRef.current.value = "";
    } catch (e) {
      setUploadErr(String(e.message || e));
    }
  };
  const onFile = async (e) => {
    const f = e.target.files && e.target.files[0];
    if (!f) return;
    const text = await f.text();
    const base = f.name.replace(/\.csv$/i, "");
    await ingestText(text, base);
  };
  const onPaste = async () => {
    const text = document.getElementById("pbui-csv-paste") && document.getElementById("pbui-csv-paste").value;
    await ingestText(text, uploadName);
  };
  const onDrop = async (e) => {
    e.preventDefault();
    const f = e.dataTransfer.files && e.dataTransfer.files[0];
    if (f) {
      const text = await f.text();
      await ingestText(text, f.name.replace(/\.csv$/i, ""));
    }
  };
  return /* @__PURE__ */ React.createElement(AppBody, null, /* @__PURE__ */ React.createElement(Hint, null, "every dataset and field is a live presentation. L-click a dataset \u2192 source of the ACTIVE chart (", /* @__PURE__ */ React.createElement(DocChip, { id: act.id }), "). R-click a field \u2192 map it, filter on it, or inspect its distribution. Uploaded CSVs are saved in your browser (OPFS) and survive reload."), /* @__PURE__ */ React.createElement(
    "div",
    {
      onDrop,
      onDragOver: (e) => e.preventDefault(),
      style: { border: "2px dashed " + C.line, background: C.paneAlt, padding: "6px 8px", marginBottom: 8 }
    },
    /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", marginBottom: 4 } }, /* @__PURE__ */ React.createElement("b", { style: { fontSize: 10.5, letterSpacing: "0.05em" } }, "UPLOAD CSV"), /* @__PURE__ */ React.createElement(
      "input",
      {
        ref: fileRef,
        type: "file",
        accept: ".csv,text/csv",
        onChange: onFile,
        style: { fontSize: 10, border: "1px solid " + C.ink, background: C.pane, padding: "1px 2px" }
      }
    ), /* @__PURE__ */ React.createElement("span", { style: { color: C.faint, fontSize: 9.5 } }, "or drop a .csv here")),
    /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 4, alignItems: "center", flexWrap: "wrap" } }, /* @__PURE__ */ React.createElement(
      "input",
      {
        value: uploadName,
        placeholder: "dataset name (optional)",
        onChange: (e) => setUploadName(e.target.value.replace(/[^a-zA-Z0-9_]+/g, "_").slice(0, 28)),
        style: { border: "1px solid " + C.ink, background: C.pane, fontFamily: "inherit", fontSize: 10.5, padding: "1px 4px", width: 150 }
      }
    ), /* @__PURE__ */ React.createElement(Btn, { tone: C.mint, onClick: onPaste }, "import pasted")),
    /* @__PURE__ */ React.createElement(
      "textarea",
      {
        id: "pbui-csv-paste",
        placeholder: "\u2026or paste CSV (header row, comma-separated) here, then \u2018import pasted\u2019",
        style: { width: "100%", minHeight: 54, marginTop: 4, border: "1px solid " + C.ink, background: C.pane, fontFamily: "ui-monospace, monospace", fontSize: 10, padding: "3px 4px", resize: "vertical" }
      }
    ),
    uploadErr && /* @__PURE__ */ React.createElement("div", { style: { color: C.red, fontSize: 10.5, marginTop: 3 } }, "\u26A0 ", uploadErr),
    /* @__PURE__ */ React.createElement("div", { style: { color: C.faint, fontSize: 9.5, marginTop: 3 } }, "types are inferred: numbers\u2192quant, ISO dates\u2192temporal, else nominal. quantitative columns are coerced to numbers.")
  ), Object.values(DATASETS).map((d) => {
    const uploaded = d.note && d.note.startsWith("uploaded");
    return /* @__PURE__ */ React.createElement("div", { key: d.id, style: { border: "1px solid " + C.line, borderLeft: "4px solid " + (act.chart.datasetId === d.id ? C.red : C.line), padding: "5px 7px", marginBottom: 7, background: act.chart.datasetId === d.id ? "#fffdf4" : "transparent" } }, /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 8, alignItems: "baseline", marginBottom: 3 } }, /* @__PURE__ */ React.createElement(DatasetChip, { id: d.id, big: true }), /* @__PURE__ */ React.createElement("span", { style: { color: C.faint, fontSize: 10 } }, d.rows.length, " rows"), uploaded && /* @__PURE__ */ React.createElement("span", { style: { color: C.mustard, fontSize: 8.5, fontWeight: 700, border: "1px solid " + C.mustard, padding: "0 4px" } }, "UPLOADED"), act.chart.datasetId === d.id && /* @__PURE__ */ React.createElement("span", { style: { color: C.red, fontSize: 9.5, fontWeight: 700 } }, "\u2190 SOURCE of ", act.name), /* @__PURE__ */ React.createElement("span", { style: { marginLeft: "auto", display: "flex", gap: 4 } }, /* @__PURE__ */ React.createElement("span", { onClick: () => bundleDataset(w, d.id), title: "download .zip bundle (CSV + chart PNG + specs)", style: { cursor: "pointer", color: C.blue, fontWeight: 700, border: "1px solid " + C.ink, background: C.pane, padding: "0 6px", fontSize: 10 } }, "\u2193 bundle"), uploaded && /* @__PURE__ */ React.createElement("span", { onClick: () => {
      w.removeDataset(d.id);
      deletePersistedDataset(d.id);
    }, title: "delete this uploaded dataset", style: { cursor: "pointer", color: C.red, fontWeight: 700 } }, "\xD7"))), /* @__PURE__ */ React.createElement("div", { style: { color: C.faint, fontSize: 10, marginBottom: 4 } }, d.note), /* @__PURE__ */ React.createElement("div", { style: { display: "flex", flexWrap: "wrap", gap: 4 } }, d.fields.map((f) => /* @__PURE__ */ React.createElement(FieldChip, { key: f.name, name: f.name, type: f.type }))));
  }));
}
function TableApp({ leafId, docId }) {
  const w = useUI().world;
  const d = w.doc(docId);
  const c = d.chart;
  const { rows, fields, err } = evaluate(c.datasetId, c.steps);
  const show = rows.slice(0, 80);
  return /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement(DocBar, { docId: d.id, leafId }), /* @__PURE__ */ React.createElement(AppBody, null, /* @__PURE__ */ React.createElement(Hint, null, "output of ", /* @__PURE__ */ React.createElement("b", null, c.datasetId), " \u22B3 ", c.steps.filter((s) => s.on).length, " steps \u2192 ", /* @__PURE__ */ React.createElement("b", null, rows.length), " rows. headers are <field> presentations; row \u2116 cells are <datum> presentations."), err && /* @__PURE__ */ React.createElement("div", { style: { color: C.red, fontSize: 10.5, marginBottom: 4 } }, "\u26A0 ", err), /* @__PURE__ */ React.createElement("table", { style: { borderCollapse: "collapse", fontSize: 10.5, width: "100%" } }, /* @__PURE__ */ React.createElement("thead", null, /* @__PURE__ */ React.createElement("tr", null, /* @__PURE__ */ React.createElement("th", { style: { textAlign: "right", color: C.faint, fontWeight: 400, padding: "1px 4px" } }, "\u2116"), fields.map((f) => /* @__PURE__ */ React.createElement("th", { key: f.name, style: { textAlign: "left", padding: "1px 4px", borderBottom: "2px solid " + C.ink } }, /* @__PURE__ */ React.createElement(FieldChip, { name: f.name, type: f.type }))))), /* @__PURE__ */ React.createElement("tbody", null, show.map((r, i) => /* @__PURE__ */ React.createElement("tr", { key: i, style: { background: i % 2 ? C.paneAlt : "transparent" } }, /* @__PURE__ */ React.createElement("td", { style: { textAlign: "right", padding: "0 4px" } }, /* @__PURE__ */ React.createElement(P, { ptype: "datum", value: { row: r, docId: d.id }, doc: "row " + (i + 1) + " \u2014 R: inspect / filter to its categories" }, /* @__PURE__ */ React.createElement("span", { style: { color: C.faint, borderBottom: "1px dotted " + C.faint, cursor: "pointer" } }, i + 1))), fields.map((f) => /* @__PURE__ */ React.createElement("td", { key: f.name, style: { padding: "0 6px", textAlign: f.type === "q" ? "right" : "left", fontVariantNumeric: "tabular-nums" } }, fmt(r[f.name]))))))), rows.length > show.length && /* @__PURE__ */ React.createElement("div", { style: { color: C.faint, fontSize: 10, marginTop: 4 } }, "\u2026 ", rows.length - show.length, " more rows"), rows.length === 0 && /* @__PURE__ */ React.createElement("div", { style: { color: C.red, fontSize: 11 } }, "pipeline output is empty \u2014 a filter is probably too strict.")));
}
function StepEditor({ s, schema, docId }) {
  const w = useUI().world;
  const c = w.doc(docId).chart;
  const qs = schema.filter((f) => f.type === "q").map((f) => ({ v: f.name, l: f.name }));
  const all = schema.map((f) => ({ v: f.name, l: f.name }));
  const noms = schema.filter((f) => f.type !== "q").map((f) => ({ v: f.name, l: f.name }));
  const u = (patch) => w.updateStep(docId, s.id, patch);
  const catOptions = (fieldName) => {
    const f = schema.find((x) => x.name === fieldName);
    if (!f || f.type === "q") return null;
    const { rows } = evaluate(c.datasetId, c.steps.slice(0, c.steps.findIndex((x) => x.id === s.id)));
    return [...new Set(rows.map((r) => String(r[fieldName])))].sort().map((v) => ({ v, l: v }));
  };
  if (s.kind === "filter") {
    const cats = catOptions(s.field);
    return /* @__PURE__ */ React.createElement("span", { style: { display: "inline-flex", gap: 3, alignItems: "center", flexWrap: "wrap" } }, /* @__PURE__ */ React.createElement(Sel, { value: s.field, onChange: (v) => u({ field: v, value: "" }), options: all }), /* @__PURE__ */ React.createElement(Sel, { value: s.op, onChange: (v) => u({ op: v }), options: FOPS.map((o) => ({ v: o, l: o })), width: 40 }), cats ? /* @__PURE__ */ React.createElement(Sel, { value: s.value, onChange: (v) => u({ value: v }), options: [{ v: "", l: "\u2026" }, ...cats] }) : /* @__PURE__ */ React.createElement(Num, { value: s.value, onChange: (v) => u({ value: v }) }));
  }
  if (s.kind === "derive") {
    return /* @__PURE__ */ React.createElement("span", { style: { display: "inline-flex", gap: 3, alignItems: "center", flexWrap: "wrap" } }, /* @__PURE__ */ React.createElement(
      "input",
      {
        value: s.name,
        onChange: (e) => u({ name: e.target.value.replace(/\W/g, "_") || "f" }),
        style: { border: "1px solid " + C.ink, background: C.pane, fontSize: 10.5, padding: "1px 3px", fontFamily: "inherit", width: 66 }
      }
    ), /* @__PURE__ */ React.createElement("span", null, "="), /* @__PURE__ */ React.createElement(Sel, { value: s.a, onChange: (v) => u({ a: v }), options: qs }), /* @__PURE__ */ React.createElement(Sel, { value: s.op, onChange: (v) => u({ op: v }), options: DOPS.map((o) => ({ v: o, l: o })), width: 54 }), s.op !== "log10" && /* @__PURE__ */ React.createElement(Sel, { value: s.b, onChange: (v) => u({ b: v }), options: qs }));
  }
  if (s.kind === "summarize") {
    return /* @__PURE__ */ React.createElement("span", { style: { display: "inline-flex", gap: 3, alignItems: "center", flexWrap: "wrap" } }, /* @__PURE__ */ React.createElement("span", { style: { color: C.faint } }, "by"), /* @__PURE__ */ React.createElement(Sel, { value: s.by, onChange: (v) => u({ by: v }), options: noms.length ? noms : all }), /* @__PURE__ */ React.createElement(Sel, { value: s.fn, onChange: (v) => u({ fn: v }), options: AGGS.map((a) => ({ v: a, l: a })), width: 58 }), s.fn !== "count" && /* @__PURE__ */ React.createElement(Sel, { value: s.field, onChange: (v) => u({ field: v }), options: qs }));
  }
  if (s.kind === "sort") {
    return /* @__PURE__ */ React.createElement("span", { style: { display: "inline-flex", gap: 3, alignItems: "center" } }, /* @__PURE__ */ React.createElement(Sel, { value: s.field, onChange: (v) => u({ field: v }), options: all }), /* @__PURE__ */ React.createElement(Sel, { value: s.dir, onChange: (v) => u({ dir: v }), options: [{ v: "asc", l: "\u2191 asc" }, { v: "desc", l: "\u2193 desc" }], width: 62 }));
  }
  return /* @__PURE__ */ React.createElement("span", { style: { display: "inline-flex", gap: 3, alignItems: "center" } }, /* @__PURE__ */ React.createElement(Num, { value: s.n, onChange: (v) => u({ n: v }), width: 48 }), " rows");
}
function PipelineApp({ leafId, docId }) {
  const ui = useUI();
  const w = ui.world;
  const d = w.doc(docId);
  const c = d.chart;
  const steps = c.steps;
  const outSchema = schemaAfter(c.datasetId, steps);
  const { rows } = evaluate(c.datasetId, steps);
  const addVia = async (kind) => {
    const schema = schemaAfter(c.datasetId, steps);
    const qs = schema.filter((f) => f.type === "q");
    if (kind === "filter") {
      const r = await ui.accept("field", "FILTER (chart " + d.name + ") \u2014 click the FIELD to filter on (any tile: browser, table header, chart legend\u2026)");
      if (!r) return;
      const f = schema.find((x) => x.name === r.value);
      w.addStep(d.id, mkStep("filter", { field: r.value, op: f && f.type === "q" ? ">" : "=", value: "" }));
    } else if (kind === "derive") {
      w.addStep(d.id, mkStep("derive", { name: "ratio", a: qs[0] ? qs[0].name : "", op: "/", b: qs[1] ? qs[1].name : qs[0] ? qs[0].name : "" }));
    } else if (kind === "summarize") {
      const r = await ui.accept("field", "GROUP BY (chart " + d.name + ") \u2014 click a nominal/temporal FIELD anywhere");
      if (!r) return;
      w.addStep(d.id, mkStep("summarize", { by: r.value, fn: "mean", field: qs[0] ? qs[0].name : "" }));
    } else if (kind === "sort") {
      w.addStep(d.id, mkStep("sort", { field: outSchema[0].name, dir: "desc" }));
    } else w.addStep(d.id, mkStep("limit", { n: 10 }));
  };
  return /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement(DocBar, { docId: d.id, leafId }), /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 4, flexWrap: "wrap", padding: "6px 8px 4px", flexShrink: 0 } }, /* @__PURE__ */ React.createElement(Btn, { tone: C.blue, onClick: () => addVia("filter") }, "+ filter\u2026"), /* @__PURE__ */ React.createElement(Btn, { tone: C.mint, onClick: () => addVia("derive") }, "+ derive"), /* @__PURE__ */ React.createElement(Btn, { tone: C.mustard, onClick: () => addVia("summarize") }, "+ group\u2211\u2026"), /* @__PURE__ */ React.createElement(Btn, { tone: C.lavender, onClick: () => addVia("sort") }, "+ sort"), /* @__PURE__ */ React.createElement(Btn, { tone: C.paneAlt, onClick: () => addVia("limit") }, "+ limit")), /* @__PURE__ */ React.createElement(AppBody, { style: { paddingTop: 2 } }, /* @__PURE__ */ React.createElement(Hint, null, "a tidyverse chain: each step is a <step> presentation \u2014 R-click to toggle / reorder / remove. \u2713 toggles without deleting, so you can A/B a step."), /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 6, alignItems: "baseline", marginBottom: 6 } }, /* @__PURE__ */ React.createElement("span", { style: { fontSize: 10, color: C.faint } }, "SOURCE"), /* @__PURE__ */ React.createElement(DatasetChip, { id: c.datasetId, big: true, docId: d.id }), /* @__PURE__ */ React.createElement("span", { style: { color: C.faint, fontSize: 10 } }, DATASETS[c.datasetId].rows.length, " rows in")), steps.map((s, i) => /* @__PURE__ */ React.createElement("div", { key: s.id, style: { display: "flex", gap: 6, alignItems: "center", marginBottom: 4, opacity: s.on ? 1 : 0.45 } }, /* @__PURE__ */ React.createElement("span", { style: { color: C.faint, fontSize: 12 } }, i === 0 ? "\u22B3" : "\u22B3"), /* @__PURE__ */ React.createElement("span", { onClick: () => w.toggleStep(d.id, s.id), title: "toggle step", style: { cursor: "pointer", border: "1px solid " + C.ink, width: 14, height: 14, display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 10, background: s.on ? C.sel : C.pane, flexShrink: 0 } }, s.on ? "\u2713" : ""), /* @__PURE__ */ React.createElement(P, { ptype: "step", value: s.id, doc: "step " + stepLabel(s) + " (chart " + d.name + ") \u2014 R: move / toggle / remove" }, /* @__PURE__ */ React.createElement("span", { style: { border: "1px solid " + C.ink, borderLeft: "4px solid " + C.lavender, background: C.pane, padding: "0 5px", fontSize: 10, fontWeight: 700, textTransform: "uppercase" } }, s.kind)), /* @__PURE__ */ React.createElement(StepEditor, { s, schema: schemaAfter(c.datasetId, steps, i), docId: d.id }), /* @__PURE__ */ React.createElement("span", { onClick: () => w.removeStep(d.id, s.id), style: { cursor: "pointer", color: C.red, fontWeight: 700, marginLeft: "auto" }, title: "remove step" }, "\xD7"))), steps.length === 0 && /* @__PURE__ */ React.createElement("div", { style: { color: C.faint, fontSize: 11, marginBottom: 4 } }, "no steps \u2014 the chart draws the raw table. add a verb above."), /* @__PURE__ */ React.createElement("div", { style: { borderTop: "1px dashed " + C.line, marginTop: 6, paddingTop: 5 } }, /* @__PURE__ */ React.createElement("span", { style: { fontSize: 10, color: C.faint, marginRight: 6 } }, "OUT \u2192 ", rows.length, " rows"), /* @__PURE__ */ React.createElement("span", { style: { display: "inline-flex", flexWrap: "wrap", gap: 4 } }, outSchema.map((f) => /* @__PURE__ */ React.createElement(FieldChip, { key: f.name, name: f.name, type: f.type }))))));
}
function EncodeApp({ leafId, docId }) {
  const ui = useUI();
  const w = ui.world;
  const d = w.doc(docId);
  const c = d.chart;
  const m = c.mapping;
  const schema = schemaAfter(c.datasetId, c.steps);
  const findT = (n) => {
    const f = schema.find((x) => x.name === n);
    return f ? f.type : null;
  };
  const slotDocs = { x: "position \u2192", y: "position \u2191 (quantitative)", color: "hue (nominal palette / quant ramp)", size: "mark radius (quantitative)", facet: "small multiples (nominal/temporal)" };
  return /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement(DocBar, { docId: d.id, leafId }), /* @__PURE__ */ React.createElement(AppBody, null, /* @__PURE__ */ React.createElement(Hint, null, "the aesthetic mapping of the grammar: ", /* @__PURE__ */ React.createElement("b", null, "slot \u21A6 field"), ". hit ", /* @__PURE__ */ React.createElement("b", null, "\u2316"), " then click any field chip in ANY tile \u2014 data browser, table header, pipeline out-schema."), /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 4, flexWrap: "wrap", marginBottom: 8 } }, /* @__PURE__ */ React.createElement("span", { style: { fontSize: 10, fontWeight: 700, alignSelf: "center" } }, "GEOM"), GEOMS.map((g) => /* @__PURE__ */ React.createElement(P, { key: g, ptype: "geom", value: g, onActivate: () => w.setGeom(d.id, g), activateDoc: "use this geom in chart " + d.name, doc: "geom_" + g }, /* @__PURE__ */ React.createElement("span", { style: { cursor: "pointer", fontSize: 10.5, fontWeight: 700, padding: "1px 8px", border: "1px solid " + C.ink, background: c.geom === g ? C.sel : C.paneAlt } }, g)))), /* @__PURE__ */ React.createElement("table", { style: { borderCollapse: "collapse", fontSize: 11 } }, /* @__PURE__ */ React.createElement("tbody", null, SLOTS.map((slot) => /* @__PURE__ */ React.createElement("tr", { key: slot }, /* @__PURE__ */ React.createElement("td", { style: { padding: "3px 8px 3px 0", fontWeight: 700, verticalAlign: "middle" } }, slot), /* @__PURE__ */ React.createElement("td", { style: { padding: "3px 6px", verticalAlign: "middle" } }, m[slot] ? /* @__PURE__ */ React.createElement(FieldChip, { name: m[slot], type: findT(m[slot]) }) : /* @__PURE__ */ React.createElement("span", { style: { color: C.faint } }, "\u2014 unmapped \u2014"), m[slot] && !findT(m[slot]) && /* @__PURE__ */ React.createElement("span", { style: { color: C.red, fontSize: 9.5 } }, " \u26A0 not in output")), /* @__PURE__ */ React.createElement("td", { style: { padding: "3px 2px" } }, /* @__PURE__ */ React.createElement(TBtn, { doc: "accept a <field> for " + slot + " \u2014 click one anywhere", onClick: async () => {
    const r = await ui.accept("field", "MAP " + slot.toUpperCase() + " of chart " + d.name + " \u21A6 click a FIELD anywhere (Esc cancels)");
    if (r) w.setMapping(d.id, slot, r.value);
  } }, "\u2316")), /* @__PURE__ */ React.createElement("td", { style: { padding: "3px 2px" } }, /* @__PURE__ */ React.createElement(TBtn, { doc: "clear " + slot, disabled: !m[slot], onClick: () => w.setMapping(d.id, slot, null) }, "\xD7")), /* @__PURE__ */ React.createElement("td", { style: { padding: "3px 6px", color: C.faint, fontSize: 9.5 } }, slotDocs[slot]))))), /* @__PURE__ */ React.createElement("div", { style: { marginTop: 8, display: "flex", gap: 6, alignItems: "center" } }, /* @__PURE__ */ React.createElement("span", { style: { fontSize: 10, fontWeight: 700 } }, "Y SCALE"), ["linear", "log"].map((s) => /* @__PURE__ */ React.createElement("span", { key: s, onClick: () => w.setYScale(d.id, s), style: { cursor: "pointer", fontSize: 10.5, fontWeight: 700, padding: "1px 8px", border: "1px solid " + C.ink, background: c.yScale === s ? C.sel : C.paneAlt } }, s)), c.yScale === "log" && /* @__PURE__ */ React.createElement("span", { style: { color: C.faint, fontSize: 9.5 } }, "(falls back to linear if y \u2264 0)"))));
}
function ChartApp({ leafId, docId }) {
  const ui = useUI();
  const w = ui.world;
  const d = w.doc(docId);
  const c = d.chart;
  const nOn = c.steps.filter((s) => s.on).length;
  return /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement(DocBar, { docId: d.id, leafId }), /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 6, alignItems: "center", flexWrap: "wrap", padding: "6px 8px 4px", flexShrink: 0 } }, /* @__PURE__ */ React.createElement(DatasetChip, { id: c.datasetId, docId: d.id }), /* @__PURE__ */ React.createElement("span", { style: { color: C.faint, fontSize: 10 } }, "\u22B3 ", nOn, " step", nOn === 1 ? "" : "s", " \u22B3 geom_", c.geom), /* @__PURE__ */ React.createElement("span", { style: { flex: 1 } }), /* @__PURE__ */ React.createElement(Btn, { tone: C.mustard, onClick: () => w.snapshot(d.id) }, "\u2691 snapshot")), /* @__PURE__ */ React.createElement(AppBody, { style: { paddingTop: 2 } }, /* @__PURE__ */ React.createElement(Hint, null, "marks are <datum> presentations (L: inspect \xB7 R: filter THIS chart's pipeline to that datum's category). legend swatches are <cat> presentations \u2014 R-click to keep / exclude."), /* @__PURE__ */ React.createElement(PlotSVG, { chart: c, W: 560, H: 300, docId: d.id })));
}
function GalleryApp() {
  const ui = useUI();
  const w = ui.world;
  return /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 6, alignItems: "center", padding: "6px 8px 4px", flexShrink: 0 } }, /* @__PURE__ */ React.createElement(Btn, { tone: C.mustard, onClick: () => w.snapshot() }, "\u2691 snapshot active chart"), /* @__PURE__ */ React.createElement(DocChip, { id: w.activeId })), /* @__PURE__ */ React.createElement(AppBody, { style: { paddingTop: 2 } }, /* @__PURE__ */ React.createElement(Hint, null, "a snapshot freezes a whole pipeline + encoding as a frozen <chart> object. L-click a name \u2192 restore into the ACTIVE document. R-click \u2192 restore as a NEW document, pin to compare A/B, inspect its spec, delete."), /* @__PURE__ */ React.createElement("div", { style: { display: "flex", flexWrap: "wrap", gap: 8 } }, w.snaps.map((s) => /* @__PURE__ */ React.createElement("div", { key: s.id, style: { border: "1px solid " + C.ink, padding: 5, background: C.pane } }, /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 5, alignItems: "center", marginBottom: 3 } }, /* @__PURE__ */ React.createElement(
    P,
    {
      ptype: "chart",
      value: s.id,
      onActivate: () => w.restoreSnap(s.id),
      activateDoc: "restore into the ACTIVE document (" + w.active().name + ")",
      doc: "chart snapshot " + s.name + " (" + s.chart.datasetId + " \xB7 geom_" + s.chart.geom + ") \u2014 R: restore as new doc / pin / delete"
    },
    /* @__PURE__ */ React.createElement("b", { style: { fontSize: 11, borderBottom: "1px dotted " + C.faint, cursor: "pointer" } }, s.name)
  ), /* @__PURE__ */ React.createElement("span", { style: { color: C.faint, fontSize: 9 } }, s.at), /* @__PURE__ */ React.createElement("span", { onClick: () => w.deleteSnap(s.id), style: { cursor: "pointer", color: C.red, fontWeight: 700 }, title: "delete" }, "\xD7")), /* @__PURE__ */ React.createElement(MiniPlot, { chart: s.chart, W: 190, H: 112 }), /* @__PURE__ */ React.createElement("div", { style: { fontSize: 9, color: C.faint, marginTop: 2 } }, s.chart.datasetId, " \u22B3 ", s.chart.steps.filter((x) => x.on).length, " steps \xB7 ", s.chart.mapping.x, "\xD7", s.chart.mapping.y, w.pins[0] === s.id && /* @__PURE__ */ React.createElement("b", { style: { color: C.red } }, " \xB7 pinned A"), w.pins[1] === s.id && /* @__PURE__ */ React.createElement("b", { style: { color: C.blue } }, " \xB7 pinned B")))), w.snaps.length === 0 && /* @__PURE__ */ React.createElement("div", { style: { color: C.faint, fontSize: 11 } }, "no snapshots yet."))));
}
function CompareApp() {
  const ui = useUI();
  const w = ui.world;
  const pick = async (slot) => {
    const r = await ui.accept("chart", "COMPARE " + (slot === 0 ? "A" : "B") + " \u2014 click a CHART snapshot name in the gallery (Esc cancels)");
    if (r) w.pinSnap(slot, r.value);
  };
  const cell = (slot) => {
    const id = w.pins[slot];
    const s = w.snaps.find((x) => x.id === id);
    return /* @__PURE__ */ React.createElement("div", { style: { flex: 1, minWidth: 200, border: "1px dashed " + C.line, padding: 6 } }, /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 6, alignItems: "center", marginBottom: 4 } }, /* @__PURE__ */ React.createElement("b", { style: { fontSize: 11, color: slot === 0 ? C.red : C.blue } }, slot === 0 ? "A" : "B"), s ? /* @__PURE__ */ React.createElement(P, { ptype: "chart", value: s.id, onActivate: () => w.restoreSnap(s.id), activateDoc: "restore live" }, /* @__PURE__ */ React.createElement("span", { style: { fontSize: 11, borderBottom: "1px dotted " + C.faint, cursor: "pointer" } }, s.name)) : /* @__PURE__ */ React.createElement("span", { style: { color: C.faint, fontSize: 10.5 } }, "empty"), /* @__PURE__ */ React.createElement("span", { style: { flex: 1 } }), /* @__PURE__ */ React.createElement(Btn, { tone: C.paneAlt, onClick: () => pick(slot) }, "accept\u2026")), s && /* @__PURE__ */ React.createElement(MiniPlot, { chart: s.chart, W: 250, H: 150 }), s && /* @__PURE__ */ React.createElement("div", { style: { fontSize: 9.5, color: C.faint, marginTop: 3 } }, s.chart.datasetId, " \u22B3 ", s.chart.steps.filter((x) => x.on).map(stepLabel).join(" \u22B3 ") || "(no steps)", /* @__PURE__ */ React.createElement("br", null), "geom_", s.chart.geom, " \xB7 x\u21A6", s.chart.mapping.x, " y\u21A6", s.chart.mapping.y, s.chart.mapping.color ? " color\u21A6" + s.chart.mapping.color : "", s.chart.mapping.facet ? " facet\u21A6" + s.chart.mapping.facet : ""));
  };
  return /* @__PURE__ */ React.createElement(AppBody, null, /* @__PURE__ */ React.createElement(Hint, null, 'side-by-side A/B of two snapshots. "accept\u2026" then click any <chart> name \u2014 in the gallery, the watchlist, anywhere.'), /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 8, flexWrap: "wrap" } }, cell(0), cell(1)));
}
function DeckApp() {
  const ui = useUI();
  const w = ui.world;
  const deck = w.activeDeck();
  if (!deck) return /* @__PURE__ */ React.createElement(AppBody, null, /* @__PURE__ */ React.createElement("div", { style: { color: C.faint } }, "No deck."));
  const slide = deck.slides[deck.activeSlideIdx];
  const snap = slide && slide.snapId ? w.snaps.find((x) => x.id === slide.snapId) : null;
  return /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 6, alignItems: "center", padding: "6px 8px 4px", flexShrink: 0, flexWrap: "wrap" } }, w.decks.map((d) => /* @__PURE__ */ React.createElement(P, { key: d.id, ptype: "deck", value: d.id, onActivate: () => {
    w.activeDeckId = d.id;
    w.bump();
  }, activateDoc: "make this the active deck", doc: "deck " + d.name + " (" + d.slides.length + " slides)" }, /* @__PURE__ */ React.createElement("span", { style: { border: "1px solid " + C.ink, background: w.activeDeckId === d.id ? C.sel : C.paneAlt, fontWeight: 700, padding: "1px 8px", fontSize: 10.5, cursor: "pointer" } }, d.name))), /* @__PURE__ */ React.createElement(Btn, { tone: C.mint, onClick: () => w.newDeck() }, "+ deck"), /* @__PURE__ */ React.createElement("span", { style: { flex: 1 } }), /* @__PURE__ */ React.createElement(Btn, { tone: C.mustard, onClick: () => deck.slides.length && w.startPresent(deck.id), disabled: !deck.slides.length }, "\u25B6 present"), /* @__PURE__ */ React.createElement(Btn, { tone: C.paneAlt, onClick: () => exportDeck(w, deck.id), disabled: !deck.slides.length }, "\u2193 export zip")), /* @__PURE__ */ React.createElement("div", { style: { flex: 1, display: "flex", minHeight: 0 } }, /* @__PURE__ */ React.createElement("div", { style: { width: 200, flexShrink: 0, overflow: "auto", borderRight: "2px solid " + C.ink, background: C.paneAlt, padding: "4px 6px" } }, /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 4, marginBottom: 4 } }, /* @__PURE__ */ React.createElement(Btn, { tone: C.blue, onClick: () => w.addSlide(deck.id) }, "+ slide"), /* @__PURE__ */ React.createElement(Btn, { tone: C.blue, onClick: async () => {
    const r = await ui.accept("chart", "DECK \u2014 click a CHART snapshot to add as a new slide (Esc cancels)");
    if (r) w.addSlide(deck.id, r.value);
  } }, "+ chart slide\u2026")), deck.slides.map((s, i) => {
    const sn = s.snapId ? w.snaps.find((x) => x.id === s.snapId) : null;
    return /* @__PURE__ */ React.createElement("div", { key: s.id, onClick: () => w.setActiveSlide(deck.id, i), style: { cursor: "pointer", border: "2px solid " + (deck.activeSlideIdx === i ? C.red : C.line), background: C.pane, padding: 4, marginBottom: 4 } }, /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 4, alignItems: "center", marginBottom: 2 } }, /* @__PURE__ */ React.createElement("span", { style: { color: C.faint, fontSize: 9, width: 14 } }, i + 1), /* @__PURE__ */ React.createElement("span", { style: { fontSize: 10, fontWeight: 700, flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, sn ? sn.name : "text"), /* @__PURE__ */ React.createElement("span", { onClick: (e) => {
      e.stopPropagation();
      w.moveSlide(deck.id, s.id, -1);
    }, style: { cursor: "pointer", color: C.ink, fontSize: 10 }, title: "move up" }, "\u2191"), /* @__PURE__ */ React.createElement("span", { onClick: (e) => {
      e.stopPropagation();
      w.moveSlide(deck.id, s.id, 1);
    }, style: { cursor: "pointer", color: C.ink, fontSize: 10 }, title: "move down" }, "\u2193"), /* @__PURE__ */ React.createElement("span", { onClick: (e) => {
      e.stopPropagation();
      w.removeSlide(deck.id, s.id);
    }, style: { cursor: "pointer", color: C.red, fontWeight: 700 }, title: "remove slide" }, "\xD7")), /* @__PURE__ */ React.createElement("div", { style: { fontSize: 8.5, color: C.faint, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, (s.markdown || "").split("\n")[0] || "(empty)"));
  }), deck.slides.length === 0 && /* @__PURE__ */ React.createElement("div", { style: { color: C.faint, fontSize: 11 } }, "no slides. add one above.")), /* @__PURE__ */ React.createElement("div", { style: { flex: 1, display: "flex", flexDirection: "column", minWidth: 0 } }, slide ? /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 6, alignItems: "center", padding: "6px 8px", borderBottom: "1px solid " + C.line, flexShrink: 0 } }, /* @__PURE__ */ React.createElement("span", { style: { fontSize: 10, fontWeight: 700 } }, "CHART"), snap ? /* @__PURE__ */ React.createElement(P, { ptype: "chart", value: snap.id, onActivate: () => w.restoreSnap(snap.id), activateDoc: "restore into active doc", doc: "snapshot " + snap.name }, /* @__PURE__ */ React.createElement("b", { style: { fontSize: 11, borderBottom: "1px dotted " + C.faint, cursor: "pointer" } }, snap.name)) : /* @__PURE__ */ React.createElement("span", { style: { color: C.faint, fontSize: 10.5 } }, "(text-only slide)"), /* @__PURE__ */ React.createElement(TBtn, { doc: "accept a <chart> snapshot for this slide", onClick: async () => {
    const r = await ui.accept("chart", "MAP slide " + (deck.activeSlideIdx + 1) + " \u21A6 click a CHART snapshot (Esc cancels)");
    if (r) w.setSlideSnap(deck.id, slide.id, r.value);
  } }, "\u2316 set chart\u2026"), /* @__PURE__ */ React.createElement(TBtn, { doc: "clear the chart from this slide", disabled: !slide.snapId, onClick: () => w.setSlideSnap(deck.id, slide.id, null) }, "\xD7 clear")), /* @__PURE__ */ React.createElement("div", { style: { display: "flex", flex: 1, minHeight: 0 } }, /* @__PURE__ */ React.createElement(
    "textarea",
    {
      value: slide.markdown,
      onChange: (e) => w.setSlideMarkdown(deck.id, slide.id, e.target.value),
      placeholder: "markdown\u2026  (supports # heading, **bold**, *italic*, `code`, - lists, 1. ordered)",
      style: { flex: 1, minHeight: 0, border: "none", borderRight: "2px solid " + C.ink, background: C.pane, fontFamily: "ui-monospace, monospace", fontSize: 12, padding: "8px 10px", resize: "none", outline: "none" }
    }
  ), /* @__PURE__ */ React.createElement("div", { style: { flex: 1, minHeight: 0, overflow: "auto", padding: "8px 12px", background: "#fffdf7" } }, snap && /* @__PURE__ */ React.createElement("div", { style: { marginBottom: 8 } }, /* @__PURE__ */ React.createElement(MiniPlot, { chart: snap.chart, W: 300, H: 180 })), /* @__PURE__ */ React.createElement("div", { style: { fontSize: 13 } }, renderMarkdown(slide.markdown, "slide-" + slide.id))))) : /* @__PURE__ */ React.createElement("div", { style: { padding: 16, color: C.faint } }, "no slide selected. add one in the left panel."))));
}
function PresentApp() {
  const ui = useUI();
  const w = ui.world;
  const deck = w.presentingDeck ? w.deck(w.presentingDeck) : null;
  const [editing, setEditing] = useState(false);
  useEffect(() => {
    const onKey = (e) => {
      if (!w.presentingDeck) return;
      e.stopPropagation();
      const d = w.deck(w.presentingDeck);
      if (!d) return;
      if (e.key === "ArrowRight" || e.key === " " || e.key === "PageDown") {
        e.preventDefault();
        w.setActiveSlide(d.id, d.activeSlideIdx + 1);
      } else if (e.key === "ArrowLeft" || e.key === "PageUp") {
        e.preventDefault();
        w.setActiveSlide(d.id, d.activeSlideIdx - 1);
      } else if (e.key === "Home") {
        e.preventDefault();
        w.setActiveSlide(d.id, 0);
      } else if (e.key === "End") {
        e.preventDefault();
        w.setActiveSlide(d.id, d.slides.length - 1);
      } else if (e.key === "Escape") {
        e.preventDefault();
        w.stopPresent();
      } else if (e.key === "e" || e.key === "E") {
        e.preventDefault();
        setEditing((x) => !x);
      }
    };
    window.addEventListener("keydown", onKey, true);
    return () => window.removeEventListener("keydown", onKey, true);
  }, [w]);
  if (!deck || !deck.slides.length) return null;
  const slide = deck.slides[deck.activeSlideIdx];
  const snap = slide && slide.snapId ? w.snaps.find((x) => x.id === slide.snapId) : null;
  return /* @__PURE__ */ React.createElement("div", { style: { position: "fixed", inset: 0, zIndex: 500, background: C.paper, display: "flex", flexDirection: "column" } }, /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 12, alignItems: "center", padding: "8px 16px", background: C.ink, color: C.paper, flexShrink: 0 } }, /* @__PURE__ */ React.createElement("b", { style: { fontSize: 13 } }, deck.name), /* @__PURE__ */ React.createElement("span", { style: { color: C.mustard, fontSize: 11 } }, "slide ", deck.activeSlideIdx + 1, " / ", deck.slides.length), /* @__PURE__ */ React.createElement("span", { style: { flex: 1 } }), /* @__PURE__ */ React.createElement("span", { style: { color: C.faint, fontSize: 10 } }, "\u2192 / Space next \xB7 \u2190 prev \xB7 Home/End \xB7 E edit \xB7 Esc exit"), /* @__PURE__ */ React.createElement("button", { onClick: () => w.stopPresent(), style: { fontFamily: "inherit", fontSize: 11, fontWeight: 700, border: "2px solid " + C.paper, background: "transparent", color: C.paper, padding: "2px 10px", cursor: "pointer" } }, "\u2715 exit (Esc)")), /* @__PURE__ */ React.createElement("div", { style: { flex: 1, display: "flex", minHeight: 0, padding: 24, gap: 24, overflow: "auto" } }, snap && /* @__PURE__ */ React.createElement("div", { style: { flex: "0 1 60%", display: "flex", flexDirection: "column", justifyContent: "center", minWidth: 0 } }, /* @__PURE__ */ React.createElement(PlotSVG, { chart: snap.chart, W: 620, H: 400, docId: null })), /* @__PURE__ */ React.createElement("div", { style: { flex: snap ? "0 1 38%" : "1", display: "flex", flexDirection: "column", justifyContent: "center", maxWidth: 560 } }, editing ? /* @__PURE__ */ React.createElement(
    "textarea",
    {
      value: slide.markdown,
      onChange: (e) => w.setSlideMarkdown(deck.id, slide.id, e.target.value),
      autoFocus: true,
      style: { flex: 1, minHeight: 200, border: "2px solid " + C.ink, background: C.pane, fontFamily: "ui-monospace, monospace", fontSize: 13, padding: 10, resize: "none", outline: "none" }
    }
  ) : /* @__PURE__ */ React.createElement("div", { style: { fontSize: 15, lineHeight: 1.6 } }, renderMarkdown(slide.markdown, "present-" + slide.id)))));
}
function InspectorApp() {
  const w = useUI().world;
  return /* @__PURE__ */ React.createElement(AppBody, null, /* @__PURE__ */ React.createElement("div", { style: { fontWeight: 700, marginBottom: 4, borderBottom: "1px dashed " + C.line } }, w.inspected.title), /* @__PURE__ */ React.createElement("pre", { style: { margin: 0, fontSize: 10.5, whiteSpace: "pre-wrap", wordBreak: "break-word" } }, JSON.stringify(w.inspected.value, null, 2)));
}
function WatchlistApp() {
  const ui = useUI();
  const w = ui.world;
  return /* @__PURE__ */ React.createElement(AppBody, null, /* @__PURE__ */ React.createElement("div", { style: { marginBottom: 6 } }, /* @__PURE__ */ React.createElement(Btn, { tone: C.mustard, onClick: async () => {
    const r = await ui.accept(["field", "dataset", "chart", "doc", "step", "datum", "cat"], "Click any field, dataset, chart doc, snapshot, step, datum or category \u2014 any tile \u2014 to watch it");
    if (r) w.watchAdd(r.ptype, r.value);
  } }, "Watch\u2026 (accept anything)")), /* @__PURE__ */ React.createElement(Hint, null, "watched objects stay LIVE \u2014 a watched field can still be mapped, filtered or inspected from here; a watched chart can be restored."), w.watch.map((n) => /* @__PURE__ */ React.createElement("div", { key: n.id, style: { display: "flex", gap: 6, alignItems: "center", marginBottom: 4 } }, /* @__PURE__ */ React.createElement("span", { style: { color: C.faint, fontSize: 9.5 } }, "<", n.ptype, ">"), /* @__PURE__ */ React.createElement(Pres, { ptype: n.ptype, value: n.value }), /* @__PURE__ */ React.createElement("span", { onClick: () => w.watchRemove(n.id), style: { cursor: "pointer", color: C.red, fontWeight: 700, marginLeft: "auto" }, title: "remove" }, "\xD7"))), w.watch.length === 0 && /* @__PURE__ */ React.createElement("div", { style: { color: C.faint } }, "Nothing watched yet."));
}
const EV_COLOR = {
  source_set: C.sage,
  step_added: C.blue,
  step_removed: C.rose,
  step_toggled: C.blue,
  step_moved: C.blue,
  encoded: C.mustard,
  geom_set: C.mustard,
  scale_set: C.mustard,
  snapshotted: C.mint,
  restored: C.mint,
  snap_deleted: C.rose,
  pinned: C.lavender,
  watched: C.sage,
  watch_removed: C.rose,
  inspected: C.paneAlt,
  accepted: C.mustard,
  dataset_imported: C.mint,
  dataset_removed: C.rose,
  deck_added: C.red,
  deck_removed: C.rose,
  deck_renamed: C.red,
  slide_added: C.mint,
  slide_removed: C.rose,
  slide_moved: C.lavender,
  slide_snap_set: C.blue,
  present_started: C.mustard,
  present_stopped: C.mustard,
  split_tile: C.lavender,
  close_tile: C.lavender,
  swap_tiles: C.lavender,
  move_split: C.lavender,
  app_changed: C.lavender,
  workspace_added: C.mint,
  workspace_removed: C.rose,
  workspace_renamed: C.mint,
  workspace_cloned: C.mint,
  doc_added: C.red,
  doc_removed: C.rose,
  doc_renamed: C.red,
  doc_activated: C.red,
  doc_duplicated: C.red
};
function TraceApp() {
  const w = useUI().world;
  const endRef = useRef(null);
  useEffect(() => {
    endRef.current && endRef.current.scrollIntoView({ block: "nearest" });
  }, [w.trace.length]);
  return /* @__PURE__ */ React.createElement(AppBody, null, w.trace.map((e) => /* @__PURE__ */ React.createElement("div", { key: e.seq, style: { display: "flex", gap: 6, alignItems: "baseline", marginBottom: 1 } }, /* @__PURE__ */ React.createElement("span", { style: { color: C.faint, fontSize: 10, width: 26, textAlign: "right", flexShrink: 0 } }, e.seq), /* @__PURE__ */ React.createElement("span", { style: { background: EV_COLOR[e.type] || C.paneAlt, border: "1px solid " + C.ink, padding: "0 4px", fontSize: 9.5, fontWeight: 700 } }, e.type), /* @__PURE__ */ React.createElement("span", { style: { fontSize: 10.5, wordBreak: "break-word" } }, Object.entries(e.data).filter(([k]) => k !== "note").map(([k, v]) => /* @__PURE__ */ React.createElement("span", { key: k }, k, "=", String(v), " ")), e.data.note && /* @__PURE__ */ React.createElement("span", { style: { color: C.faint } }, "\xB7 ", e.data.note)))), w.trace.length === 0 && /* @__PURE__ */ React.createElement("div", { style: { color: C.faint } }, "Nothing yet \u2014 map a field, add a step."), /* @__PURE__ */ React.createElement("div", { ref: endRef }));
}
function ChartsApp() {
  const ui = useUI();
  const w = ui.world;
  return /* @__PURE__ */ React.createElement(React.Fragment, null, /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 6, alignItems: "center", padding: "6px 8px 4px", flexShrink: 0, flexWrap: "wrap" } }, Object.keys(DATASETS).map((ds) => /* @__PURE__ */ React.createElement(Btn, { key: ds, tone: C.mint, onClick: () => w.newDoc(ds) }, "\uFF0B chart from ", ds))), /* @__PURE__ */ React.createElement(AppBody, { style: { paddingTop: 2 } }, /* @__PURE__ */ React.createElement(Hint, null, "every card is a LIVE chart document with its own pipeline + encoding. the ", /* @__PURE__ */ React.createElement("b", { style: { color: C.red } }, "red-edged"), " one is ACTIVE: object-menu verbs (map to x, keep only\u2026) act on it. any chart / table / pipeline / encoding tile can be re-pointed at any document via its DOC strip."), /* @__PURE__ */ React.createElement("div", { style: { display: "flex", flexWrap: "wrap", gap: 8 } }, w.docs.map((d) => /* @__PURE__ */ React.createElement("div", { key: d.id, style: { border: w.activeId === d.id ? "2px solid " + C.red : "1px solid " + C.ink, padding: 6, background: C.pane } }, /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 5, alignItems: "center", marginBottom: 4 } }, /* @__PURE__ */ React.createElement(DocChip, { id: d.id, big: true }), /* @__PURE__ */ React.createElement(
    "input",
    {
      value: d.name,
      onChange: (e) => w.renameDoc(d.id, e.target.value),
      title: "rename this chart document",
      style: { border: "1px solid " + C.line, background: C.pane, fontFamily: "inherit", fontSize: 10.5, padding: "0 3px", width: 54 }
    }
  )), /* @__PURE__ */ React.createElement(MiniPlot, { chart: d.chart, W: 190, H: 112 }), /* @__PURE__ */ React.createElement("div", { style: { fontSize: 9, color: C.faint, margin: "3px 0" } }, d.chart.datasetId, " \u22B3 ", d.chart.steps.filter((s) => s.on).length, " steps \u22B3 geom_", d.chart.geom, " \xB7 x\u21A6", d.chart.mapping.x, " y\u21A6", d.chart.mapping.y), /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 4, flexWrap: "wrap" } }, w.activeId !== d.id && /* @__PURE__ */ React.createElement(TBtn, { doc: "make it the ACTIVE chart", onClick: () => w.setActive(d.id) }, "set active"), /* @__PURE__ */ React.createElement(TBtn, { doc: "duplicate this document (pipeline + encoding copied)", onClick: () => w.dupDoc(d.id) }, "\u29C9 dup"), /* @__PURE__ */ React.createElement(TBtn, { doc: "freeze its spec as a snapshot in the gallery", onClick: () => w.snapshot(d.id) }, "\u2691 snap"), /* @__PURE__ */ React.createElement(TBtn, { doc: w.docs.length < 2 ? "the last document cannot be deleted" : "delete this document \u2014 tiles showing it fall back to another", disabled: w.docs.length < 2, onClick: () => w.deleteDoc(d.id) }, "\u2715")))))));
}
const Sec = ({ t, children }) => /* @__PURE__ */ React.createElement("div", { style: { marginBottom: 10 } }, /* @__PURE__ */ React.createElement("div", { style: { fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase", fontSize: 10.5, background: C.sel, display: "inline-block", padding: "0 6px", border: "1px solid " + C.ink } }, t), /* @__PURE__ */ React.createElement("div", { style: { marginTop: 4, fontSize: 11.5, lineHeight: 1.5 } }, children));
function GoWs({ name }) {
  const ui = useUI();
  return /* @__PURE__ */ React.createElement(
    "span",
    {
      onClick: () => ui.goSpace(name),
      onMouseEnter: () => ui.setMouseDoc("switch to workspace " + name),
      onMouseLeave: () => ui.setMouseDoc(null),
      style: { cursor: "pointer", border: "1px solid " + C.ink, background: C.paneAlt, fontWeight: 700, padding: "0 7px", fontSize: 10.5, whiteSpace: "nowrap" }
    },
    "\u25B8 ",
    name
  );
}
function TutStep({ n, run, runLabel, children }) {
  const ui = useUI();
  const [done, setDone] = useState(false);
  return /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 7, alignItems: "flex-start", marginBottom: 8 } }, /* @__PURE__ */ React.createElement("span", { style: { flexShrink: 0, width: 18, height: 18, border: "1.5px solid " + C.ink, background: done ? C.green : C.sel, color: done ? C.paper : C.ink, display: "inline-flex", alignItems: "center", justifyContent: "center", fontSize: 10.5, fontWeight: 700 } }, done ? "\u2713" : n), /* @__PURE__ */ React.createElement("div", { style: { flex: 1, fontSize: 11.5, lineHeight: 1.5 } }, children, run && /* @__PURE__ */ React.createElement("div", { style: { marginTop: 3 } }, /* @__PURE__ */ React.createElement(
    "span",
    {
      onClick: async () => {
        await run(ui);
        setDone(true);
      },
      onMouseEnter: () => ui.setMouseDoc("\u25B6 performs this step for real \u2014 watch the other tiles react"),
      onMouseLeave: () => ui.setMouseDoc(null),
      style: { cursor: "pointer", border: "1.5px solid " + C.ink, boxShadow: "2px 2px 0 " + C.ink, background: done ? C.paneAlt : C.mint, fontWeight: 700, padding: "1px 8px", fontSize: 10.5 }
    },
    "\u25B6 ",
    runLabel || "do it for me"
  ), done && /* @__PURE__ */ React.createElement("span", { style: { color: C.green, fontSize: 10, marginLeft: 6 } }, "done \u2014 check the trace"))));
}
const TutHead = ({ t, children }) => /* @__PURE__ */ React.createElement("div", { style: { marginBottom: 10 } }, /* @__PURE__ */ React.createElement("div", { style: { fontWeight: 700, fontSize: 12, letterSpacing: "0.05em", textTransform: "uppercase", borderBottom: "2px solid " + C.ink, paddingBottom: 2, marginBottom: 4 } }, t), /* @__PURE__ */ React.createElement("div", { style: { color: C.faint, fontSize: 11, lineHeight: 1.45 } }, children));
const ensureDs = (w, ds) => {
  const d = w.active();
  if (d.chart.datasetId !== ds) w.setDataset(d.id, ds);
  return w.active();
};
const clearSteps = (w, d) => {
  [...d.chart.steps].forEach((s) => w.removeStep(d.id, s.id));
};
function Tut1App() {
  const ui = useUI();
  const w = ui.world;
  return /* @__PURE__ */ React.createElement(AppBody, null, /* @__PURE__ */ React.createElement(TutHead, { t: "tutorial 1 \xB7 presentations & the accept protocol" }, "The one idea underneath everything: whatever appears on screen is a typed, live object. This tutorial teaches the three moves \u2014 hover, right-click, accept."), /* @__PURE__ */ React.createElement(TutStep, { n: 1 }, /* @__PURE__ */ React.createElement("b", null, "Hover = ask."), " Move the mouse over this chip \u2014 ", /* @__PURE__ */ React.createElement(FieldChip, { name: "mass_g", type: "q" }), " \u2014 and watch the black bar at the very bottom. That is the ", /* @__PURE__ */ React.createElement("i", null, "mouse-doc line"), ", straight out of Genera: it always tells you what L and R will do to the object under the pointer. Nothing here needs to be memorised; the screen explains itself."), /* @__PURE__ */ React.createElement(TutStep, { n: 2, run: (ui2) => ui2.world.inspect("<field> mass_g", { presentationType: "field", name: "mass_g", stats_in_active_chart: fieldStats(w.active().chart.datasetId, w.active().chart.steps, "mass_g") || "(not in the active chart's output \u2014 its dataset may differ)" }), runLabel: "inspect mass_g" }, /* @__PURE__ */ React.createElement("b", null, "Right-click = full menu."), " R-click the same ", /* @__PURE__ */ React.createElement(FieldChip, { name: "mass_g", type: "q" }), " chip. Because it is a ", /* @__PURE__ */ React.createElement("i", null, "field"), ", the menu offers field verbs: map to x/y/color, filter on it, group by it, inspect it. Pick ", /* @__PURE__ */ React.createElement("b", null, "Inspect"), " \u2014 its distribution lands in the inspector tile beside this one. Every object type has its own verbs."), /* @__PURE__ */ React.createElement(TutStep, { n: 3 }, /* @__PURE__ */ React.createElement("b", null, "Left-click = the default verb."), " Chips with an obvious primary action do it on L-click: a dataset chip like ", /* @__PURE__ */ React.createElement(DatasetChip, { id: "climate" }), " becomes the active chart's source, a workspace chip up top switches to it, a snapshot name restores it. The mouse-doc line always announces the default before you commit."), /* @__PURE__ */ React.createElement(TutStep, { n: 4, run: async (ui2) => {
    const r = await ui2.accept("field", "TUTORIAL \u2014 click any FIELD chip in any tile (Esc aborts)");
    if (r) ui2.world.watchAdd("field", r.value);
  }, runLabel: "watch\u2026 (starts accept mode)" }, /* @__PURE__ */ React.createElement("b", null, "Accept = commands that eat objects."), ' A command can pause and ask you to point at its argument. Press \u25B6: a red banner appears saying it is ACCEPTING a <field>, every field chip on screen starts pulsing, and the next one you click \u2014 in this tile, the data browser, a table header, even another workspace \u2014 is consumed (here: added to the watchlist). Esc aborts. This is how "map x to\u2026", "compare A/B" and "swap tiles" all work.'), /* @__PURE__ */ React.createElement(TutStep, { n: 5 }, /* @__PURE__ */ React.createElement("b", null, "Everything is audited."), " Each verb you fire is appended to the ", /* @__PURE__ */ React.createElement("b", null, "trace"), " app (see the ", /* @__PURE__ */ React.createElement(GoWs, { name: "gallery" }), " workspace) \u2014 a running transcript of the session. When you are comfortable, continue with ", /* @__PURE__ */ React.createElement(GoWs, { name: "2\xB7pipeline" }), "."));
}
function Tut2App() {
  const ui = useUI();
  const w = ui.world;
  return /* @__PURE__ */ React.createElement(AppBody, null, /* @__PURE__ */ React.createElement(TutHead, { t: "tutorial 2 \xB7 pipeline verbs (the dplyr layer)" }, "A chart's data is the output of a chain of tidyverse-style verbs: ", /* @__PURE__ */ React.createElement("b", null, "filter \u22B3 derive \u22B3 group\u2211 \u22B3 sort \u22B3 limit"), ". The pipeline tile beside this one edits the chain of the document shown in its DOC strip; the table shows the live output. All \u25B6 buttons act on the ACTIVE chart (", /* @__PURE__ */ React.createElement(DocChip, { id: w.activeId }), ") using ", /* @__PURE__ */ React.createElement("b", null, "seabirds"), "."), /* @__PURE__ */ React.createElement(TutStep, { n: 1, run: (ui2) => {
    const wd = ui2.world;
    const d = ensureDs(wd, "seabirds");
    wd.addStep(d.id, mkStep("filter", { field: "species", op: "\u2260", value: "Tern" }));
  }, runLabel: "filter species \u2260 Tern" }, /* @__PURE__ */ React.createElement("b", null, "filter"), " keeps rows. Add one with ", /* @__PURE__ */ React.createElement("b", null, "+ filter\u2026"), " in the pipeline tile \u2014 it ACCEPTS the field, so you can click ", /* @__PURE__ */ React.createElement(FieldChip, { name: "species", type: "n" }), " anywhere \u2014 then set the operator and value inline. Watch the row count in the table drop."), /* @__PURE__ */ React.createElement(TutStep, { n: 2, run: (ui2) => {
    const wd = ui2.world;
    const d = ensureDs(wd, "seabirds");
    wd.addStep(d.id, mkStep("derive", { name: "load", a: "mass_g", op: "/", b: "wing_mm" }));
  }, runLabel: "derive load = mass_g / wing_mm" }, /* @__PURE__ */ React.createElement("b", null, "derive"), " computes a new column from existing quantitative ones \u2014 here wing loading, mass over wing length. The new field immediately appears in the table header and in the pipeline's OUT schema, where it is a first-class ", /* @__PURE__ */ React.createElement("i", null, "field"), " chip: it can be mapped, filtered, sorted like any other."), /* @__PURE__ */ React.createElement(TutStep, { n: 3, run: (ui2) => {
    const wd = ui2.world;
    const d = ensureDs(wd, "seabirds");
    wd.addStep(d.id, mkStep("summarize", { by: "species", fn: "mean", field: "mass_g" }));
  }, runLabel: "group species \u2192 mean mass_g" }, /* @__PURE__ */ React.createElement("b", null, "group\u2211"), " is split-apply-combine: partition rows by a nominal field, aggregate a quantity per group. The schema collapses to two columns \u2014 the group key and ", /* @__PURE__ */ React.createElement(FieldChip, { name: "mean_mass_g", type: "q" }), " \u2014 exactly like dplyr's ", /* @__PURE__ */ React.createElement("i", null, "group_by |> summarize"), "."), /* @__PURE__ */ React.createElement(TutStep, { n: 4, run: (ui2) => {
    const wd = ui2.world;
    const d = wd.active();
    wd.addStep(d.id, mkStep("sort", { field: "mean_mass_g", dir: "desc" }));
    wd.addStep(d.id, mkStep("limit", { n: 2 }));
  }, runLabel: "sort desc + limit 2" }, /* @__PURE__ */ React.createElement("b", null, "sort"), " and ", /* @__PURE__ */ React.createElement("b", null, "limit"), " finish the chain \u2014 order by the aggregate, keep the top rows. A leaderboard in two verbs."), /* @__PURE__ */ React.createElement(TutStep, { n: 5, run: (ui2) => {
    const wd = ui2.world;
    const d = wd.active();
    const s = d.chart.steps[0];
    if (s) wd.toggleStep(d.id, s.id);
  }, runLabel: "toggle the first step" }, /* @__PURE__ */ React.createElement("b", null, "Steps are objects, not history."), " Each row in the pipeline is a <step> presentation: the \u2713 box disables it ", /* @__PURE__ */ React.createElement("i", null, "without deleting it"), " (instant A/B of your own transform), and R-clicking the step name offers move \u2191/\u2193 and remove. Order matters \u2014 a filter before a group\u2211 changes what is averaged."), /* @__PURE__ */ React.createElement(TutStep, { n: 6, run: (ui2) => {
    const wd = ui2.world;
    clearSteps(wd, wd.active());
  }, runLabel: "clear all steps" }, "Reset the chain and try your own. When the data side feels natural, move to ", /* @__PURE__ */ React.createElement(GoWs, { name: "3\xB7encode" }), " for the visual side of the grammar."));
}
function Tut3App() {
  const ui = useUI();
  const w = ui.world;
  return /* @__PURE__ */ React.createElement(AppBody, null, /* @__PURE__ */ React.createElement(TutHead, { t: "tutorial 3 \xB7 encodings, geoms, facets, scales" }, "The grammar-of-graphics half: a chart is ", /* @__PURE__ */ React.createElement("b", null, "data + aesthetic mappings + a geometry"), '. Nothing is drawn "by hand" \u2014 you declare which field drives which visual channel and the chart follows. \u25B6 buttons act on the ACTIVE chart (', /* @__PURE__ */ React.createElement(DocChip, { id: w.activeId }), ")."), /* @__PURE__ */ React.createElement(TutStep, { n: 1, run: (ui2) => {
    const wd = ui2.world;
    const d = ensureDs(wd, "seabirds");
    clearSteps(wd, d);
    wd.setGeom(d.id, "point");
    wd.setMapping(d.id, "x", "wing_mm");
    wd.setMapping(d.id, "y", "mass_g");
    wd.setMapping(d.id, "color", "species");
    wd.setMapping(d.id, "size", null);
    wd.setMapping(d.id, "facet", null);
  }, runLabel: "x\u21A6wing_mm \xB7 y\u21A6mass_g \xB7 color\u21A6species" }, /* @__PURE__ */ React.createElement("b", null, "Mapping = slot \u21A6 field."), " In the encoding tile, each \u2316 ACCEPTS a field from anywhere \u2014 data browser, table header, pipeline schema. Map x to ", /* @__PURE__ */ React.createElement(FieldChip, { name: "wing_mm", type: "q" }), ", y to ", /* @__PURE__ */ React.createElement(FieldChip, { name: "mass_g", type: "q" }), ", color to ", /* @__PURE__ */ React.createElement(FieldChip, { name: "species", type: "n" }), ": a colored scatter, with a legend derived from the field's levels."), /* @__PURE__ */ React.createElement(TutStep, { n: 2, run: (ui2) => {
    const wd = ui2.world;
    wd.setGeom(wd.active().id, "bar");
  }, runLabel: "flip geom to bar (watch it object)" }, /* @__PURE__ */ React.createElement("b", null, "Geoms have type requirements."), " Flip the geom to ", /* @__PURE__ */ React.createElement("b", null, "bar"), " while x is still quantitative \u2014 instead of drawing nonsense, the chart states its problem: ", /* @__PURE__ */ React.createElement("i", null, '"bar wants a nominal/temporal x (or group+summarize first)"'), ". Invalid specs explain themselves."), /* @__PURE__ */ React.createElement(TutStep, { n: 3, run: (ui2) => {
    const wd = ui2.world;
    const d = ensureDs(wd, "seabirds");
    clearSteps(wd, d);
    wd.addStep(d.id, mkStep("summarize", { by: "species", fn: "mean", field: "mass_g" }));
    wd.setMapping(d.id, "x", "species");
    wd.setMapping(d.id, "y", "mean_mass_g");
    wd.setMapping(d.id, "color", "species");
    wd.setMapping(d.id, "facet", null);
    wd.setGeom(d.id, "bar");
  }, runLabel: "make the bar valid (group + remap)" }, /* @__PURE__ */ React.createElement("b", null, "Fix it with the pipeline."), " Group species \u2192 mean mass, then map x to the group key and y to the aggregate: the bar chart appears. This is the whole point of the two layers cooperating \u2014 transforms change the schema, encodings consume it."), /* @__PURE__ */ React.createElement(TutStep, { n: 4, run: (ui2) => {
    const wd = ui2.world;
    const d = ensureDs(wd, "seabirds");
    clearSteps(wd, d);
    wd.setGeom(d.id, "point");
    wd.setMapping(d.id, "x", "wing_mm");
    wd.setMapping(d.id, "y", "mass_g");
    wd.setMapping(d.id, "color", "sex");
    wd.setMapping(d.id, "facet", "island");
  }, runLabel: "facet by island" }, /* @__PURE__ */ React.createElement("b", null, "Facets are one mapping away."), " Point the facet slot at ", /* @__PURE__ */ React.createElement(FieldChip, { name: "island", type: "n" }), " \u2014 the chart becomes small multiples with shared x/y scales, one panel per level. Un-map it to collapse back."), /* @__PURE__ */ React.createElement(TutStep, { n: 5, run: (ui2) => {
    const wd = ui2.world;
    const d = wd.active();
    wd.setMapping(d.id, "size", "bill_mm");
    wd.setYScale(d.id, "log");
  }, runLabel: "size\u21A6bill_mm \xB7 y log scale" }, /* @__PURE__ */ React.createElement("b", null, "Two more channels."), " Size maps a quantity to mark radius (\u221A-scaled so area reads honestly); the y-scale toggle swaps linear for log (falling back politely if y \u2264 0)."), /* @__PURE__ */ React.createElement(TutStep, { n: 6 }, /* @__PURE__ */ React.createElement("b", null, "Close the loop."), " The marks themselves are <datum> presentations and legend swatches are <cat> presentations: R-click a dot \u2192 ", /* @__PURE__ */ React.createElement("i", null, "keep only species = \u2026"), " injects a real filter step into the pipeline tile, live and toggleable. The chart is not a dead-end render \u2014 it is another surface of the same object graph. Finish with ", /* @__PURE__ */ React.createElement(GoWs, { name: "4\xB7charts" }), "."));
}
function Tut4App() {
  const ui = useUI();
  const w = ui.world;
  return /* @__PURE__ */ React.createElement(AppBody, null, /* @__PURE__ */ React.createElement(TutHead, { t: "tutorial 4 \xB7 snapshots, compare & multiple charts" }, "The world can hold many chart documents at once \u2014 ", /* @__PURE__ */ React.createElement("b", null, "\u03B1, \u03B2, \u03B3\u2026"), " \u2014 each with its own pipeline and encoding, plus frozen snapshots of any of them."), /* @__PURE__ */ React.createElement(TutStep, { n: 1, run: (ui2) => {
    ui2.world.newDoc("engines");
  }, runLabel: "new chart document from engines" }, /* @__PURE__ */ React.createElement("b", null, "Documents."), " The charts tile beside this one lists every live document. Make a new one \u2014 it appears as a card, becomes ACTIVE (red edge), and can be renamed inline. Each document is a completely independent ", /* @__PURE__ */ React.createElement("i", null, "dataset \u22B3 steps \u22B3 encoding \u22B3 geom"), " composition."), /* @__PURE__ */ React.createElement(TutStep, { n: 2 }, /* @__PURE__ */ React.createElement("b", null, "Tiles are views, documents are state."), " Every chart / table / pipeline / encoding tile carries a DOC strip showing which document it displays; the dropdown re-points it, \uFF0B spawns a fresh document into it. Split a chart tile (\u2B0C in its title bar) and point the two halves at different documents \u2014 or at the ", /* @__PURE__ */ React.createElement("i", null, "same"), " one, and watch them move in lockstep, because they are views of one object, not copies."), /* @__PURE__ */ React.createElement(TutStep, { n: 3, run: (ui2) => {
    const wd = ui2.world;
    const d = wd.docs[0];
    if (d) wd.setActive(d.id);
  }, runLabel: "activate the first document" }, /* @__PURE__ */ React.createElement("b", null, "The ACTIVE document."), " Verbs fired from object menus \u2014 ", /* @__PURE__ */ React.createElement("i", null, "map to x"), ", ", /* @__PURE__ */ React.createElement("i", null, "keep only\u2026"), ", ", /* @__PURE__ */ React.createElement("i", null, "use as source"), " \u2014 need a target chart; they act on the ACTIVE one. L-click any doc chip (", /* @__PURE__ */ React.createElement(DocChip, { id: w.activeId }), ") to activate it; the menu header always names the target."), /* @__PURE__ */ React.createElement(TutStep, { n: 4, run: (ui2) => {
    ui2.world.snapshot();
  }, runLabel: "\u2691 snapshot the active chart" }, /* @__PURE__ */ React.createElement("b", null, "Snapshots freeze, documents live."), " \u2691 copies the active document's whole spec into the gallery as an immutable <chart> object with a live thumbnail. Keep mutating the document afterwards \u2014 the snapshot does not move."), /* @__PURE__ */ React.createElement(TutStep, { n: 5, run: (ui2) => {
    const wd = ui2.world;
    if (wd.snaps[0]) wd.pinSnap(0, wd.snaps[0].id);
    if (wd.snaps[1]) wd.pinSnap(1, wd.snaps[1].id);
  }, runLabel: "pin the first two snapshots A/B" }, /* @__PURE__ */ React.createElement("b", null, "Restore & compare."), " L-click a snapshot name \u2192 restore into the ACTIVE document. R-click \u2192 ", /* @__PURE__ */ React.createElement("i", null, "restore as a NEW document"), " (fork the past), or pin it as compare A / B. The compare tile ACCEPTS two <chart> objects and shows their specs side by side."), /* @__PURE__ */ React.createElement(TutStep, { n: 6 }, "That is the full system: live objects, typed verbs, one shared world, any number of compositions. The ", /* @__PURE__ */ React.createElement(GoWs, { name: "build" }), " workspace is the day-to-day cockpit; ", /* @__PURE__ */ React.createElement(GoWs, { name: "help" }), " has the reference material."));
}
function AboutApp() {
  const ui = useUI();
  const w = ui.world;
  const snap0 = w.snaps[0];
  const gl = (chip, what) => /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 8, alignItems: "baseline", marginBottom: 3 } }, /* @__PURE__ */ React.createElement("span", { style: { flexShrink: 0, minWidth: 118 } }, chip), /* @__PURE__ */ React.createElement("span", { style: { color: C.faint, fontSize: 10.5, lineHeight: 1.4 } }, what));
  return /* @__PURE__ */ React.createElement(AppBody, null, /* @__PURE__ */ React.createElement(Sec, { t: "what this is" }, "A ", /* @__PURE__ */ React.createElement("b", null, "grammar-of-graphics workbench"), " built on a ", /* @__PURE__ */ React.createElement("b", null, "presentation-based user interface"), " (PBUI). A chart here is not a picture \u2014 it is a live composition, ", /* @__PURE__ */ React.createElement("b", null, "dataset \u22B3 pipeline steps \u22B3 encoding \u22B3 geom"), ", and every part of that composition is a typed object on screen that can be inspected, re-ordered, toggled, mapped, snapshotted, or handed to a command running in a different tile. The world can hold several such charts at once (\u03B1, \u03B2, \u03B3\u2026), each with its own pipeline."), /* @__PURE__ */ React.createElement(Sec, { t: "lineage \xB7 why 'presentations'" }, "The interaction model comes from the Lisp machines: Symbolics ", /* @__PURE__ */ React.createElement("b", null, "Genera"), "'s Dynamic Windows and its standardised descendant ", /* @__PURE__ */ React.createElement("b", null, "CLIM"), " (the Common Lisp Interface Manager). Their idea: programs never print dead text \u2014 they ", /* @__PURE__ */ React.createElement("i", null, "present"), " objects with their type attached. Anything ever displayed remains a first-class handle to the real object: it has a context menu of type-appropriate verbs, and any command may pause to ", /* @__PURE__ */ React.createElement("b", null, "accept"), " an object of some type, at which point everything acceptable on screen \u2014 in any window \u2014 lights up as a valid click target. Add the ", /* @__PURE__ */ React.createElement("i", null, "mouse-doc line"), " (the black bar at the bottom that continuously documents what the pointer is over) and you get software that explains itself as you move. This workbench is that model, applied to charts."), /* @__PURE__ */ React.createElement(Sec, { t: "the grammar \xB7 why 'graphics'" }, "The domain model comes from Leland Wilkinson's ", /* @__PURE__ */ React.createElement("i", null, "The Grammar of Graphics"), " as popularised by R's ", /* @__PURE__ */ React.createElement("b", null, "ggplot2"), " and the ", /* @__PURE__ */ React.createElement("b", null, "tidyverse"), ". The correspondence, roughly: the ", /* @__PURE__ */ React.createElement("b", null, "pipeline"), " app is dplyr (", /* @__PURE__ */ React.createElement("i", null, "filter, mutate/derive, group_by + summarize, arrange/sort, slice/limit"), ", chained with \u22B3 as |>); the ", /* @__PURE__ */ React.createElement("b", null, "encoding"), " app is ", /* @__PURE__ */ React.createElement("i", null, "aes()"), " \u2014 declarative slot \u21A6 field mappings for x, y, color, size, facet; the geom chips are ", /* @__PURE__ */ React.createElement("i", null, "geom_point / line / bar / area"), "; the facet slot is ", /* @__PURE__ */ React.createElement("i", null, "facet_wrap"), " with shared scales; the y toggle is ", /* @__PURE__ */ React.createElement("i", null, "scale_y_log10"), ". Because the spec is data, freezing it (\u2691 snapshot) and diffing two of them (compare) are trivial."), /* @__PURE__ */ React.createElement(Sec, { t: "glossary of object types" }, gl(/* @__PURE__ */ React.createElement(DatasetChip, { id: "seabirds" }), "a source table \u2014 L: becomes the active chart's source; R: inspect, new chart from it"), gl(/* @__PURE__ */ React.createElement(FieldChip, { name: "mass_g", type: "q" }), "a column with a type (quant / nominal / temporal) \u2014 the atom of the system; appears in the browser, table headers, pipeline schemas, encoding slots, and is accepted by \u2316 / filter / group commands"), gl(/* @__PURE__ */ React.createElement(Pres, { ptype: "doc", value: w.activeId }), "a LIVE chart document (\u03B1, \u03B2 \u2026) \u2014 its own pipeline + encoding; L: make active"), snap0 && gl(/* @__PURE__ */ React.createElement(Pres, { ptype: "chart", value: snap0.id }), "a FROZEN snapshot of a spec \u2014 L: restore into the active document; R: restore as new / pin A\xB7B"), gl(/* @__PURE__ */ React.createElement("span", { style: { border: "1px solid " + C.ink, borderLeft: "4px solid " + C.lavender, background: C.pane, padding: "0 5px", fontSize: 10, fontWeight: 700 } }, "FILTER"), "a pipeline step \u2014 \u2713 toggles it without deleting; R: move / remove"), gl(/* @__PURE__ */ React.createElement(Pres, { ptype: "cat", value: { field: "species", value: "Skua" } }), "a category (field = level), e.g. a legend swatch \u2014 R: keep only / exclude / facet by"), gl(/* @__PURE__ */ React.createElement("span", { style: { color: C.faint, fontSize: 10.5 } }, "datum \xB7 tile \xB7 workspace"), "chart marks and table row \u2116s are data; tile titles and workspace chips are shell objects \u2014 all with their own menus")), /* @__PURE__ */ React.createElement(Sec, { t: "multiple charts" }, "Documents live in the ", /* @__PURE__ */ React.createElement("b", null, "charts"), " app. Chart, table, pipeline and encoding tiles are ", /* @__PURE__ */ React.createElement("i", null, "views"), ": the DOC strip at their top shows which document they display, the dropdown re-points them, \uFF0B spawns a new document in place. Two tiles on the same document stay in lockstep. Object-menu verbs act on the ", /* @__PURE__ */ React.createElement("b", null, "ACTIVE"), " document (red edge / red-marked chip); the menu header names the target."), /* @__PURE__ */ React.createElement(Sec, { t: "hands-on tutorials" }, "Four guided workspaces, each pairing a lesson with the tiles it talks about. Every lesson step has a \u25B6 button that performs the action for real, so you can watch the other tiles react \u2014 or do it yourself by hand.", /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 6, flexWrap: "wrap", marginTop: 4 } }, /* @__PURE__ */ React.createElement(GoWs, { name: "1\xB7objects" }), /* @__PURE__ */ React.createElement(GoWs, { name: "2\xB7pipeline" }), /* @__PURE__ */ React.createElement(GoWs, { name: "3\xB7encode" }), /* @__PURE__ */ React.createElement(GoWs, { name: "4\xB7charts" }))), /* @__PURE__ */ React.createElement(Sec, { t: "conventions" }, /* @__PURE__ */ React.createElement("div", null, "\xB7 ", /* @__PURE__ */ React.createElement("b", null, "hover"), " \u2014 the bottom bar documents the object and its clicks. \xB7 ", /* @__PURE__ */ React.createElement("b", null, "L"), " \u2014 default verb. \xB7 ", /* @__PURE__ */ React.createElement("b", null, "R"), " \u2014 full menu. \xB7 ", /* @__PURE__ */ React.createElement("b", null, "Esc"), " \u2014 abort accept / close menu."), /* @__PURE__ */ React.createElement("div", null, "\xB7 tiles: drag borders to resize (they snap at \xBC \u2153 \xBD \u2154 \xBE); drag ", /* @__PURE__ */ React.createElement("b", null, "\u283F"), " onto another tile \u2014 center swaps apps, edges split-dock; \u2B0C \u2B0D split; \u2715 closes."), /* @__PURE__ */ React.createElement("div", null, "\xB7 workspaces (top strip): L switches, R renames / duplicates / deletes; layouts are independent, the world is shared.")), /* @__PURE__ */ React.createElement(Sec, { t: "the data" }, "Three deterministic mock tables \u2014 ", /* @__PURE__ */ React.createElement("b", null, "seabirds"), " (90 observations \xB7 morphometrics of 3 fictional species), ", /* @__PURE__ */ React.createElement("b", null, "climate"), " (24 months \xD7 4 fictional cities \xB7 temperature & rainfall), ", /* @__PURE__ */ React.createElement("b", null, "engines"), " (42 fictional car models \xB7 power, weight, economy). All invented; they regenerate identically on every load, so tutorials and snapshots stay reproducible."));
}
function LauncherApp({ leafId }) {
  const ui = useUI();
  return /* @__PURE__ */ React.createElement(AppBody, null, /* @__PURE__ */ React.createElement(Hint, null, "empty tile \u2014 choose an application. chart / table / pipeline / encoding tiles bind to a chart DOCUMENT (re-pointable via their DOC strip; several tiles on one document stay in sync). the rest are shared singletons over the world."), /* @__PURE__ */ React.createElement("div", { style: { display: "flex", flexWrap: "wrap", gap: 6 } }, Object.entries(APPS).filter(([id]) => id !== "launcher").map(([id, a]) => /* @__PURE__ */ React.createElement(Btn, { key: id, tone: a.color, onClick: () => ui.wm.setLeafApp(leafId, id) }, a.title))));
}
const APPS = {
  launcher: { title: "new tile", color: C.paneAlt, comp: LauncherApp },
  data: { title: "data browser", color: C.sage, comp: DataApp },
  charts: { title: "charts", color: C.rose, comp: ChartsApp },
  pipeline: { title: "pipeline", color: C.blue, comp: PipelineApp },
  encode: { title: "encoding", color: C.mustard, comp: EncodeApp },
  chart: { title: "chart", color: C.rose, comp: ChartApp },
  table: { title: "table", color: C.mint, comp: TableApp },
  gallery: { title: "snapshots", color: C.lavender, comp: GalleryApp },
  compare: { title: "compare a/b", color: C.rose, comp: CompareApp },
  deck: { title: "slide deck", color: C.red, comp: DeckApp },
  watch: { title: "watchlist", color: C.mustard, comp: WatchlistApp },
  inspector: { title: "inspector", color: C.lavender, comp: InspectorApp },
  trace: { title: "trace", color: C.sage, comp: TraceApp },
  about: { title: "about / help", color: C.sel, comp: AboutApp },
  tut1: { title: "tutorial 1 \xB7 objects", color: C.sel, comp: Tut1App },
  tut2: { title: "tutorial 2 \xB7 pipeline", color: C.sel, comp: Tut2App },
  tut3: { title: "tutorial 3 \xB7 encoding", color: C.sel, comp: Tut3App },
  tut4: { title: "tutorial 4 \xB7 charts", color: C.sel, comp: Tut4App }
};
const initialSpaces = (world) => {
  const dA = world.docs[0] ? world.docs[0].id : null;
  const dB = world.docs[1] ? world.docs[1].id : null;
  return [
    {
      id: nid(),
      name: "build",
      tree: split(
        "row",
        split("col", leaf("pipeline", dA), leaf("encode", dA), 0.52),
        split("col", leaf("chart", dA), leaf("table", dA), 0.58),
        0.42
      )
    },
    {
      id: nid(),
      name: "explore",
      tree: split("row", leaf("data"), split("col", leaf("chart", dB), leaf("inspector"), 0.6), 0.36)
    },
    {
      id: nid(),
      name: "gallery",
      tree: split("row", leaf("gallery"), split("col", leaf("compare"), leaf("trace"), 0.55), 0.46)
    },
    {
      id: nid(),
      name: "deck",
      tree: split("row", leaf("deck"), split("col", leaf("gallery"), leaf("trace"), 0.5), 0.42)
    },
    { id: nid(), name: "help", tree: split("row", leaf("about"), split("col", leaf("watch"), leaf("trace"), 0.5), 0.5) },
    { id: nid(), name: "1\xB7objects", tree: split("row", leaf("tut1"), split("col", leaf("data"), leaf("inspector"), 0.55), 0.44) },
    { id: nid(), name: "2\xB7pipeline", tree: split("row", leaf("tut2"), split("col", leaf("pipeline", dA), leaf("table", dA), 0.5), 0.42) },
    { id: nid(), name: "3\xB7encode", tree: split("row", leaf("tut3"), split("col", leaf("encode", dA), leaf("chart", dA), 0.44), 0.42) },
    { id: nid(), name: "4\xB7charts", tree: split("row", leaf("tut4"), split("col", leaf("charts"), leaf("gallery"), 0.55), 0.42) }
  ];
};
function App() {
  const [, force] = useState(0);
  const bump = useCallback(() => force((x) => x + 1), []);
  const worldRef = useRef(null);
  if (!worldRef.current) worldRef.current = new World();
  const world = worldRef.current;
  useEffect(() => {
    world.notify = bump;
  }, [bump, world]);
  useEffect(() => {
    let alive = true;
    loadPersistedDatasets().then((loaded) => {
      if (!alive || !loaded.length) return;
      loaded.forEach((ds) => world.log("dataset_imported", { dataset: ds.id, rows: ds.rows.length, cols: ds.fields.length, note: "restored from browser storage" }));
      world.bump();
    });
    return () => {
      alive = false;
    };
  }, []);
  const [spaces, setSpaces] = useState(() => {
    const restored = loadSpaces(world);
    return restored ? restored.spaces : initialSpaces(world);
  });
  const [cur, setCur] = useState(() => {
    const restored = loadSpaces(world);
    return restored ? restored.cur : spaces[0].id;
  });
  const [renaming, setRenaming] = useState(null);
  const [menu, setMenu] = useState(null);
  const [accepting, setAccepting] = useState(null);
  const [mouseDoc, setMouseDoc] = useState(null);
  const [drag, setDrag] = useState(null);
  const dragRef = useRef(null);
  dragRef.current = drag;
  const leafRefs = useRef({});
  useEffect(() => {
    saveSpaces(spaces, cur);
  }, [spaces, cur]);
  const space = spaces.find((s) => s.id === cur) || spaces[0];
  const tree = space.tree;
  const mutateTree = (fn) => setSpaces((ss) => ss.map((s) => s.id === space.id ? { ...s, tree: fn(s.tree) } : s));
  const setRatio = (id, r) => mutateTree((t) => updateNode(t, id, (n) => ({ ...n, ratio: r })));
  const splitLeaf = (id, dir) => {
    mutateTree((t) => updateNode(t, id, (n) => split(dir, n, leaf("launcher"), 0.5)));
    world.log("split_tile", { dir: dir === "row" ? "\u2B0C" : "\u2B0D" });
  };
  const closeLeaf = (id) => {
    mutateTree((t) => removeLeaf(t, id));
    world.log("close_tile", {});
  };
  const setLeafApp = (id, app) => {
    mutateTree((t) => updateNode(t, id, (n) => ({ ...n, app, doc: DOC_APPS.includes(app) ? n.doc || world.activeId : n.doc })));
    world.log("app_changed", { app: APPS[app].title });
  };
  const setLeafDoc = (id, docId) => {
    mutateTree((t) => updateNode(t, id, (n) => ({ ...n, doc: docId })));
    world.bump();
  };
  const swapTiles = (a, b) => {
    mutateTree((t) => {
      const la = findLeaf(t, a), lb = findLeaf(t, b);
      if (!la || !lb) return t;
      return updateNode(updateNode(t, a, (n) => ({ ...n, app: lb.app, doc: lb.doc })), b, (n) => ({ ...n, app: la.app, doc: la.doc }));
    });
    world.log("swap_tiles", { note: "apps traded places; their state lives in the world, not the tile" });
  };
  const moveSplit = (fromId, targetId, zone) => {
    mutateTree((t) => {
      if (fromId === targetId) return t;
      const src = findLeaf(t, fromId);
      if (!src || !findLeaf(t, targetId)) return t;
      const t2 = removeLeaf(t, fromId);
      if (findLeaf(t2, fromId)) return t;
      const dir = zone === "left" || zone === "right" ? "row" : "col";
      const before = zone === "left" || zone === "top";
      return updateNode(t2, targetId, (n) => before ? split(dir, src, n) : split(dir, n, src));
    });
    world.log("move_split", { zone });
  };
  const registerRef = useCallback((id, el) => {
    if (el) leafRefs.current[id] = el;
    else delete leafRefs.current[id];
  }, []);
  const zoneFor = (r, x, y) => {
    const dl = x - r.left, dr = r.right - x, dt = y - r.top, db = r.bottom - y;
    const band = Math.min(Math.min(r.width, r.height) * 0.3, 110);
    const m = Math.min(dl, dr, dt, db);
    if (m > band) return "center";
    if (m === dl) return "left";
    if (m === dr) return "right";
    if (m === dt) return "top";
    return "bottom";
  };
  const hitLeaf = (x, y) => {
    for (const [id, el] of Object.entries(leafRefs.current)) {
      if (!el || !el.isConnected) continue;
      const r = el.getBoundingClientRect();
      if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return { id, zone: zoneFor(r, x, y) };
    }
    return null;
  };
  const startDrag = (leafId, e) => {
    e.preventDefault();
    document.body.style.userSelect = "none";
    setDrag({ from: leafId, x: e.clientX, y: e.clientY, over: null, zone: null });
  };
  useEffect(() => {
    if (!drag) return;
    const move = (e) => setDrag((d) => {
      if (!d) return d;
      const h = hitLeaf(e.clientX, e.clientY);
      return { ...d, x: e.clientX, y: e.clientY, over: h && h.id, zone: h && h.zone };
    });
    const up = () => {
      const d = dragRef.current;
      document.body.style.userSelect = "";
      if (d && d.over && d.over !== d.from) {
        if (d.zone === "center") swapTiles(d.from, d.over);
        else moveSplit(d.from, d.over, d.zone);
      }
      setDrag(null);
    };
    window.addEventListener("mousemove", move);
    window.addEventListener("mouseup", up);
    return () => {
      window.removeEventListener("mousemove", move);
      window.removeEventListener("mouseup", up);
    };
  }, [!!drag]);
  const addSpace = () => {
    const s = { id: nid(), name: "ws-" + (spaces.length + 1), tree: leaf("launcher") };
    setSpaces((ss) => [...ss, s]);
    setCur(s.id);
    world.log("workspace_added", { name: s.name });
  };
  const removeSpace = (id) => {
    if (spaces.length < 2) return;
    setSpaces((ss) => ss.filter((s) => s.id !== id));
    if (cur === id) setCur(spaces.find((s) => s.id !== id).id);
    world.log("workspace_removed", {});
  };
  const cloneSpace = (id) => {
    const s = spaces.find((x) => x.id === id);
    if (!s) return;
    const c = { id: nid(), name: s.name + "\u2032", tree: cloneTree(s.tree) };
    setSpaces((ss) => [...ss, c]);
    setCur(c.id);
    world.log("workspace_cloned", { from: s.name });
  };
  const accept = (ptype, prompt) => new Promise((resolve) => setAccepting({ ptype, prompt, resolve: (r) => {
    if (r) world.log("accepted", { ptype: r.ptype, value: labelFor(r.ptype, r.value) });
    resolve(r);
  } }));
  useEffect(() => {
    const esc = (e) => {
      if (e.key === "Escape") {
        setMenu(null);
        if (accepting) {
          accepting.resolve(null);
          setAccepting(null);
        }
      }
    };
    window.addEventListener("keydown", esc);
    return () => window.removeEventListener("keydown", esc);
  }, [accepting]);
  const labelFor = (ptype, value) => {
    if (ptype === "field") return String(value);
    if (ptype === "dataset") return DATASETS[value] ? DATASETS[value].name : "?";
    if (ptype === "doc") {
      const d = world.docs.find((x) => x.id === value);
      return d ? d.name : "(deleted chart)";
    }
    if (ptype === "step") {
      const s = world.docs.flatMap((d) => d.chart.steps).find((x) => x.id === value);
      return s ? stepLabel(s) : "(removed step)";
    }
    if (ptype === "geom") return "geom_" + value;
    if (ptype === "datum") {
      const r = value && value.row ? value.row : value || {};
      const ks = Object.keys(r);
      return ks.slice(0, 2).map((k) => k + "=" + fmt(r[k])).join(" ");
    }
    if (ptype === "cat") return value ? value.field + "=" + value.value : "?";
    if (ptype === "chart") {
      const s = world.snaps.find((x) => x.id === value);
      return s ? s.name : "(deleted snapshot)";
    }
    if (ptype === "tile") {
      const l = findLeaf(tree, value);
      return l ? "[" + APPS[l.app].title + "]" : "(closed tile)";
    }
    if (ptype === "workspace") {
      const s = spaces.find((x) => x.id === value);
      return s ? s.name : "?";
    }
    if (ptype === "deck") {
      const d = world.decks.find((x) => x.id === value);
      return d ? d.name : "(deleted deck)";
    }
    return String(value);
  };
  const describe = (ptype, value) => {
    if (ptype === "dataset") return describeDataset(value);
    if (ptype === "field") {
      const a = world.active();
      const stats = fieldStats(a.chart.datasetId, a.chart.steps, value);
      const inSrc = Object.values(DATASETS).filter((d) => d.fields.some((f) => f.name === value)).map((d) => d.id);
      return { presentationType: "field", name: value, in_datasets: inSrc, ["stats_in_chart_" + a.name]: stats || "(not in that chart's output)" };
    }
    if (ptype === "doc") {
      const d = world.docs.find((x) => x.id === value);
      return d ? { presentationType: "chart document", name: d.name, active: world.activeId === d.id, spec: d.chart } : null;
    }
    if (ptype === "step") {
      const sd = world.docOfStep(value);
      const s = sd && sd.chart.steps.find((x) => x.id === value);
      return s ? { presentationType: "step", in_chart: sd.name, enabled: s.on, ...s } : { presentationType: "step", note: "removed" };
    }
    if (ptype === "geom") return { presentationType: "geom", geom: value, needs: value === "bar" ? "nominal x + quantitative y" : "x + quantitative y" };
    if (ptype === "datum") {
      const r = value && value.row ? value.row : value;
      const dc = value && value.docId ? world.doc(value.docId) : null;
      return { presentationType: "datum", from_chart: dc ? dc.name : "(active)", ...r };
    }
    if (ptype === "cat") {
      const dc = value && value.docId ? world.doc(value.docId) : null;
      return { presentationType: "category", field: value.field, value: value.value, chart: dc ? dc.name : world.active().name };
    }
    if (ptype === "chart") {
      const s = world.snaps.find((x) => x.id === value);
      return s ? { presentationType: "chart", name: s.name, at: s.at, spec: s.chart } : null;
    }
    if (ptype === "tile") {
      const l = findLeaf(tree, value);
      return { presentationType: "tile", app: l ? APPS[l.app].title : "(closed)", workspace: space.name };
    }
    if (ptype === "workspace") {
      const s = spaces.find((x) => x.id === value);
      return { presentationType: "workspace", name: s && s.name, tiles: s && countLeaves(s.tree) };
    }
    if (ptype === "deck") {
      const d = world.decks.find((x) => x.id === value);
      return d ? { presentationType: "deck", name: d.name, slides: d.slides.length } : null;
    }
    return { presentationType: ptype, value: String(value) };
  };
  const actionsFor = (ptype, value) => {
    const acts = [{ label: "Inspect", run: () => world.inspect("<" + ptype + "> " + labelFor(ptype, value), describe(ptype, value)) }];
    const act = world.active();
    const schema = schemaAfter(act.chart.datasetId, act.chart.steps);
    if (ptype === "dataset") {
      acts.push({ label: "Use as source of chart " + act.name, run: () => world.setDataset(null, value) });
      acts.push({ label: "New chart document from it", run: () => world.newDoc(value) });
      acts.push({ label: "Add to watchlist", run: () => world.watchAdd("dataset", value) });
    }
    if (ptype === "field") {
      const f = schema.find((x) => x.name === value);
      SLOTS.forEach((slot) => acts.push({ label: "Map to " + slot + "  (chart " + act.name + ")", run: () => world.setMapping(null, slot, value) }));
      acts.push({
        label: "Filter on this field",
        run: () => {
          world.addStep(null, mkStep("filter", { field: value, op: f && f.type === "q" ? ">" : "=", value: "" }));
        }
      });
      if (f && f.type !== "q") acts.push({ label: "Group by + count", run: () => world.addStep(null, mkStep("summarize", { by: value, fn: "count", field: value })) });
      acts.push({ label: "Sort output by (desc)", run: () => world.addStep(null, mkStep("sort", { field: value, dir: "desc" })) });
      acts.push({ label: "Add to watchlist", run: () => world.watchAdd("field", value) });
    }
    if (ptype === "doc") {
      const d = world.docs.find((x) => x.id === value);
      if (d) {
        if (world.activeId !== d.id) acts.push({ label: "Make ACTIVE chart", run: () => world.setActive(d.id) });
        acts.push({ label: "\u2691 Snapshot it", run: () => world.snapshot(d.id) });
        acts.push({ label: "Duplicate document", run: () => world.dupDoc(d.id) });
        if (world.docs.length > 1) acts.push({ label: "Delete document", run: () => world.deleteDoc(d.id) });
        acts.push({ label: "Add to watchlist", run: () => world.watchAdd("doc", d.id) });
      }
    }
    if (ptype === "step") {
      const sd = world.docOfStep(value);
      const s = sd && sd.chart.steps.find((x) => x.id === value);
      if (s) {
        acts.push({ label: s.on ? "Disable (keep in chain)" : "Enable", run: () => world.toggleStep(sd.id, value) });
        acts.push({ label: "Move up \u2191", run: () => world.moveStep(sd.id, value, -1) });
        acts.push({ label: "Move down \u2193", run: () => world.moveStep(sd.id, value, 1) });
        acts.push({ label: "Remove", run: () => world.removeStep(sd.id, value) });
      }
    }
    if (ptype === "geom") acts.push({ label: "Use this geom  (chart " + act.name + ")", run: () => world.setGeom(null, value) });
    if (ptype === "datum") {
      const dId = value && value.docId ? value.docId : null;
      const dd = world.doc(dId);
      const row = value && value.row ? value.row : value || {};
      const dSchema = schemaAfter(dd.chart.datasetId, dd.chart.steps);
      const nomKeys = Object.keys(row).filter((k) => {
        const f = dSchema.find((x) => x.name === k);
        return f && f.type !== "q";
      }).slice(0, 3);
      nomKeys.forEach((k) => {
        acts.push({ label: "Keep only " + k + " = " + row[k] + "  (chart " + dd.name + ")", run: () => world.filterToCat(dd.id, k, row[k], true) });
        acts.push({ label: "Exclude " + k + " = " + row[k], run: () => world.filterToCat(dd.id, k, row[k], false) });
      });
      acts.push({ label: "Add to watchlist", run: () => world.watchAdd("datum", value) });
    }
    if (ptype === "cat") {
      const dd = world.doc(value && value.docId ? value.docId : null);
      acts.push({ label: "Keep only " + value.field + " = " + value.value + "  (chart " + dd.name + ")", run: () => world.filterToCat(dd.id, value.field, value.value, true) });
      acts.push({ label: "Exclude " + value.field + " = " + value.value, run: () => world.filterToCat(dd.id, value.field, value.value, false) });
      acts.push({ label: "Facet by " + value.field, run: () => world.setMapping(dd.id, "facet", value.field) });
      acts.push({ label: "Add to watchlist", run: () => world.watchAdd("cat", value) });
    }
    if (ptype === "chart") {
      acts.push({ label: "Restore into ACTIVE document (" + act.name + ")", run: () => world.restoreSnap(value) });
      acts.push({ label: "Restore as NEW document", run: () => world.restoreAsNew(value) });
      acts.push({ label: "Pin as compare A", run: () => world.pinSnap(0, value) });
      acts.push({ label: "Pin as compare B", run: () => world.pinSnap(1, value) });
      acts.push({ label: "Add to active deck as a slide", run: () => world.addSnapToActiveDeck(value) });
      acts.push({ label: "Delete snapshot", run: () => world.deleteSnap(value) });
      acts.push({ label: "Add to watchlist", run: () => world.watchAdd("chart", value) });
    }
    if (ptype === "tile") {
      acts.push({ label: "Split \u2B0C (new tile right)", run: () => splitLeaf(value, "row") });
      acts.push({ label: "Split \u2B0D (new tile below)", run: () => splitLeaf(value, "col") });
      acts.push({ label: "Swap app with\u2026  (accept a tile)", run: async () => {
        const r = await accept("tile", "SWAP \u2014 click another TILE's title (Esc cancels)");
        if (r && r.value !== value) swapTiles(value, r.value);
      } });
      if (tree.type !== "leaf") acts.push({ label: "Close tile", run: () => closeLeaf(value) });
    }
    if (ptype === "workspace") {
      acts.push({ label: "Switch to", run: () => setCur(value) });
      acts.push({ label: "Rename", run: () => setRenaming(value) });
      acts.push({ label: "Duplicate", run: () => cloneSpace(value) });
      if (spaces.length > 1) acts.push({ label: "Delete", run: () => removeSpace(value) });
    }
    if (ptype === "deck") {
      const d = world.decks.find((x) => x.id === value);
      if (d) {
        if (world.activeDeckId !== d.id) acts.push({ label: "Make ACTIVE deck", run: () => {
          world.activeDeckId = d.id;
          world.bump();
        } });
        acts.push({ label: "\u25B6 Present this deck", run: () => world.startPresent(d.id) });
        acts.push({ label: "Export deck as .zip", run: () => exportDeck(world, d.id) });
        acts.push({ label: "Rename", run: () => {
          const nm = window.prompt("deck name", d.name);
          if (nm) world.renameDeck(d.id, nm);
        } });
        if (world.decks.length > 1) acts.push({ label: "Delete deck", run: () => world.deleteDeck(d.id) });
      }
    }
    return acts;
  };
  const goSpace = (name) => {
    const s = spaces.find((x) => x.name === name);
    if (s) setCur(s.id);
  };
  const ui = {
    world,
    accepting,
    setAccepting,
    setMouseDoc,
    accept,
    labelFor,
    describe,
    drag,
    spaces,
    goSpace,
    openMenu: (ptype, value, x, y) => setMenu({ ptype, value, x, y }),
    wm: { setRatio, splitLeaf, closeLeaf, setLeafApp, setLeafDoc, startDrag, registerRef, canClose: tree.type !== "leaf" }
  };
  const dragSrcLeaf = drag && findLeaf(tree, drag.from);
  return /* @__PURE__ */ React.createElement(UICtx.Provider, { value: ui }, /* @__PURE__ */ React.createElement("div", { onClick: () => setMenu(null), style: { fontFamily: "'IBM Plex Mono', ui-monospace, Menlo, monospace", background: C.paper, color: C.ink, height: "100vh", display: "flex", flexDirection: "column", fontSize: 12 } }, /* @__PURE__ */ React.createElement("style", null, `
          .pres { cursor: pointer; }
          .pres:hover { outline: 1px dotted ${C.ink}; background: ${C.sel}; }
          .pres.acceptable { outline: 2px solid ${C.red}; background: ${C.sel}; animation: pulse 0.9s infinite; cursor: pointer; }
          .pres-svg { cursor: pointer; }
          .pres-svg:hover { filter: drop-shadow(0 0 1.5px ${C.ink}); }
          .pres-svg.acceptable { filter: drop-shadow(0 0 2.5px ${C.red}); }
          @keyframes pulse { 50% { outline-color: ${C.mustard}; } }
          ::-webkit-scrollbar { width: 12px; height: 12px; }
          ::-webkit-scrollbar-thumb { background: ${C.line}; border: 3px solid ${C.pane}; }
          ::-webkit-scrollbar-track { background: ${C.pane}; }
          table th { font-weight: 700; }
          @media (prefers-reduced-motion: reduce) { .pres.acceptable { animation: none; } }
        `), /* @__PURE__ */ React.createElement("div", { style: { background: C.ink, color: C.paper, textAlign: "center", padding: "4px 0", fontWeight: 700, letterSpacing: "0.28em", fontSize: 13, flexShrink: 0 } }, "P B U I \xA0\u2014\xA0 G R A M M A R \xA0 O F \xA0 G R A P H I C S"), accepting && /* @__PURE__ */ React.createElement("div", { style: { background: C.red, color: C.paper, padding: "3px 10px", fontWeight: 700, flexShrink: 0 } }, "ACCEPTING <", Array.isArray(accepting.ptype) ? accepting.ptype.join("|") : accepting.ptype, "> \u2014 ", accepting.prompt, " \u2014 works across tiles AND workspaces"), /* @__PURE__ */ React.createElement("div", { style: { display: "flex", gap: 6, alignItems: "center", padding: "5px 8px 0", flexShrink: 0, flexWrap: "wrap" } }, /* @__PURE__ */ React.createElement("span", { style: { fontSize: 10, fontWeight: 700, letterSpacing: "0.08em" } }, "WORKSPACES"), spaces.map((s) => renaming === s.id ? /* @__PURE__ */ React.createElement(
    "input",
    {
      key: s.id,
      autoFocus: true,
      defaultValue: s.name,
      onKeyDown: (e) => {
        if (e.key === "Enter") {
          const name = e.target.value.trim() || s.name;
          setSpaces((ss) => ss.map((x) => x.id === s.id ? { ...x, name } : x));
          world.log("workspace_renamed", { name });
          setRenaming(null);
        }
      },
      onBlur: () => setRenaming(null),
      style: { border: "2px solid " + C.ink, background: C.pane, fontFamily: "inherit", fontSize: 11, padding: "1px 5px", width: 90 }
    }
  ) : /* @__PURE__ */ React.createElement(P, { key: s.id, ptype: "workspace", value: s.id, onActivate: () => setCur(s.id), activateDoc: "switch to it", doc: "workspace " + s.name + " (" + countLeaves(s.tree) + " tiles)" }, /* @__PURE__ */ React.createElement("span", { style: { border: "2px solid " + C.ink, background: cur === s.id ? C.sel : C.paneAlt, padding: "1px 9px", fontWeight: cur === s.id ? 700 : 400, cursor: "pointer" } }, s.name))), /* @__PURE__ */ React.createElement(Btn, { tone: C.mint, onClick: addSpace }, "+ workspace"), /* @__PURE__ */ React.createElement("span", { style: { color: C.faint, fontSize: 10.5 } }, "chip: L switches \xB7 R for rename / duplicate / delete")), /* @__PURE__ */ React.createElement("div", { style: { flex: 1, display: "flex", padding: 8, minHeight: 0 } }, /* @__PURE__ */ React.createElement(NodeView, { node: tree })), /* @__PURE__ */ React.createElement("div", { style: { background: C.ink, color: C.paper, padding: "3px 10px", fontSize: 11, flexShrink: 0, display: "flex", gap: 16 } }, /* @__PURE__ */ React.createElement("span", { style: { color: C.mustard, fontWeight: 700 } }, accepting ? "ACCEPT MODE" : drag ? "MOVING APP" : "READY"), /* @__PURE__ */ React.createElement("span", { style: { flex: 1, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" } }, mouseDoc || (accepting ? accepting.prompt + "   (Esc: abort)" : "\u2316 maps a field from any tile \xB7 R-click a mark filters ITS chart \xB7 DOC strips re-point tiles between chart documents \xB7 \u2691 snapshots \xB7 new? start with the tutorial workspaces 1\u20134")), /* @__PURE__ */ React.createElement("span", { style: { color: C.faint } }, countLeaves(tree), " tiles \xB7 ", spaces.length, " workspaces")), drag && dragSrcLeaf && /* @__PURE__ */ React.createElement("div", { style: { position: "fixed", left: drag.x + 12, top: drag.y + 12, zIndex: 200, pointerEvents: "none", background: APPS[dragSrcLeaf.app].color, border: "2px solid " + C.ink, boxShadow: "3px 3px 0 " + C.ink, padding: "1px 8px", fontSize: 11, fontWeight: 700 } }, APPS[dragSrcLeaf.app].title, " \u2192 ", drag.over && drag.over !== drag.from ? drag.zone === "center" ? "swap apps" : "dock " + ({ left: "\u21E4", right: "\u21E5", top: "\u2912", bottom: "\u2913" }[drag.zone] || "") + " (source closes)" : "drop on a tile \xB7 center swaps \xB7 edges split"), menu && /* @__PURE__ */ React.createElement("div", { onClick: (e) => e.stopPropagation(), style: { position: "fixed", left: Math.min(menu.x, (typeof window !== "undefined" ? window.innerWidth : 800) - 320), top: Math.min(menu.y, (typeof window !== "undefined" ? window.innerHeight : 600) - 300), zIndex: 100, background: C.pane, border: "2px solid " + C.ink, boxShadow: "4px 4px 0 " + C.ink, minWidth: 260, maxHeight: 300, overflow: "auto" } }, /* @__PURE__ */ React.createElement("div", { style: { background: C.ink, color: C.paper, padding: "2px 8px", fontSize: 10, fontWeight: 700, letterSpacing: "0.06em" } }, "<", menu.ptype, "> ", labelFor(menu.ptype, menu.value).slice(0, 30), ["field", "dataset", "geom"].includes(menu.ptype) && /* @__PURE__ */ React.createElement("span", { style: { color: C.mustard } }, " \u2192 chart ", world.active().name)), actionsFor(menu.ptype, menu.value).map((a, i) => /* @__PURE__ */ React.createElement(
    "div",
    {
      key: i,
      onClick: () => {
        setMenu(null);
        a.run();
      },
      style: { padding: "4px 10px", cursor: "pointer", borderTop: i ? "1px dotted " + C.line : "none", fontSize: 11.5 },
      onMouseEnter: (e) => e.currentTarget.style.background = C.sel,
      onMouseLeave: (e) => e.currentTarget.style.background = "transparent"
    },
    a.label
  ))), world.presentingDeck && /* @__PURE__ */ React.createElement(PresentApp, null)));
}
const __artifactDefault = App;
import { createRoot as __artifactCreateRoot } from "react-dom/client";
import * as __artifactReactNS from "react";
const __artifactRoot = __artifactCreateRoot(document.getElementById("root"));
__artifactRoot.render(__artifactReactNS.createElement(__artifactDefault));
