import GrowthOverview from "./GrowthOverview";
import React, { useCallback, useEffect, useState } from "react";
import { ArrowLeft, ArrowUpRight, ChevronLeft, ChevronRight, RefreshCw, Search, UserRound, X } from "lucide-react";
import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { adminRoutes } from "../../apiConfig";
import "./behaviour.css";

const groups = [
  ["Audience", [["growth", "Growth overview"], ["overview", "Traffic overview"], ["visitors", "Visitors"], ["activity", "Recent activity"], ["sessions", "Sessions"], ["recordings", "Session recordings"]]],
  ["Acquisition", [["sources", "Traffic sources"], ["geography", "Geography"], ["devices", "Devices"], ["pages", "Page visits"]]],
  ["Behaviour", [["clicks", "Clicks"], ["scroll", "Scroll depth"], ["engagement", "Engagement"], ["interests", "Feature interests"]]],
  ["Growth", [["downloads", "Downloads"], ["registrations", "Registrations"], ["funnels", "Conversion funnel"], ["retention", "Retention"], ["subscriptions", "Subscriptions"], ["errors", "Errors"]]],
];
const number = (value) => new Intl.NumberFormat("en-IN", { maximumFractionDigits: 1 }).format(value);
const pageName = (path) => ({ "/": "Home page", "/pricing": "Pricing", "/get-kukunotes": "Download options", "/android": "Android app", "/windows": "Windows app", "/chrome-extension": "Chrome extension", "/contact": "Contact page", "/about": "About KukuNotes", "/platform": "Web app" }[path] || path);
const date = (value) => {
  const parsed = new Date(/[Z+]\d*$/.test(value) ? value : `${String(value).replace(" ", "T")}Z`);
  return Number.isNaN(parsed.getTime()) ? "Not recorded" : new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(parsed);
};
function format(value, type) {
  if (value === null || value === undefined || value === "" || value === "Unknown") return "Not recorded";
  if (type === "date") return date(value);
  if (type === "seconds") { const seconds = Math.round(Number(value)); return seconds < 60 ? `${seconds}s` : `${Math.floor(seconds / 60)}m ${seconds % 60}s`; }
  if (type === "percent") return `${number(value)}%`;
  if (type === "number") return number(value);
  return value;
}

function ReportChart({ data, section }) {
  if (!data?.rows?.length || ["visitors", "profile", "sessions", "activity", "journey", "recordings"].includes(section)) return null;
  const rows = data.rows.filter((row) => row.label !== "Selected period").slice(0, 30);
  const numeric = data.columns.filter((col) => col.format === "number" || col.format === "seconds" || col.format === "percent");
  const metric = section === "overview" ? "visitors" : section === "retention" ? "day7" : numeric[0]?.key;
  if (!metric || !rows.length) return null;
  const isDaily = section === "overview" || section === "retention";
  return <div className="behaviourChart" aria-label={`${data.title} chart`}>
    <ResponsiveContainer width="100%" height={250}>
      {isDaily ? <AreaChart data={rows}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--line)" /><XAxis dataKey="label" tick={{ fill: "var(--text-soft)", fontSize: 11 }} /><YAxis allowDecimals={false} tick={{ fill: "var(--text-soft)", fontSize: 11 }} /><Tooltip /><Area type="monotone" dataKey={metric} name={section === "retention" ? "Day 7 return %" : "Daily visitors"} stroke="var(--sage)" fill="var(--sage-soft)" strokeWidth={2} /></AreaChart>
        : <BarChart data={rows} barSize={30}><CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--line)" /><XAxis dataKey="label" tickFormatter={(value) => String(value).length > 18 ? `${String(value).slice(0, 17)}…` : value} tick={{ fill: "var(--text-soft)", fontSize: 11 }} /><YAxis allowDecimals={false} tick={{ fill: "var(--text-soft)", fontSize: 11 }} /><Tooltip /><Bar dataKey={metric} name={numeric.find((col) => col.key === metric)?.label} fill="var(--sage)" radius={[4, 4, 0, 0]} /></BarChart>}
    </ResponsiveContainer>
  </div>;
}

