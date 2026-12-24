import TRACKER from "./tracker.built.js";
import { pathOk, hostOk, domainOf, siteOf, siteAllowed, routeMatch, isProbe, probeKey, readBody, PROBE, ERRS, DL, TAGS } from "./rules.js";
import { dashRoutes } from "./dashboard.js";

const BOT = /bot|crawl|spider|headless|lighthouse|preview|fetch/i;
const EXCLUDE = new Set("XX T1 AT BE BG HR CY CZ DK EE FI FR DE GR HU IE IT LV LT LU MT NL PL PT RO SK SI ES SE IS LI NO GB CH GF GP MQ RE YT MF BL PM AX GI GG JE IM".split(" "));
const BROWSERS = [["Edge", /Edg\w*\/(\d+)/], ["Opera", /OPR\/(\d+)/], ["Firefox", /(?:Firefox|FxiOS)\/(\d+)/], ["Chrome", /(?:Chrome|CriOS)\/(\d+)/], ["Safari", /Version\/(\d+).*Safari/]];
const SYSTEMS = [["iOS", /(?:iPhone|iPad|iPod).*? OS (\d+)/], ["Android", /Android (\d+)/], ["macOS", /Mac OS X/], ["Windows", /Windows/], ["Linux", /Linux/]];

const int = (lo, hi) => (x) => Number.isInteger(x) && x >= lo && x <= hi;
const or = (...f) => (x) => f.some((g) => g(x));
const is = (...v) => (x) => v.includes(x);
const tuple = (...f) => (x) => Array.isArray(x) && x.length == f.length && f.every((g, i) => g(x[i]));
const list = (max, f) => (x) => Array.isArray(x) && x.length <= max && x.every(f);
const step = (s, hi) => (x) => int(0, hi)(x) && x % s == 0;
const count = int(1, 1e4), line = int(0, 1e6), text = (max) => (x) => typeof x == "string" && x.length <= max;
const scriptOk = (x) => x == "ext" || x == "inline" || (typeof x == "string" && pathOk(x.match(/^(.*)\.[mc]?js$/)?.[1]));
const elOk = (x) =>
  typeof x == "string" && x.length <= 120 && x.split(">").length <= 12 && x.split(">").every((s) => (s = s.match(/^([a-z0-9]+)(:nth-child\([1-9]\d{0,2}\))?$/)) && (s[1] == "other" || TAGS.includes(s[1])));
const clkOk = tuple(elOk, count, int(0, 1e4), int(0, 1e4));
const SCHEMA = {
  v: is(1),
  f: is(0, 1),
  qb: is(0, 1),
  p: pathOk,
  r: text(255),
  d: is("s", "m", "l"),
  sc: int(0, 10),
  dw: step(5, 86400),
  lcp: or(is(-1), step(100, 6e4)),
  cls: or(is(-1), step(10, 1e5)),
  clk: list(100, (x) => clkOk(x) && x[2] <= x[1] && x[3] <= x[1]),
  err: list(20, tuple(is(...ERRS, "Other"), scriptOk, line, line, count)),
  out: list(50, or(tuple(text(255), is("out"), count), tuple(is(...DL), is("dl"), count))),
};
const KEYS = Object.keys(SCHEMA);
const previous = tuple(SCHEMA.sc, SCHEMA.lcp, SCHEMA.cls);
export const valid = (b) =>
  !!b && typeof b == "object" && !Array.isArray(b) && Object.keys(b).length == KEYS.length + +Object.hasOwn(b, "prev") + +Object.hasOwn(b, "ver") && KEYS.every((k) => Object.hasOwn(b, k) && SCHEMA[k](b[k])) &&
  (!Object.hasOwn(b, "ver") || text(64)(b.ver)) &&
  (!Object.hasOwn(b, "prev") || (b.f == 0 && previous(b.prev) && b.prev.every((x, i) => x <= [b.sc, b.lcp, b.cls][i])));

