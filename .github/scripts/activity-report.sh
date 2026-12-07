#!/usr/bin/env bash
# Builds a read-only activity report for one Tradopus environment and writes it as Markdown
# to $GITHUB_STEP_SUMMARY (the run's summary page). Reads only; changes nothing.
#
# Env: ENV_NAME (dev|production), WORKER (Cloudflare worker name), DAYS (1-7), SHOW_EMAILS (true|false),
#      CF_TOKEN, CF_ACCOUNT, SB_TOKEN, SB_REF
set -uo pipefail

FINAL="${GITHUB_STEP_SUMMARY:-/dev/stdout}"
OUT=$(mktemp)   # details go here first; finish() writes the headline on top, then these
VISITORS="n/a"; VIEWS="n/a"
DAYS="${DAYS:-3}"
say() { printf '%s\n' "$*" >> "$OUT"; }

REF="${SB_REF%/}"; REF="${REF##*/}"; REF="${REF%%.*}"
NOW_S=$(date -u +%s)
SINCE_ISO=$(date -u -d "@$((NOW_S - DAYS*86400))" +%Y-%m-%dT%H:%M:%SZ)
NOW_ISO=$(date -u -d "@$NOW_S" +%Y-%m-%dT%H:%M:%SZ)

if [ "${SHOW_EMAILS:-false}" = "true" ]; then
  EMAIL="email"
else
  EMAIL="left(email,2)||'***@'||split_part(email,'@',2)"
fi

