import { normPath, regDomain, ERRS, DL, TAGS } from "./rules.js";

(() => {
  const N = navigator, D = document, W = window, L = location, P = performance;
  const off = () => /(^|;\s*)t=0(;|$)/.test(D.cookie);
  if (N.globalPrivacyControl || N.doNotTrack == "1" || off()) return;
  const n = (o) => Object.keys(o).length, www = (h) => h.replace(/^www\./, ""), lim = (x) => Math.max(0, Math.min(x | 0, 1e6)), up = (a, i) => a[i] < 1e4 && a[i]++;
  const p = normPath(L.pathname), T = {}, obs = [], me = www(L.hostname);
  const pend = new Map();
  let prev, clk = {}, err = {}, out = {}, f = 1, q = 1, ms = 0, tot = 0, open = -1, r = "", sc = 0, lcp = -1, cls = -1, win = 0, wEnd = -1e9, wStart = 0, mut = 0;
  const dom = (h) => (www(h) == me ? me : regDomain(h));
  if (D.referrer) r = dom(new URL(D.referrer).hostname) || "other";
  const start = () => { if (open < 0 && D.visibilityState == "visible") open = P.now(); };
  const stop = () => { if (open >= 0) ms += P.now() - open, tot += P.now() - open; open = -1; };
  start();
  const scroll = () => { sc = Math.max(sc, Math.min(10, Math.round((W.scrollY + W.innerHeight) / D.documentElement.scrollHeight * 10) || 0)); };
  scroll();
  W.addEventListener("scroll", scroll);
  new MutationObserver(() => mut++).observe(D, { childList: true, subtree: true, characterData: true, attributes: true });
  const ob = (type, h) => {
    try {
      if (PerformanceObserver.supportedEntryTypes.includes(type)) {
        const o = new PerformanceObserver((l) => l.getEntries().forEach(h));
        o.observe({ type, buffered: true });
        return obs.push([o, h]);
      }
    } catch {}
  };
  ob("largest-contentful-paint", (e) => { lcp = Math.min(6e4, Math.round(e.startTime / 100) * 100); });
  if (ob("layout-shift", (e) => {
    if (e.hadRecentInput) return;
    if (e.startTime - wEnd > 1e3 || e.startTime - wStart > 5e3) { win = 0; wStart = e.startTime; }
    win += e.value; wEnd = e.startTime;
    cls = Math.min(1e5, Math.max(cls, Math.round(win * 100) * 10));
  })) cls = 0;
  const path = (el) => {
    let s = "", k = 0;
    for (; el && el.parentElement && el != D.body && k < 12; el = el.parentElement, k++) {
      const i = [].indexOf.call(el.parentElement.children, el) + 1, t = el.tagName.toLowerCase();
      const step = (TAGS.includes(t) ? t : "other") + (i < 1e3 ? `:nth-child(${i})` : "");
      const next = s ? step + ">" + s : step;
      if (next.length > 120) break;
      s = next;
    }
    return s;
  };
  const add = ([s, g, d]) => { if (clk[s] || n(clk) < 50) { const c = (clk[s] ||= [s, 0, 0, 0]); if (c[1] < 1e4) c[1]++, c[2] += g, c[3] += d; } };
  D.addEventListener("click", (e) => {
    const el = e.target.nodeType == 1 ? e.target : e.target.parentElement;
    const s = path(el), m = mut;
    if (!s) return;
    const a = el.closest("a"), q = (T[s] ||= []);
    if (q.push(P.now()) > 3) q.shift();
    const z = [s, +(q[2] - q[0] < 1e3), 0];
    if (!a) return pend.set(z, setTimeout(() => pend.delete(z) && ((z[2] = +(m == mut)), add(z)), 1e3));
    add(z);
    if (typeof a.hostname != "string" || typeof a.pathname != "string") return;
    let h = a.hostname, x = a.pathname.toLowerCase().split(".").pop(), k = www(h) != me ? "out" : "dl", t = k == "out" ? (h = dom(h)).length < 81 && h : DL.includes(x) && x;
    if (t && (out[k + t] || n(out) < 30)) up(out[k + t] ||= [t, k, 0], 2);
  }, { capture: true });
  W.addEventListener("error", (e) => {
    const x = e.error?.name, c = ERRS.includes(x) ? x : "Other";
    let s = "ext";
    try {
      const u = new URL(e.filename), m = u.pathname.match(/^(.*)(\.[mc]?js)$/);
      if (u.origin == L.origin) s = m ? normPath(m[1]) + m[2] : "inline";
    } catch {}
    const key = [c, s, lim(e.lineno), lim(e.colno)];
    if (err[key] || n(err) < 20) up(err[key] ||= [...key, 0], 4);
  });
  const flush = (end) => {
    stop();
    pend.forEach((t, z) => (clearTimeout(t), add(z)));
    pend.clear();
    const qb = end && q && tot < 5e3 ? 1 : 0;
    if (end) q = 0;
    if (off()) return;
    obs.forEach(([o, h]) => o.takeRecords().forEach(h));
    const w = W.innerWidth, V = Object.values, c = V(clk);
    const dw = Math.min(86400, Math.round(ms / 5e3) * 5), cur = [sc, lcp, cls];
    if (!f && !qb && !dw && !c.length && !n(err) && !n(out) && cur.every((x, i) => x == prev[i])) return;
    const body = JSON.stringify({ v: 1, ver: n(err) ? "__V__" : undefined, f, qb, prev, p, r, d: w < 600 ? "s" : w < 1024 ? "m" : "l", sc, dw, lcp, cls, clk: c, err: V(err), out: V(out) });
    prev = cur; ms -= dw * 1e3; f = 0; clk = {}; err = {}; out = {};
    const url = L.origin + "/api/t";
    if (!N.sendBeacon?.(url, body)) fetch(url, { method: "POST", body, keepalive: true, credentials: "omit" });
  };
  W.addEventListener("pagehide", (e) => flush(!e?.persisted));
  W.addEventListener("pageshow", start);
  D.addEventListener("visibilitychange", () => (D.visibilityState == "hidden" ? flush() : start()));
})();
