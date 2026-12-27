# Join to Cloudflare

Date: 2026-12-24. Type: system. Status: accepted (#60). Steps 1 to 3 are live. Step 4 is version 0.3.0; a site gets it when it installs that version.

Design: [[one-page/cloudflare-join]]. Current behaviour: [[privacy-solution]], `docs/data-flow.md`.

## Need

When a page goes wrong, the operator must see in one place whether it broke in the browser or on the server, and in which release. Before this, edgeglint showed the browser only. It also counted page views, LCP and CLS that Cloudflare Web Analytics counts on the same page.

## What the sources allow (Cloudflare docs, read 2026-12-24)

- The SQL API reads one dataset for each statement and has no joins or unions ([limits](https://developers.cloudflare.com/analytics/sql-api/limits/), [reference](https://developers.cloudflare.com/analytics/sql-api/sql-reference/)). The dashboard Worker must merge two answers.
- The Workers SQL binding that the dashboard uses can query `events.httpRequests`; Cloudflare's own binding example counts it by `edgeResponseStatus` ([binding](https://developers.cloudflare.com/analytics/sql-api/workers-binding/)). It is sampled, and the API applies the weights.
- A request that matches a static asset does not invoke the Worker, unless `run_worker_first` covers it ([static assets](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/)). Such a page view has no Worker log and no Worker trace. This is why the join uses HTTP analytics, not Worker traces.
- `CF_VERSION_METADATA` gives a Worker its version `id` ([binding](https://developers.cloudflare.com/workers/runtime-apis/bindings/version-metadata/)). Workers Logs call it `$workers.scriptVersion.id`; Workers traces call it `cloudflare.script_version.id`. No equivalent was found in the Pages bindings page.
- Web Analytics gives page views, visits, LCP, INP and CLS, by path, referrer, country, browser, system and device ([metrics](https://developers.cloudflare.com/web-analytics/data-metrics/high-level-metrics/), [dimensions](https://developers.cloudflare.com/web-analytics/data-metrics/dimensions/)). It keeps full data for 7 days, then about 10%, for six months ([FAQ](https://developers.cloudflare.com/web-analytics/faq/)).

## The join

Keys: site host, path and UTC day. The version is a column on browser errors; HTTP analytics is not known to have one.

A day, not an hour: a beacon is sent when the visitor leaves, which can be long after the request.

Which HTTP paths appear. Each path goes through `normPath` first.

- A path in `ROUTES` appears with its 4xx and 5xx counts, beside its browser numbers.
- A path outside `ROUTES`, such as `/api/contact`, appears only when it returned a 5xx. It has no browser numbers, and its 4xx shows as unknown (`-`), not 0.
- All other paths are dropped, not merged into `/other`. HTTP analytics includes scanner requests and assets, and one `/other` row would hide the real failures.

`ROUTES` does not change and stays the list of public pages. The limit of this rule: a 4xx on an API route, such as a wrong 429, does not show here.

The HTTP queries keep only `requestSource = 'eyeball'`, the requests of end users. The SQL API pages do not name this column; it was proven live on 2026-12-24. Without it, Cloudflare also counts the requests that a Worker makes itself: each miss of its own cache is a 504 on the cache key URL ([Cache API](https://developers.cloudflare.com/workers/runtime-apis/cache/)). On 2026-12-24 that showed 77 false 5xx for the dashboard route in two days, while Workers Logs had none.

The binding covers the whole account. The query must filter on the site's host with and without `www.`, because the request host is raw and the stored site has no `www.`. The dashboard checks the requested site against `SITES` before it runs this query. Without `SITES`, it accepts only the host of the request.

The dashboard sums the days of the selected range for each path; the detail of a path gives the days with failures and the versions. The queries read 4xx and 5xx separately, and filter 4xx paths before their 1000-row limit. HTTP data goes back at most 31 days, the figure that the GraphQL limits page gives. A day without HTTP data is unknown, not 0. Without `ROUTES` there are no server numbers. The 4xx query holds each page route as a parameter and skips script routes, which never match a page path, so a very long route list can make it fail; the 5xx numbers then stay, and the table gives the error.

The columns count different things and must not be divided by each other: HTTP requests include bots and clients without JavaScript; measured pages exclude refused countries, GPC, DNT and opt-out.

## Fields

| Field today | After | Reason |
| --- | --- | --- |
| scroll, dwell, quick exit | keep | Web Analytics has none of them |
| clicks, outbound links, downloads | keep | same |
| browser errors | keep, add version in `err` blob5 | same |
| first-flush count | keep, shown as "measured pages" | denominator for scroll and dwell; not a page-view total |
| LCP, CLS | stop | Web Analytics |
| referrer, visit flag | stop | Web Analytics |
| country, browser, OS | stop storing | Web Analytics; still read in memory for the country and bot gates |
| width group | stop | Web Analytics has device type, which is near but not the same |

Stopped slots are not reused, so rows from the last three months still read correctly. Stopped blobs stay empty. The correction weight in double8 must keep its place, so stopped doubles hold a constant: -1 for LCP and CLS, which already means unknown, and 0 for the visit flag. After a return to 0.2.0 its averages then skip these rows. Queries for the stopped fields go away in the same release.

The beacon schema becomes version 2 and `prev` holds scroll only. The collector accepts version 1 as well, so a tab opened before the release is not lost.

## Version on errors

The Worker puts its version id in the tracker that it serves. The beacon returns it in an optional field, so a tab opened before this release is still accepted; it counts as `older`. The collector stores its own id when the two match, and `older` when they do not. A value from the browser is never stored: it could carry an identifier.

The `CF_VERSION_METADATA` binding turns this on. Add it only where the site's own Worker runs edgeglint. A standalone collector would report the collector's version, not the site's, so it stays without the binding and the slot stays empty.

## Privacy limits

- No Ray ID, trace ID, request ID or visitor identifier. An invocation log can hold the client IP, so a shared ID would connect a page visit to a person.
- Path, day and version can still single out a visit on a quiet site. Do not claim otherwise.
- All gates stay: countries, GPC, DNT, opt-out, allowlists.
- Fewer fields leave edgeglint, but Web Analytics has its own rules. Its documents offer an option that excludes EU, UK and Swiss visitors. The pages read do not mention GPC or DNT. The privacy notice must describe both tools.

## What we lose

- A site without Web Analytics loses page views, referrers, countries and web vitals. This is a breaking release: 0.3.0, with the reason in the README. Such a site can stay on the release before it.
- Cloudflare's CLS covers Chromium browsers only.
- Web Analytics does not run where a content policy blocks its script. edgeglint's measured pages is then the only count.
- Two dashboards: Web Analytics numbers are not copied into edgeglint.

## Build order

1. Probe: extend the dashboard's SQL probe to read `events.httpRequests` by host, path and status. Pass: rows for a static page and for an API route. Passed on 2026-12-24 on dataxad.com: the column is `clientRequestPath`. Path, day and status over 7 days filled the 1000-row limit, so step 3 must filter paths in SQL before the limit. Unknown: other plans and how far back the SQL API reads. Cloudflare states at least 31 days for the same data in [GraphQL](https://developers.cloudflare.com/analytics/graphql-api/limits/); the dashboard also offers 90. A period that the source does not hold must show as unavailable, not as 0.
2. Version on browser errors.
3. The joined table, only if 1 passes. If 1 fails, stop and decide again.
4. Drop the fields, last, after Web Analytics is confirmed on for each site and its notice is published. Both were confirmed on 2026-12-25 for the two sites that run edgeglint. Shorten the edgeglint part of each notice after the site has the new version, not before.

Undo: vendor the previous edgeglint version again. Steps 1 to 3 only add; step 4 leaves a gap in the stopped fields for the time it was live.

## Left out

Worker traces and logs in edgeglint, monitors, alerts, an API token, INP, a copy of Web Analytics numbers, and any setting to choose fields. Traces are open beta, off by default and kept 7 days. For a Worker route, filter Cloudflare's own view by path and version.

## Prior art

- [OpenTelemetry's browser guide](https://opentelemetry.io/docs/languages/js/getting-started/browser/) joins the halves with a trace ID for each request, written into the HTML; it calls browser instrumentation experimental. Skip: see Privacy limits, and a static page has no request-time HTML to write it into.
- [Cloudflare's version skew page](https://developers.cloudflare.com/workers/versions-and-deployments/version-skew/) says a page can stay open after a newer version starts to serve. This is why the collector compares versions.

Decision: reuse Cloudflare's HTTP analytics and Web Analytics; build only the merge and the version check.