function AudienceSummary({ data, go }) {
  const totals = data.rows.find((row) => row.label === "Selected period");
  if (!totals) return null;
  return <>
    <dl className="behaviourSummary">
      {[["visitors", "Visitor identities", "visitors"], ["sessions", "Sessions", "sessions"], ["pageviews", "Page visits", "pages"], ["downloads", "Download clicks", "downloads"], ["registrations", "Registrations", "registrations"], ["subscriptions", "Activations", "subscriptions"]].map(([key, label, target]) => <div key={key}><dt>{label}</dt><dd><button type="button" onClick={() => go(target)}>{number(totals[key] || 0)}<ArrowUpRight size={14} /></button></dd></div>)}
    </dl>
    <div className="behaviourInsight">
      <strong>What to look at next</strong>
      <p>{totals.downloads > 0 ? `${number(totals.downloads)} download clicks show product interest. Open Visitors to follow the paths behind those clicks; installations are not confirmed by this signal.` : "No download clicks were recorded in this window. Check Page visits and the conversion funnel to see whether visitors are reaching pricing and download pages."}</p>
      {totals.registrations === 0 && <p>No registration events are available in this window. This can mean no registrations occurred or that server-side capture is not configured; it does not establish a zero signup rate.</p>}
    </div>
  </>;
}

function ActivityTimeline({ data, chooseVisitor, chooseSession, selectedSession }) {
  return <ol className="behaviourTimeline">{data.rows.map((row, index) => <li key={`${row.timestamp}-${index}`}>
    <div className="behaviourTimelineMarker" aria-hidden="true" /><div>
      <div className="behaviourTimelineTop"><strong>{row.action}</strong><time>{date(row.timestamp)}</time></div>
      <p>{pageName(row.page)} {row.detail && row.detail !== "—" ? `· ${row.detail}` : ""}</p>
      <div className="behaviourContext"><button type="button" onClick={() => chooseVisitor(row.visitor, row.visitorLabel)}><UserRound size={13} />{row.visitorLabel}</button><span>{row.source}</span><span>{row.device}</span><span>{row.auth === "anonymous" ? "Anonymous website visit" : row.auth === "authenticated" ? "Authenticated account" : "Authentication not recorded"}</span>
        {row.session && row.session !== "Unknown" && row.session !== selectedSession && <button type="button" onClick={() => chooseSession(row.session)}>Inspect session</button>}</div>
    </div>
  </li>)}</ol>;
}

function SessionSummary({ request, session, refresh }) {
  const [state, setState] = useState({ row: null, error: "", loading: true });
  useEffect(() => {
    const controller = new AbortController();
    setState({ row: null, error: "", loading: true });
    request(adminRoutes.behaviour({ section: "sessions", session, days: 365, page: 1, limit: 1 }), { signal: controller.signal })
      .then((data) => { if (!controller.signal.aborted) setState({ row: data.rows[0] || null, error: "", loading: false }); })
      .catch((error) => { if (!controller.signal.aborted) setState({ row: null, error: error.message, loading: false }); });
    return () => controller.abort();
  }, [request, session, refresh]);
  const row = state.row;
  return <section className="behaviourSessionDetail" aria-label="Session details"><h4>Session details</h4>
    {state.loading ? <p role="status">Loading session details…</p> : state.error ? <p role="alert">{state.error}</p> : !row ? <p>No session summary is available in the retained history.</p> : <>
      <p><strong>{row.visitorLabel}</strong> · Arrived on {pageName(row.page)} · {row.source === "Direct / unknown" ? "Direct link or source unavailable" : row.source}</p>
      <dl>{[["firstSeen", "First recorded activity", "date"], ["lastSeen", "Last recorded activity", "date"], ["duration", "First-to-last activity span", "seconds"], ["visibleDuration", "Measured visible time", "seconds"], ["activeDuration", "Measured engaged time", "seconds"], ["events", "Recorded actions and measurements", "number"]].map(([key, label, type]) => <div key={key}><dt>{label}</dt><dd>{format(row[key], type)}</dd></div>)}</dl>
      <p className="behaviourUpdated">Visible and engaged times only cover delivered measurements. Older sessions may have none; replay length is a separate measurement.</p>
    </>}
  </section>;
}