sql() {
  jq -n --arg q "$1" '{query:$q}' |
    curl -sS -X POST "https://api.supabase.com/v1/projects/$REF/database/query" \
      -H "Authorization: Bearer $SB_TOKEN" -H "Content-Type: application/json" --data @-
}
cfapi() { curl -sS -H "Authorization: Bearer $CF_TOKEN" "$@"; }
logs() {
  cfapi -X POST "https://api.cloudflare.com/client/v4/accounts/$CF_ACCOUNT/workers/observability/telemetry/query" \
    -H "Content-Type: application/json" --data "$1"
}
# Print a JSON array of objects as a Markdown table, columns in the order given.
table() {
  local cols="$1"
  jq -r --arg cols "$cols" '
    ($cols | split(",")) as $c
    | if (type != "array") then "_Could not read: \(tostring | .[0:300])_"
      elif length == 0 then "_None._"
      else ("| " + ($c | join(" | ")) + " |"),
           ("|" + ($c | map("---") | join("|")) + "|"),
           (.[] | . as $r | "| " + ($c | map(($r[.] // "") | tostring | gsub("\\|"; "/")) | join(" | ")) + " |")
      end'
}

finish() {
  local head
  head=$(sql "select (select count(*) from auth.users where created_at > now() - interval '${DAYS} days') as new_accounts,
                     (select count(*) from auth.users where last_sign_in_at > now() - interval '${DAYS} days') as signed_in,
                     (select count(*) from auth.users) as total_accounts,
                     (select count(distinct user_id) from public.trades) as with_data")
  local logins
  logins=$(jq '[.[]? | select(.action == "login")] | length' <<< "${EVENTS:-[]}" 2>/dev/null || echo 0)
  {
    echo "# ${ENV_NAME}: last ${DAYS} day(s)"
    echo "_Generated ${NOW_ISO} (times are UTC)._"
    echo ""
    jq -r --arg v "$VISITORS" --arg pv "$VIEWS" --arg l "$logins" '.[0] as $h |
      "| What | Count |", "|---|---|",
      "| Visitors (people, approx.) | \($v) |",
      "| Page views by people | \($pv) |",
      "| New accounts | \($h.new_accounts) |",
      "| Accounts that signed in | \($h.signed_in) |",
      "| Login events (last 24h) | \($l) |",
      "| Accounts with dashboard data (trades imported) | \($h.with_data) of \($h.total_accounts) |"' <<< "$head" 2>/dev/null || echo "_Could not build the headline._"
    echo ""
    cat "$OUT"
  } >> "$FINAL"
}

# ---------------------------------------------------------------- Accounts
say "## Accounts"
sql "select (select count(*) from auth.users) as users,
            (select count(*) from auth.users where email_confirmed_at is not null) as confirmed,
            (select count(*) from auth.users where created_at > now() - interval '${DAYS} days') as new_in_period,
            (select count(*) from public.trades) as trades" | table "users,confirmed,new_in_period,trades" >> "$OUT"
say ""
say "### All users (newest first)"
sql "select ${EMAIL} as email, coalesce(raw_app_meta_data->>'provider','email') as provider,
            to_char(created_at,'YYYY-MM-DD HH24:MI') as created,
            case when email_confirmed_at is null then 'no' else 'yes' end as confirmed,
            coalesce(to_char(last_sign_in_at,'YYYY-MM-DD HH24:MI'),'never') as last_sign_in,
            (select count(*) from public.trades t where t.user_id = u.id) as trades,
            case when exists (select 1 from public.trades t where t.user_id = u.id) then 'yes' else 'no' end as dashboard_ready
     from auth.users u order by created_at desc limit 200" |
  table "email,provider,created,confirmed,last_sign_in,trades,dashboard_ready" >> "$OUT"
say ""
say "### Sign-up and sign-in events"
EVENTS=$(sql "select to_char(created_at,'YYYY-MM-DD HH24:MI') as time, payload->>'action' as action,
            payload->>'actor_username' as user, coalesce(payload->'traits'->>'provider','') as provider, '' as result
     from auth.audit_log_entries
     where created_at > now() - interval '${DAYS} days'
     order by created_at desc limit 200")
if [ "$(jq 'if type == "array" then length else 0 end' <<< "$EVENTS")" = "0" ]; then
  # Newer projects keep auth events in the logs service (free plan: about the last 24 hours only).
  EVENTS=$(curl -sS -G "https://api.supabase.com/v1/projects/$REF/analytics/endpoints/logs" \
      -H "Authorization: Bearer $SB_TOKEN" \
      --data-urlencode "sql=select substring(toString(timestamp),1,16) as time, source, event_message as m, toJSONString(log_attributes) as attrs, log_attributes['method'] as method, log_attributes['path'] as path, log_attributes['status'] as status, log_attributes['error_code'] as error_code from logs where source in ('auth_logs','auth_audit_logs') order by timestamp desc limit 300" \
      --data-urlencode "iso_timestamp_start=$(date -u -d "@$((NOW_S - 86400 + 60))" +%Y-%m-%dT%H:%M:%SZ)" --data-urlencode "iso_timestamp_end=$NOW_ISO" |
    jq 'if (.result | type) != "array" then {error: (tostring | .[0:300])} else
        [ .result[]
          | ((.m | fromjson? // {}) + (.attrs | fromjson? // {})) as $j
          | if .source == "auth_audit_logs" then
              {time, action: ($j["auth_audit_event.action"] // $j.action // "audit event"), user: ($j["auth_audit_event.actor_username"] // $j.actor_username // ""),
               provider: ($j["auth_audit_event.traits.provider"] // $j["auth_audit_event.traits"] // "" | if type == "string" then . else tostring end), result: ""}
            else
              select((.path // "") | test("^/(health|settings|user)?$") | not)
              | {time, action: "\(.method // "") \(.path // "")", user: "", provider: "", result: "\(.status // "")\(if (.error_code // "") != "" then " (" + .error_code + ")" else "" end)"}
            end ] end')
  say "_From the auth log, last 24 hours (the free plan keeps about one day)._"
fi
if [ "${SHOW_EMAILS:-false}" != "true" ]; then
  EVENTS=$(jq 'if type == "array" then map(.user |= (if test("@") then .[0:2] + "***@" + (split("@")[1]) else . end)) else . end' <<< "$EVENTS")
fi
table "time,action,user,provider,result" <<< "$EVENTS" >> "$OUT"
say ""

# ---------------------------------------------------------------- Traffic
say "## Traffic"
say "### Requests per day (everything, bots included)"
jq -n --arg a "$CF_ACCOUNT" --arg s "$SINCE_ISO" --arg e "$NOW_ISO" --arg w "$WORKER" '{
  query: "query($a:String!,$s:Time!,$e:Time!,$w:String!){viewer{accounts(filter:{accountTag:$a}){workersInvocationsAdaptive(limit:100,orderBy:[date_ASC],filter:{datetime_geq:$s,datetime_leq:$e,scriptName:$w}){sum{requests errors} dimensions{date}}}}}",
  variables: {a:$a, s:$s, e:$e, w:$w}}' |
  cfapi -X POST https://api.cloudflare.com/client/v4/graphql -H "Content-Type: application/json" --data @- |
  jq '[.data.viewer.accounts[0].workersInvocationsAdaptive[]? | {date: .dimensions.date, requests: .sum.requests, errors: .sum.errors}]
      | if length == 0 then [] else . end' | table "date,requests,errors" >> "$OUT"
say ""

TO=$((NOW_S * 1000)); FROM=$(((NOW_S - DAYS*86400) * 1000))
RAW=$(logs "$(jq -n --argjson f $FROM --argjson t $TO --arg w "$WORKER" '{
  queryId: "activity-report", view: "calculations", limit: 2000,
  timeframe: {from: $f, to: $t},
  parameters: {
    datasets: ["cloudflare-workers"],
    filters: [{key: "$metadata.service", operation: "eq", type: "string", value: $w}],
    calculations: [{operator: "count"}],
    groupBys: [
      {type: "string", value: "$workers.event.request.url"},
      {type: "string", value: "$workers.event.request.headers.user-agent"},
      {type: "string", value: "$workers.event.request.cf.country"},
      {type: "string", value: "$workers.event.request.cf.city"},
      {type: "number", value: "$workers.event.response.status"}],
    orderBy: {value: "count", order: "desc"}, limit: 2000}}')")

# One row per (url, user agent, country, city, status), tagged person / bot / probe.
ROWS=$(jq '
  [ .result.calculations[0].aggregates[]?
    | (.groups | map({(.key): .value}) | add) as $g
    | {
        count: .count,
        url: ($g["$workers.event.request.url"] // ""),
        ua: ($g["$workers.event.request.headers.user-agent"] // ""),
        country: ($g["$workers.event.request.cf.country"] // "?"),
        city: ($g["$workers.event.request.cf.city"] // "?"),
        status: ($g["$workers.event.response.status"] // "")
      }
    | .path = (.url | sub("^https?://[^/]+"; "") | sub("\\?.*$"; ""))
    | .browser = (
        if (.ua | test("Edg/")) then "Edge"
        elif (.ua | test("Brave")) then "Brave"
        elif (.ua | test("Firefox/")) then "Firefox"
        elif (.ua | test("Chrome/")) then "Chrome"
        elif (.ua | test("Safari/")) then "Safari"
        else "other" end)
      + (if (.ua | test("iPhone|Android|Mobile")) then " (mobile)" else "" end)
    | .app = (.path | test("^/$|^/(login|welcome|reset-password|dashboard|trades|import|playbooks|reports|risk|settings)(/[^.]*)?$|^/auth/|^/_next/static/(chunks|media|css)/[^/]+\\.(js|css|woff2?)$|^/(icon\\.svg|apple-icon\\.png|favicon\\.ico|manifest\\.webmanifest|robots\\.txt|sitemap\\.xml)$"))
    | .page = (.app and (.path | test("^/_next/|^/auth/|\\.[a-z0-9]+$") | not))
    | .kind = (
        if (.app | not) then "probe"
        elif (.ua == "" or (.ua | test("bot|crawl|spider|scan|audit|python|curl|wget|go-http|^node|httpx|aiohttp|axios|okhttp|java|libwww|headless|claude|gpt|openai|security|leakix|siteradar|scraper|zgrab|nuclei|preview|monitor|whatsapp|networkingextension|^http"; "i"))) then "bot"
        elif (.ua | test("Chrome/|Safari/|Firefox/") | not) then "bot"
        else "person" end)
  ]' <<< "$RAW" 2>/dev/null)

if [ -z "$ROWS" ] || [ "$ROWS" = "[]" ]; then
  say "_No request logs found for ${WORKER} (Workers Logs keep about 3 days)._"
  say ""
  say "<details><summary>Raw answer</summary>"; say ""; say '```'; head -c 1500 <<< "$RAW" >> "$OUT"; say ""; say '```'; say "</details>"
  finish; exit 0
fi

VISITORS=$(jq '[.[] | select(.kind == "person") | [.country, .city, .browser]] | unique | length' <<< "$ROWS")
VIEWS=$(jq '[.[] | select(.kind == "person" and .page) | .count] | add // 0' <<< "$ROWS")
jq -r '
  def n(k): [.[] | select(.kind == k) | .count] | add // 0;
  "Logged requests: **\([.[].count] | add)**. People: **\(n("person"))**, bots and crawlers: **\(n("bot"))**, attacks/probes: **\(n("probe"))**."
' <<< "$ROWS" >> "$OUT"
say ""
say "_\"People\" means a normal browser that is not a known bot. Page loads include the page itself and its in-app navigations._"
say ""

say "### Pages people opened"
jq '[ .[] | select(.kind == "person") | select(.path | test("\\.(svg|png|ico|webmanifest|txt|xml|js|css|woff2?)$") | not) ]
    | group_by(.path) | map({page: .[0].path, loads: (map(.count) | add)}) | sort_by(-.loads) | .[0:30]' <<< "$ROWS" |
  table "page,loads" >> "$OUT"
say ""

say "### Visitors (people) by place and browser"
jq '[ .[] | select(.kind == "person") ]
    | group_by([.country, .city, .browser]) | map({country: .[0].country, city: .[0].city, browser: .[0].browser,
        loads: (map(.count) | add), pages: ([.[].path] | unique | map(select(test("\\.(svg|png|ico|webmanifest|txt|xml|js|css|woff2?)$") | not)) | join(", "))})
    | sort_by(-.loads) | .[0:40]' <<< "$ROWS" | table "country,city,browser,loads,pages" >> "$OUT"
say ""

say "### Top bots and crawlers"
jq '[ .[] | select(.kind != "person") ] | group_by(.ua)
    | map({agent: (.[0].ua | if . == "" then "(none)" else .[0:90] end), requests: (map(.count) | add)})
    | sort_by(-.requests) | .[0:15]' <<< "$ROWS" | table "agent,requests" >> "$OUT"
say ""

say "### Probes (requests for pages Tradopus does not have, often hunting for secrets or WordPress)"
jq -r '[ .[] | select(.kind == "probe") ] as $p
  | "Total: **\([$p[].count] | add // 0)**. Got 404: \([$p[] | select(.status == 404) | .count] | add // 0). Redirected to login: \([$p[] | select(.status == 307 or .status == 308) | .count] | add // 0). Got 200: \([$p[] | select(.status == 200) | .count] | add // 0)."' <<< "$ROWS" >> "$OUT"
say ""
say "Probes that did not get 404 or a redirect (check these):"
jq '[ .[] | select(.kind == "probe" and .status != 404 and .status != 307 and .status != 308) ]
    | group_by([.path, .status]) | map({path: .[0].path[0:80], status: .[0].status, count: (map(.count) | add)}) | sort_by(-.count) | .[0:20]' <<< "$ROWS" |
  table "path,status,count" >> "$OUT"
say ""
finish
