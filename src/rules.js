
const SEG = /^(?!.*\d{5}|.*[0-9a-f]{8}|.*\d\D+\d\D+\d|[^-]{21,}$)[a-z0-9][a-z0-9-]{0,39}$|^:(x|long)$/;
export const normPath = (p) => {
  const s = "/" + p.split("/").filter(Boolean).slice(0, 8).map((x) => (/[A-Z]/.test(x.slice(1)) || !SEG.test((x = x.toLowerCase())) ? ":x" : x)).join("/");
  return s.length > 200 ? "/:long" : s;
};
export const pathOk = (x) => typeof x == "string" && x.length <= 200 && normPath(x) == x;

export const PROBE = "/edgeglint-probe/";
export const isProbe = (p) => /^\/edgeglint-probe\/[a-z0-9]{6,32}$/.test(p);
export const probeKey = async (token) => PROBE + [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(token)))].map((b) => b.toString(16).padStart(2, "0")).join("").slice(0, 12);
export const readBody = async (request, max) => {
  let s = "", size = 0;
  const dec = new TextDecoder();
  for await (const c of request.body || []) {
    if ((size += c.byteLength) > max) return null;
    s += dec.decode(c, { stream: true });
  }
  return s + dec.decode();
};
export const routeMatch = (routes) => {
  const l = (typeof routes == "string" ? routes.split(",") : routes || []).map((r) => r.trim()).filter(Boolean);
  return l.length ? (p) => l.some((r) => (r.endsWith("/*") ? p.startsWith(r.slice(0, -1)) : p == r)) : null;
};

export const hostOk = (h) => /^(?=.{1,80}$)((?!\d+\.)[a-z0-9]([a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,24}$/.test(h);
const SLD = /* @__PURE__ */ "co com net org gov edu ac or ne go sch nhs police ltd plc me biz info".split(" ");
export const regDomain = (h) => {
  const l = h.split("."), n = l.length > 2 && SLD.includes(l.at(-2)) && l.at(-1).length == 2 ? 3 : 2;
  return l.slice(-n).join(".").replace(/^www\.(?=.+\..)/, "");
};
export const domainOf = (h) => {
  const d = hostOk(h) ? regDomain(h) : "";
  return d.split(".").every((x) => SEG.test(x)) ? d : "";
};
export const siteOf = (request) => (request.headers.get("host") || new URL(request.url).host).toLowerCase().replace(/^www\./, "");
export const siteAllowed = (site, sites) => !sites || sites.split(",").map((s) => s.trim().toLowerCase()).includes(site);

export const ERRS = /* @__PURE__ */ "Error TypeError ReferenceError SyntaxError RangeError URIError EvalError AggregateError DOMException AbortError NetworkError SecurityError NotAllowedError QuotaExceededError InvalidStateError TimeoutError ChunkLoadError".split(" ");
export const DL = /* @__PURE__ */ "pdf zip csv xlsx docx apk dmg exe mp4 mp3".split(" ");
export const TAGS = /* @__PURE__ */ "a abbr article aside audio b blockquote body br button canvas code dd details dialog div dl dt em fieldset figcaption figure footer form h1 h2 h3 h4 h5 h6 header hr i iframe img input label legend li main nav ol option p picture pre section select small span strong summary svg table tbody td textarea tfoot th thead tr ul video".split(" ");