function VisitorSummaries({ data, chooseVisitor }) {
  return <div className="visitorSummaries">{data.rows.map((row) => <article key={row.visitorLabel}>
    <header><button type="button" className="behaviourLink" onClick={() => chooseVisitor(row.visitor, row.visitorLabel)}><UserRound size={18} />{row.visitorLabel}<ArrowUpRight size={15} /></button><span>{row.auth === "authenticated" ? "Signed-in account" : row.auth === "anonymous" ? "Anonymous visitor" : "Sign-in status unavailable"}</span></header>
    <p>Last seen <strong>{date(row.lastSeen)}</strong></p>
    <dl><div><dt>Recorded activity</dt><dd>{number(row.events)} measurements and actions</dd></div><div><dt>Sessions</dt><dd>{number(row.sessions)}</dd></div><div><dt>Device & location</dt><dd>{row.device || "Unknown device"} · {row.country || "Unknown country"}</dd></div><div><dt>Arrived from</dt><dd>{row.source === "Direct / unknown" ? "Direct link or source unavailable" : row.source}</dd></div></dl>
    <footer><span>First seen in this period: {date(row.firstSeen)}</span><button type="button" className="primaryButton" onClick={() => chooseVisitor(row.visitor, row.visitorLabel, "journey")}>View activity history<ArrowUpRight size={14} /></button></footer>
  </article>)}</div>;
}

function LatestActivity({ request, refresh, days, chooseVisitor, chooseSession }) {
  const [state, setState] = useState({ data: null, error: "", loading: true });
  useEffect(() => {
    const controller = new AbortController();
    setState((previous) => ({ ...previous, loading: true, error: "" }));
    request(adminRoutes.behaviour({ section: "activity", days, page: 1, limit: 20 }), { signal: controller.signal })
      .then((data) => { if (!controller.signal.aborted) setState({ data, error: "", loading: false }); })
      .catch((error) => { if (!controller.signal.aborted) setState({ data: null, error: error.message, loading: false }); });
    return () => controller.abort();
  }, [request, refresh, days]);
  return <section className="behaviourLatest"><header><h4>What visitors actually did</h4><p>Select a visitor to see their full journey. This feed requests fresh data when you refresh.</p></header>
    {state.loading ? <p role="status">Checking recent activity…</p> : state.error ? <p role="alert">{state.error}</p> : !state.data?.rows.length ? <p>No activity has reached analytics in this period. An open website alone does not confirm tracking delivery.</p> : <>
      <p className="behaviourDelivery">Latest recorded action: <strong>{date(state.data.rows[0].timestamp)}</strong></p>
      <ActivityTimeline data={state.data} chooseVisitor={chooseVisitor} chooseSession={chooseSession} />
    </>}
  </section>;
}