const pick = (ua, table) => {
  for (const [name, re] of table) {
    const m = ua.match(re);
    if (m) return !m[1] ? name : m[1].length <= 3 ? `${name} ${m[1]}` : "other";
  }
  return "other";
};
export const cfOf = (req, c = req.headers.get("cf-ipcountry")) => req.cf ?? (c ? { country: c } : undefined);
export const geoBlocked = (cf) => !/^[A-Z]{2}$/.test(cf?.country) || EXCLUDE.has(cf.country);
const optedOut = (h) => h.get("sec-gpc") == "1" || h.get("dnt") == "1" || /(^|;\s*)t=0(;|$)/.test(h.get("cookie") || "");
const versionOf = ({ CF_VERSION_METADATA: m }) => (typeof m?.id == "string" && /^[\w-]{1,64}$/.test(m.id) ? m.id : "");
const empty = (headers) => new Response(null, { status: 204, headers });
const noStore = () => empty({ "Cache-Control": "no-store" });

export async function collect(request, env, cf = cfOf(request), { routes = env.ROUTES } = {}) {
  try {
    const h = request.headers, ua = h.get("user-agent") || "";
    if (env.COLLECT == "off" || optedOut(h) || cf?.verifiedBotCategory || BOT.test(ua) || geoBlocked(cf)) return noStore();
    if (env.LIMITER && !(await env.LIMITER.limit({ key: h.get("cf-connecting-ip") || "" })).success) return noStore();
    const s = await readBody(request, 16384);
    if (s == null) return noStore();
    const b = JSON.parse(s);
    const site = siteOf(request);
    if (!valid(b) || !hostOk(site) || !siteAllowed(site, env.SITES)) return noStore();
    const ok = routeMatch(routes), p = isProbe(b.p) ? await probeKey(b.p.slice(PROBE.length)) : !ok || ok(b.p) ? b.p : "/other", js = (x) => (!ok || x == "ext" || x == "inline" || ok(x) ? x : "other");
    const own = b.r.replace(/^www\./, "") == site;
    const ref = !b.r ? "direct" : own ? "internal" : domainOf(b.r) || "other";
    const w = (blobs, doubles) => env.TELEMETRY?.writeDataPoint({ indexes: [site], blobs, doubles });
    const dims = ["pv", p, b.d, ref, cf.country, pick(ua, BROWSERS), pick(ua, SYSTEMS)];
    const correction = b.prev && b.prev.some((x, i) => x != [b.sc, b.lcp, b.cls][i]) ? 1 : 0;
    w(dims, [b.f, b.sc, b.qb, b.dw, b.lcp, b.cls, b.f && !own ? 1 : 0, ...(b.prev ? [correction] : [])]);
    if (correction) w(dims, [0, b.prev[0], 0, 0, b.prev[1], b.prev[2], 0, -1]);
    for (const [el, clicks, rage, dead] of b.clk) w(["clk", p, el], [clicks, rage, dead]);
    const served = versionOf(env), version = served && b.ver != served ? "older" : served;
    for (const [cls, script, ln, col, n] of b.err) w(["err", p, cls, js(script), version], [ln, col, n]);
    for (const [target, kind, n] of b.out) {
      const t = kind == "dl" ? target : domainOf(target);
      if (t) w(["out", p, kind, t], [n]);
    }
  } catch {}
  return noStore();
}

export const trackerResponse = (cf, env) =>
  new Response(env.COLLECT == "off" || geoBlocked(cf) ? "//" : TRACKER.replace("__V__", versionOf(env)), { headers: { "Content-Type": "application/javascript", "Cache-Control": "no-store" } });

const notFound = () => new Response("Not found", { status: 404 });
const optOut = () => empty({ "Set-Cookie": "t=0; Max-Age=34214400; SameSite=Lax; Path=/", "Cache-Control": "no-store" });

export const routes = {
  "GET /api/t.js": (req, env) => trackerResponse(cfOf(req), env),
  "POST /api/t": (req, env, ctx, opts) => collect(req, env, cfOf(req), opts),
  "GET /api/t": (req) => (new URL(req.url).searchParams.get("optout") == "1" ? optOut() : notFound()),
  ...dashRoutes,
};

export const handle = (request, env, ctx, opts) => (routes[`${request.method} ${new URL(request.url).pathname}`] || notFound)(request, env, ctx, opts);
