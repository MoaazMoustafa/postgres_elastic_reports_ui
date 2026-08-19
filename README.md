# Reports sandbox

A browser workspace for the dynamic-reports API in
[postgres_elastic](https://github.com/MoaazMoustafa/postgres_elastic_sync_service):
write an Elasticsearch query, run it, see the results rendered, and save it as a
named report that can be run later by name with typed parameters.

React + Vite + TypeScript, Tailwind v4, TanStack Query, CodeMirror 6.
Deliberately a **separate repo** — it has its own toolchain and release cycle,
and nothing about it belongs in the API's Docker image.

```
┌───────────────────────────────────────────────────────────────┐
│  Reports sandbox              ● API healthy                    │
├──────────────┬────────────────────────────────────────────────┤
│ + New query  │  stock-by-category   description                │
│              │  ┌──────────────────────────────────────────┐   │
│ price-band   │  │ 1  {                                     │   │
│ stock-by-cat │  │ 2    "size": 0,                          │   │
│              │  │ 3    "aggs": { … }          ← CodeMirror │   │
│              │  └──────────────────────────────────────────┘   │
│              │  [Run] [Save changes] [Save as new…]  250 B/32K │
│              ├────────────────────────────────────────────────┤
│              │  4 ms · 12 hits · GET /reports/:name            │
│              │  by_category   4 buckets                       │
│              │    electronics  4   avg_price 921.87           │
└──────────────┴────────────────────────────────────────────────┘
```

## Running it

The backend must be up first:

```bash
cd ../postgres_elastic
docker compose up -d
curl -X POST localhost:3000/products/seed   # 12 sample products
```

Then:

```bash
nvm use 22
npm install
npm run dev          # http://localhost:5173
```

## Why there is a proxy, and what breaks without it

The API does not enable CORS — `apps/api/src/main.ts` has no
`app.enableCors()` call. A page served from `localhost:5173` calling
`localhost:3000` is cross-origin, and the browser blocks it.

Rather than change the backend, `vite.config.ts` proxies `/api` to
`http://localhost:3000`. The browser only ever talks to the dev server, so every
request is same-origin; the forwarding happens server-side, where the
same-origin policy does not apply. All client code calls `/api/reports/…`.

**This covers `npm run dev` only.** `npm run preview`, or serving `dist/`
from anywhere, is a different origin again. Two ways out:

- One line in the backend, in `apps/api/src/main.ts` before `app.listen()`:
  ```ts
  app.enableCors({ origin: ['http://localhost:4173'] })
  ```
- Or put a reverse proxy in front of both so they share an origin.

Point the dev proxy somewhere else with `VITE_API_TARGET` (see `.env.example`);
it is read when the dev server starts, so restart after changing it.

## Preview vs run — the one decision worth knowing about

"Run" calls one of two endpoints, chosen by whether the editor is dirty:

| Situation | Endpoint | Parameters |
|---|---|---|
| Saved report, unmodified | `GET /reports/:name?min=100` | Query-string text, typed server-side by `resolveParameters()` |
| Unsaved or edited query | `POST /reports/preview` | A JSON object of already-typed values, passed straight through |

The badge next to the timing in the results bar says which one ran.

This is not an implementation detail to paper over. An unmodified saved report
goes through the same URL an external caller would use, so the run exercises the
server's own parameter handling — required checks, declared defaults, rejection
of unknown names. Preview has no stored declaration to check against, so
`src/lib/params.ts` types the values in the browser instead, mirroring the
server's `coerce()`. Sending everything through preview would be simpler and
would quietly test a different code path from the one real callers hit.

## Guardrails

Saving a query and running it later is a stored-`eval` feature, and the backend
treats it as one: `validateReportQuery()` rejects `script`, `script_fields`,
`runtime_mappings`, `index`, and caps sizes, aggregation counts, nesting depth
and payload bytes — on save *and* again immediately before every execution.

`src/lib/guardrails.ts` is a copy of those rules that runs in the editor, so a
violation gets a squiggle on the offending line instead of a round trip. It is
**UX, not security**: the server is the authority, it re-checks everything, and
it catches rows written straight into Postgres that never passed through the API
at all. If the two drift apart, the cost is a confusing message, never a hole.

Server rejections are rendered verbatim, JSON path included:

```
400 Bad Request
Invalid report query at "aggs.by_category.terms.size":
aggregation "size" may not exceed 1000
```

## Layout

```
src/
  api/        types, fetch client (ApiError), TanStack Query hooks
  lib/        guardrail mirror, position-tracking JSON parser, param typing
  components/ editor, parameter panels, results, aggregation renderer
  pages/      Sandbox — the single working page
```

`src/lib/json-positions.ts` exists because `JSON.parse` discards offsets, and a
guardrail violation you cannot point at in the editor is not much of a warning.

Routes: `/` is a blank sandbox, `/r/:name` loads a saved report — so a report is
a URL you can send someone.

## Notes

- Results surface `timedOut` and `terminatedEarly` as amber badges. The backend
  applies `timeout: 5s` and `terminate_after`, and Elasticsearch honours both by
  returning *partial* results rather than failing — a truncated report otherwise
  looks exactly like a complete one.
- Aggregations render by structure, not by a list of known types: a node with
  `buckets` becomes a table, a node with a scalar `value` becomes a stat, and
  anything else falls back to formatted JSON.
- There is no authentication, here or in the API. Both assume a local machine.