export default function BehaviourAnalytics({ request }) {
  const [section, setSection] = useState("growth");
  const [days, setDays] = useState(30);
  const [visitor, setVisitor] = useState(null);
  const [session, setSession] = useState("");
  const [filters, setFilters] = useState({ source: "", country: "", device: "", auth: "" });
  const [draft, setDraft] = useState(filters);
  const [page, setPage] = useState(1);
  const [cursors, setCursors] = useState([""]);
  const [refresh, setRefresh] = useState(0);
  const [state, setState] = useState({ loading: true, data: null, error: "", retryAt: 0 });
  const [clock, setClock] = useState(Date.now());
  const [showFilters, setShowFilters] = useState(false);
  const resetPage = () => { setPage(1); setCursors([""]); };
  const go = useCallback((next) => { setSection(next); setSession(""); setPage(1); setCursors([""]); }, []);
  const chooseVisitor = (token, label, target = "profile") => { setVisitor({ token, label }); go(target); };
  const chooseSession = (id) => {
    setVisitor(null);
    const empty = { source: "", country: "", device: "", auth: "" };
    setDraft(empty); setFilters(empty);
    setSession(id); setDays(365); setSection("activity"); resetPage();
  };
  const filterKey = JSON.stringify(filters);
  const cursor = cursors[page - 1] || "";
  useEffect(() => {
    const controller = new AbortController();
    setState({ loading: true, data: null, error: "", retryAt: 0 });
    request(adminRoutes.behaviour({ section, days, page, limit: 20, visitor: visitor?.token, session, ...JSON.parse(filterKey), cursor }), { signal: controller.signal })
      .then((data) => { if (!controller.signal.aborted) setState({ data, loading: false, error: "", retryAt: 0 }); })
      .catch((error) => { if (!controller.signal.aborted) setState({ data: null, loading: false, error: error.message, retryAt: Date.now() + (error.retryAfter || 0) * 1000 }); });
    return () => controller.abort();
  }, [request, section, days, page, visitor?.token, session, filterKey, cursor, refresh]);
  useEffect(() => {
    if (!state.retryAt) return;
    const interval = setInterval(() => setClock(Date.now()), 1000);
    return () => clearInterval(interval);
  }, [state.retryAt]);
  const retrySeconds = Math.max(0, Math.ceil((state.retryAt - Math.max(clock, Date.now())) / 1000));
  const data = state.data;
  const title = session ? "Session activity" : data?.title || (section === "profile" ? "Visitor profile" : section === "journey" ? "Visitor journey" : groups.flatMap(([, items]) => items).find(([key]) => key === section)?.[1]);
  return <div className="behaviourModule">
    <nav className="behaviourNav" aria-label="Analytics sections">
      {groups.map(([label, items]) => <div key={label}><strong>{label}</strong>{items.map(([key, name]) => <button key={key} type="button" aria-current={section === key ? "page" : undefined} onClick={() => { setVisitor(null); go(key); }}>{name}</button>)}</div>)}
    </nav>
    <section className="behaviourWorkspace" aria-busy={state.loading}>
      <header className="behaviourHeader"><div><h3>{title}</h3><p>zylosis · KukuNotes website and observed account activity</p></div>
        <div className="behaviourHeaderControls"><label>Period<select value={days} onChange={(event) => { setDays(Number(event.target.value)); resetPage(); }}>{[7, 30, 90, 365].map((value) => <option key={value} value={value}>{value === 365 ? "Last year / available history" : `Last ${value} days`}</option>)}</select></label><button type="button" className="iconButton" title="Refresh analytics" aria-label="Refresh analytics" disabled={state.loading || retrySeconds > 0} onClick={() => setRefresh((tick) => tick + 1)}><RefreshCw size={17} /></button></div>
      </header>
      {visitor && <section className="behaviourVisitor" aria-label="Selected visitor"><div><UserRound size={22} /><strong>{visitor.label}</strong><button type="button" className="behaviourClear" aria-label="Clear selected visitor" onClick={() => { setVisitor(null); go("visitors"); }}><X size={16} /></button></div><nav aria-label="Visitor details">{[["profile", "Profile"], ["journey", "Chronological journey"], ["sessions", "Sessions"], ["recordings", "Recordings"]].map(([key, label]) => <button key={key} type="button" aria-current={section === key ? "page" : undefined} onClick={() => go(key)}>{label}</button>)}</nav><p>History is limited to events actually retained by PostHog. Choose Last year to inspect all available free-plan history. No private user content is displayed.</p></section>}
      {session && <div className="behaviourSession"><span>Selected session: {session}</span><button type="button" onClick={() => { setSession(""); resetPage(); }}>Clear session</button></div>}
      {session && <SessionSummary request={request} session={session} refresh={refresh} />}
      <div className="behaviourQuickNav"><button type="button" onClick={() => { setVisitor(null); go("visitors"); }}>Who visited?</button><button type="button" onClick={() => { setVisitor(null); go("activity"); }}>What did they do?</button><button type="button" onClick={() => { setVisitor(null); go("sources"); }}>Where did they come from?</button><button type="button" aria-expanded={showFilters} onClick={() => setShowFilters((value) => !value)}>{showFilters ? "Hide filters" : "Filter results"}</button></div>
      {(showFilters || Object.values(filters).some(Boolean)) && <form className="behaviourFilters" onSubmit={(event) => { event.preventDefault(); setFilters(draft); resetPage(); }}>
        <label>Source<input value={draft.source} placeholder="Exact source or domain" maxLength={100} onChange={(event) => setDraft({ ...draft, source: event.target.value })} /></label>
        <label>Country<input value={draft.country} placeholder="e.g. India" maxLength={100} onChange={(event) => setDraft({ ...draft, country: event.target.value })} /></label>
        <label>Device<select value={draft.device} onChange={(event) => setDraft({ ...draft, device: event.target.value })}><option value="">All devices</option>{["Desktop", "Mobile", "Tablet"].map((value) => <option key={value}>{value}</option>)}</select></label>
        <label>Authentication<select value={draft.auth} onChange={(event) => setDraft({ ...draft, auth: event.target.value })}><option value="">All identities</option><option value="anonymous">Anonymous</option><option value="authenticated">Authenticated</option><option value="unknown">Not recorded</option></select></label>
        <button type="submit" className="primaryButton"><Search size={15} />Apply</button>
        {Object.values(filters).some(Boolean) && <button type="button" className="behaviourClear" onClick={() => { const empty = { source: "", country: "", device: "", auth: "" }; setDraft(empty); setFilters(empty); resetPage(); }}>Clear filters</button>}
      </form>}
      {state.loading ? <div className="behaviourLoading" role="status"><div className="skel" /><div className="skel" /><p>Loading {title?.toLowerCase()}…</p></div> : state.error ? <div className="behaviourEmpty" role="alert"><h4>Analytics could not be loaded</h4><p>{state.error}</p><button className="primaryButton" type="button" disabled={retrySeconds > 0} onClick={() => setRefresh((tick) => tick + 1)}>{retrySeconds > 0 ? `Retry in ${retrySeconds}s` : "Try again"}</button></div> : data && <>
        <p className="behaviourDescription">{session ? "All available activity for this session, from first to last. Use Next to continue the timeline." : data.description}</p>
        <p className="behaviourUpdated">{data.stale ? "Connection interrupted. Showing an older report from " : "Report fetched "}{date(data.generatedAt)}. {Math.max(0, 60 - Math.floor((Date.now() - new Date(data.generatedAt).getTime()) / 1000)) > 0 && !["activity", "journey", "recordings"].includes(section) ? "Summary results may be reused for up to 60 seconds." : "Refresh to check for newly delivered activity."}</p>
        {section === "growth" && <GrowthOverview data={data} go={go} />}
        {data.notices.map((notice, index) => <p className="behaviourNotice" role="status" key={index}>{notice}</p>)}
        {section === "overview" && <><AudienceSummary data={data} go={go} />{!Object.values(filters).some(Boolean) && !visitor && <LatestActivity request={request} refresh={refresh} days={days} chooseVisitor={chooseVisitor} chooseSession={chooseSession} />}</>}
        {section === "growth" ? null : !data.rows.length ? <div className="behaviourEmpty"><h4>No matching activity recorded</h4><p>Try another period or clear filters. This report only shows events that were actually captured; missing data is never estimated.</p>{page > 1 && <button className="primaryButton" type="button" onClick={resetPage}><ArrowLeft size={15} />Start from the first page</button>}</div> : <>
          <ReportChart data={data} section={section} />
          {["visitors", "profile"].includes(section) ? <VisitorSummaries data={data} chooseVisitor={chooseVisitor} /> : ["activity", "journey"].includes(section) ? <ActivityTimeline data={data} chooseVisitor={chooseVisitor} chooseSession={chooseSession} selectedSession={session} /> : <div className="behaviourTable tableWrap"><table><caption className="srOnly">{data.title}</caption><thead><tr>{data.columns.map((col) => <th key={col.key} scope="col">{col.label}</th>)}</tr></thead><tbody>{data.rows.filter((row) => row.label !== "Selected period").map((row, index) => <tr key={index}>{data.columns.map((col) => <td key={col.key}>
            {col.format === "visitor" ? <button className="behaviourLink" type="button" onClick={() => chooseVisitor(row.visitor, row.visitorLabel)}>{row.visitorLabel}<ArrowUpRight size={13} /></button>
              : col.format === "link" ? <a className="behaviourLink" href={row[col.key]} target="_blank" rel="noopener noreferrer">Open replay<ArrowUpRight size={13} /></a>
                : col.key === "session" ? <button className="behaviourLink" type="button" onClick={() => chooseSession(row.session)}>{String(row.session).slice(0, 13)}…</button>
                  : col.key === "label" && ["sources", "geography", "devices"].includes(section) ? <button className="behaviourLink" type="button" onClick={() => { const key = { sources: "source", geography: "country", devices: "device" }[section]; const next = { ...filters, [key]: row.label }; setDraft(next); setFilters(next); go("visitors"); }}>{format(row[col.key], col.format)}<ArrowUpRight size={13} /></button>
                    : format(row[col.key], col.format)}
          </td>)}</tr>)}</tbody></table></div>}
        </>}
        {!["overview", "growth"].includes(section) && <footer className="behaviourPagination"><span>{["journey", "activity"].includes(section) ? "Activity history" : "Report"} · Page {page}</span><div><button type="button" disabled={page === 1} onClick={() => setPage((value) => value - 1)}><ChevronLeft size={16} />Previous</button><button type="button" disabled={!data.pagination.hasNextPage} onClick={() => { if (data.pagination.nextCursor) setCursors((previous) => [...previous.slice(0, page), data.pagination.nextCursor]); setPage((value) => value + 1); }}>Next<ChevronRight size={16} /></button></div></footer>}
      </>}
    </section>
  </div>;
}
