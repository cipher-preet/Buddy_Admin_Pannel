import React, { useCallback, useEffect, useRef, useState } from "react";
import BehaviourAnalytics from "./components/analytics/BehaviourAnalytics";
import { createPortal } from "react-dom";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  Activity,
  Bot,
  CalendarDays,
  Check,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  CircleX,
  CircleDollarSign,
  CreditCard,
  Database,
  KeyRound,
  LayoutDashboard,
  Loader2,
  RefreshCw,
  RotateCcw,
  Search,
  SlidersHorizontal,
  Settings2,
  ShieldCheck,
  TrendingDown,
  TrendingUp,
  Users,
} from "lucide-react";
import {
  API_STORAGE_KEYS,
  DEFAULT_ADMIN_API_BASE_URL,
  adminRoutes,
  normalizeApiBaseUrl,
} from "./apiConfig";

const tabs = [
  ["overview", "Overview", LayoutDashboard],
  ["analytics", "Analytics", Activity],
  ["users", "Users", Users],
  ["payments", "Payments", CreditCard],
  ["plans", "Plans", Settings2],
  ["ai", "AI Layer", Bot],
];

const unwrap = (payload) => payload?.data ?? payload;
const formatDate = (value) => value ? new Intl.DateTimeFormat("en-IN", { dateStyle: "medium", timeStyle: "short" }).format(new Date(value)) : "Not set";
const formatDay = (value) => value ? new Intl.DateTimeFormat("en-IN", { day: "2-digit", month: "short" }).format(new Date(value)) : "";
const compact = (value) => new Intl.NumberFormat("en-IN", { notation: "compact" }).format(value || 0);
const fromPaise = (paise) => (Number(paise) || 0) / 100;
const rupees = (value) => new Intl.NumberFormat("en-IN", { style: "currency", currency: "INR", maximumFractionDigits: 0 }).format(value || 0);
const pad2 = (value) => String(value).padStart(2, "0");
const toInputDate = (date) => {
  const local = date instanceof Date ? date : new Date(date);
  return `${local.getFullYear()}-${pad2(local.getMonth() + 1)}-${pad2(local.getDate())}`;
};
const parseInputDate = (value) => {
  if (!value) return null;
  const [year, month, day] = value.split("-").map(Number);
  if (!year || !month || !day) return null;
  return new Date(year, month - 1, day);
};
const DEFAULT_OVERVIEW_DAYS = 29;
const defaultRange = (days = DEFAULT_OVERVIEW_DAYS) => {
  const end = new Date();
  end.setHours(0, 0, 0, 0);
  const start = new Date(end);
  start.setDate(end.getDate() - days);
  return { startDate: toInputDate(start), endDate: toInputDate(end) };
};
const normalizeRange = (next) => {
  const start = parseInputDate(next.startDate);
  const end = parseInputDate(next.endDate);
  if (!start || !end) return next;
  if (start.getTime() <= end.getTime()) return next;
  return { startDate: next.endDate, endDate: next.startDate };
};
const RANGE_PRESETS = [
  { id: "7d", days: 6, label: "7D" },
  { id: "30d", days: 29, label: "30D" },
  { id: "90d", days: 89, label: "90D" },
];
const greeting = () => {
  const hour = new Date().getHours();
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
};
const seriesTrend = (series, key) => {
  if (!Array.isArray(series) || series.length < 4) return null;
  const mid = Math.ceil(series.length / 2);
  const previous = series.slice(0, mid).reduce((sum, item) => sum + Number(item[key] || 0), 0);
  const current = series.slice(mid).reduce((sum, item) => sum + Number(item[key] || 0), 0);
  if (previous === 0 && current === 0) return null;
  if (previous === 0) return { up: true, label: "+100%" };
  const pct = Math.round(((current - previous) / previous) * 100);
  return { up: pct >= 0, label: `${pct > 0 ? "+" : ""}${pct}%` };
};
const matchesPreset = (range, days) => {
  const preset = defaultRange(days);
  return range.startDate === preset.startDate && range.endDate === preset.endDate;
};
const isDefaultOverviewRange = (range) => matchesPreset(range, DEFAULT_OVERVIEW_DAYS);
const titleCase = (value) => String(value || "")
  .replace(/[_-]+/g, " ")
  .replace(/\s+/g, " ")
  .trim()
  .replace(/\b\w/g, (letter) => letter.toUpperCase());
const money = (amount, currency = "INR") => {
  try {
    return new Intl.NumberFormat("en-IN", { style: "currency", currency: currency || "INR", maximumFractionDigits: 0 }).format(amount || 0);
  } catch {
    return `${currency || "INR"} ${amount || 0}`;
  }
};
const moneyFromPaise = (amount, currency = "INR") => money(fromPaise(amount), currency);
const runTone = (status) => {
  const value = String(status || "").toLowerCase();
  if (["published", "complete", "completed", "success", "done"].includes(value)) return "success";
  if (["failed", "error", "cancelled"].includes(value)) return "danger";
  if (["queued", "pending", "running", "processing", "started"].includes(value)) return "warning";
  return "info";
};

export default function App() {
  const [activeTab, setActiveTab] = useState("overview");
  const [baseUrl, setBaseUrl] = useState(DEFAULT_ADMIN_API_BASE_URL);
  const [adminKey, setAdminKey] = useState(() => localStorage.getItem(API_STORAGE_KEYS.adminKey) || "");
  const [toast, setToast] = useState("");

  useEffect(() => localStorage.setItem(API_STORAGE_KEYS.adminKey, adminKey), [adminKey]);

  const request = useCallback(async (path, options = {}) => {
    const response = await fetch(`${normalizeApiBaseUrl(baseUrl)}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        "x-admin-key": adminKey,
        ...(options.headers || {}),
      },
    });
    const payload = await response.json().catch(() => ({}));
    if (!response.ok || payload.success === false) {
      if (response.status === 404 && path.split("?")[0].startsWith("/analytics")) {
        throw new Error("The selected backend does not have the analytics endpoint. Check the API URL or deploy the updated backend.");
      }
      const error = new Error(payload.message || `Request failed with ${response.status}`);
      error.retryAfter = Number(response.headers.get("Retry-After")) || 0;
      throw error;
    }
    return unwrap(payload);
  }, [adminKey, baseUrl]);

  const notify = (message) => {
    setToast(message);
    window.setTimeout(() => setToast(""), 2400);
  };

  const View = {
    overview: OverviewView,
    analytics: BehaviourAnalytics,
    users: UsersView,
    payments: PaymentsView,
    plans: PlansView,
    ai: AiLayerView,
  }[activeTab];

  return (
    <main className="appShell">
      <aside className="sidebar">
        <div className="brand">
          <div className="brandMark">B</div>
          <div><h1>Buddy</h1><p>Admin</p></div>
        </div>
        <nav className="navList">
          {tabs.map(([id, label, Icon]) => (
            <button key={id} type="button" className={activeTab === id ? "navItem active" : "navItem"} onClick={() => setActiveTab(id)} title={label}>
              <Icon size={18} /><span>{label}</span>
            </button>
          ))}
        </nav>
        <div className="sidebarFooter">
          <div className="liveMeta"><span className="pulseDot" />Systems connected</div>
          <section className="connectionBox">
            <label><span><Database size={13} /> API URL</span><input value={baseUrl} onChange={(event) => setBaseUrl(event.target.value)} /></label>
            <label><span><KeyRound size={13} /> Admin key</span><input value={adminKey} onChange={(event) => setAdminKey(event.target.value)} type="password" placeholder="ADMIN_API_KEY" /></label>
          </section>
        </div>
      </aside>
      <section className="contentPane">
        <header className="topbar">
          <div>
            <p className="eyebrow">{
              activeTab === "overview" ? greeting()
                : activeTab === "analytics" ? "Website activity"
                : activeTab === "users" ? "Directory"
                  : activeTab === "payments" ? "Commerce"
                    : activeTab === "plans" ? "Catalog"
                      : "Orchestration"
            }</p>
            <h2>{tabs.find(([id]) => id === activeTab)?.[1]}</h2>
          </div>
          <div className="systemPill"><span className="pulseDot" />{window.buddyAdmin?.platform || "desktop"}</div>
        </header>
        <View request={request} notify={notify} />
      </section>
      {toast ? <div className="toast"><Check size={17} />{toast}</div> : null}
    </main>
  );
}

function OverviewView({ request }) {
  const [range, setRange] = useState(() => defaultRange(DEFAULT_OVERVIEW_DAYS));
  const path = adminRoutes.overview(range);
  const { data, loading, error, reload, hasData } = useResource(() => request(path), [request, path]);

  if (loading && !hasData) return <OverviewSkeleton />;
  if (error && !hasData) {
    return (
      <div className="statePane errorState">
        <strong>{error}</strong>
        <button className="primaryButton" onClick={reload}><RefreshCw size={16} /> Retry</button>
      </div>
    );
  }

  const stats = data?.stats || {};
  const userGrowth = data?.charts?.userGrowth || [];
  const salesGrowth = data?.charts?.salesGrowth || [];
  const recentUsers = data?.recentUsers || [];
  const recentPayments = data?.recentPayments || [];
  const totalSales = stats.totalSales?.[0]?.amount || 0;
  const todaySales = stats.todaySales?.[0]?.amount || 0;
  const rangeSales = stats.rangeSales?.[0]?.amount || 0;
  const userTrend = seriesTrend(userGrowth, "users");
  const salesTrend = seriesTrend(salesGrowth, "sales");
  const chartAxis = { fill: "#8a9099", fontSize: 11, fontFamily: "Plus Jakarta Sans, sans-serif" };

  return (
    <div className="viewStack">
      <section className="pageCommand">
        <p>A live read of users, revenue, and product health for the selected window.</p>
        <OverviewRangeBar range={range} setRange={setRange} onRefresh={reload} loading={loading} />
      </section>

      <section className="kpiGrid">
        <OverviewKpi
          title="Total users"
          value={compact(stats.users)}
          helper={`${compact(stats.verifiedUsers)} verified`}
          icon={Users}
          trend={userTrend}
          spark={userGrowth}
          sparkKey="users"
          color="#2c6e5a"
        />
        <OverviewKpi
          title="Total sales"
          value={rupees(totalSales)}
          helper={`${rupees(todaySales)} today`}
          icon={CircleDollarSign}
          trend={salesTrend}
          spark={salesGrowth}
          sparkKey="sales"
          color="#3f5d78"
        />
        <OverviewKpi
          title="Monthly active"
          value={compact(stats.mau)}
          helper="Last 30 days"
          icon={Activity}
        />
        <OverviewKpi
          title="Subscriptions"
          value={compact(stats.activeSubscriptions)}
          helper={`${compact(stats.proSubscriptions)} on pro`}
          icon={ShieldCheck}
        />
      </section>

      <section className="metricStrip">
        <div>
          <span>New users</span>
          <strong>{compact(stats.newUsersInRange)}</strong>
          <small>{compact(stats.newUsersToday)} today</small>
        </div>
        <div>
          <span>Range sales</span>
          <strong>{rupees(rangeSales)}</strong>
          <small>{stats.paidPayments || 0} paid payments</small>
        </div>
        <div>
          <span>Spaces</span>
          <strong>{compact(stats.spaces)}</strong>
          <small>{compact(stats.activeSpaces)} listening</small>
        </div>
        <div>
          <span>Staged work</span>
          <strong>{compact((stats.stagedNotes || 0) + (stats.stagedTasks || 0))}</strong>
          <small>{compact(stats.stagedNotes)} notes · {compact(stats.stagedTasks)} tasks</small>
        </div>
      </section>

      <section className="overviewGrid">
        <DashboardWidget title="User growth" subtitle="New accounts by day">
          {userGrowth.length ? (
            <ResponsiveContainer width="100%" height={280}>
              <AreaChart data={userGrowth} margin={{ left: -18, right: 8, top: 12, bottom: 0 }}>
                <defs>
                  <linearGradient id="usersGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#2c6e5a" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#2c6e5a" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#eceae6" vertical={false} />
                <XAxis dataKey="date" tickFormatter={formatDay} tick={chartAxis} tickLine={false} axisLine={false} minTickGap={22} />
                <YAxis tick={chartAxis} tickLine={false} axisLine={false} allowDecimals={false} />
                <Tooltip content={<ChartTooltip formatter={(value) => `${value} users`} />} />
                <Area type="monotone" dataKey="users" stroke="#2c6e5a" strokeWidth={2} fill="url(#usersGradient)" animationDuration={650} />
              </AreaChart>
            </ResponsiveContainer>
          ) : <div className="emptyHint">No user growth in this range</div>}
        </DashboardWidget>

        <DashboardWidget title="Sales growth" subtitle="Collected revenue in rupees">
          {salesGrowth.length ? (
            <ResponsiveContainer width="100%" height={280}>
              <BarChart data={salesGrowth} margin={{ left: -10, right: 8, top: 12, bottom: 0 }}>
                <defs>
                  <linearGradient id="salesGradient" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0%" stopColor="#3f5d78" stopOpacity={0.95} />
                    <stop offset="100%" stopColor="#3f5d78" stopOpacity={0.55} />
                  </linearGradient>
                </defs>
                <CartesianGrid stroke="#eceae6" vertical={false} />
                <XAxis dataKey="date" tickFormatter={formatDay} tick={chartAxis} tickLine={false} axisLine={false} minTickGap={22} />
                <YAxis tickFormatter={(value) => compact(value)} tick={chartAxis} tickLine={false} axisLine={false} />
                <Tooltip content={<ChartTooltip formatter={(value) => rupees(value)} />} />
                <Bar dataKey="sales" fill="url(#salesGradient)" radius={[6, 6, 0, 0]} animationDuration={650} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          ) : <div className="emptyHint">No sales in this range</div>}
        </DashboardWidget>
      </section>

      <section className="overviewGrid">
        <DashboardWidget title="Recent users" subtitle="Accounts created in this window" flush>
          {recentUsers.length ? (
            <div className="premiumTableScroll">
              <table className="overviewTable usersTable">
                <thead><tr><th>Name</th><th>Email / Phone</th><th>Status</th><th>Joined</th></tr></thead>
                <tbody>
                  {recentUsers.map((user) => (
                    <tr key={user.id}>
                      <td><UserRow user={user} compact /></td>
                      <td><span className="cellText">{user.email || user.phone || "No contact"}</span></td>
                      <td><Badge>{user.isVerified ? "Verified" : "Pending"}</Badge></td>
                      <td><span className="cellText">{formatDate(user.createdAt)}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <div className="emptyHint">No new users in this range</div>}
        </DashboardWidget>

        <DashboardWidget title="Recent payments" subtitle="Sales activity in this window">
          <div className="salesSummary">
            <div><span>Total</span><strong>{rupees(totalSales)}</strong></div>
            <div><span>Today</span><strong>{rupees(todaySales)}</strong></div>
            <div><span>Range</span><strong>{rupees(rangeSales)}</strong></div>
          </div>
          {recentPayments.length ? (
            <div className="premiumTableScroll paymentScroll">
              <table className="overviewTable paymentsTable">
                <thead><tr><th>Customer</th><th>Plan</th><th>Amount</th><th>Status</th><th>Date</th></tr></thead>
                <tbody>
                  {recentPayments.map((payment) => (
                    <tr key={payment.id}>
                      <td><span className="cellText">{payment.userId?.name || payment.userId?.email || payment.userId?.phone || "Unknown"}</span></td>
                      <td><span className="cellText">{payment.planCode}</span></td>
                      <td><span className="cellText amountText">{rupees(payment.amount)}</span></td>
                      <td><Badge>{payment.status}</Badge></td>
                      <td><span className="cellText">{formatDate(payment.paidAt || payment.createdAt)}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : <div className="emptyHint">No payments in this range</div>}
        </DashboardWidget>
      </section>

      <AiStatusWidget data={data?.charts?.conversationsByStatus || []} />
    </div>
  );
}

function UsersView({ request }) {
  const [query, setQuery] = useState({ page: 1, limit: 10, search: "", provider: "all", verified: "all" });
  const [selectedUser, setSelectedUser] = useState(null);
  const debouncedSearch = useDebouncedValue(query.search, 450);
  const apiQuery = { ...query, search: debouncedSearch };
  const path = adminRoutes.users(apiQuery);
  const { data, loading, error, reload, hasData } = useResource(() => request(path), [request, path]);
  return (
    <ViewFrame loading={loading && !hasData} error={error && !hasData ? error : ""} reload={reload} skeleton={<PageSkeleton variant="table" />}>
      <PageCommand
        copy="Click a row to inspect spaces, notes, tasks, and purchases."
        loading={loading}
        onRefresh={reload}
      />
      <Toolbar query={query} setQuery={setQuery} searchPlaceholder="Search name, email, or phone">
        <FilterSelect
          value={query.provider}
          onChange={(value) => setQuery({ ...query, provider: value, page: 1 })}
          options={[["all", "All providers"], ["phone", "Phone"], ["email", "Email"], ["google", "Google"]]}
        />
        <FilterSelect
          value={query.verified}
          onChange={(value) => setQuery({ ...query, verified: value, page: 1 })}
          options={[["all", "All verification"], ["true", "Verified"], ["false", "Unverified"]]}
        />
      </Toolbar>
      <div className="tableShell">
        <DataTable
          columns={["User", "Provider", "Verified", "Plan", "Spaces", "Listener", "Created"]}
          rows={(data?.items || []).map((user) => ({
            key: user.id,
            className: user.hasActiveListener ? "activeListenerRow" : "",
            onClick: () => setSelectedUser(user),
            cells: [
              <UserRow user={user} compact />,
              <span className="quietTag">{titleCase(user.provider) || "Unknown"}</span>,
              <Badge>{user.isVerified ? "Verified" : "Pending"}</Badge>,
              <span className="monoCell">{user.subscription?.planCode || "None"}</span>,
              <span className="monoCell">{compact(user.spacesCount)}</span>,
              user.hasActiveListener ? <Badge>Active</Badge> : <span className="mutedText">None</span>,
              <span className="mutedText">{formatDate(user.createdAt)}</span>,
            ],
          }))}
        />
        {error && hasData ? <InlineError message={error} reload={reload} /> : null}
        <Pager pagination={data?.pagination} setQuery={setQuery} limit={query.limit} />
      </div>
      {selectedUser ? <UserDetailModal user={selectedUser} request={request} onClose={() => setSelectedUser(null)} /> : null}
    </ViewFrame>
  );
}

function PaymentsView({ request, notify }) {
  const [query, setQuery] = useState({ page: 1, limit: 10, search: "", status: "all" });
  const debouncedSearch = useDebouncedValue(query.search, 450);
  const path = adminRoutes.payments({ ...query, search: debouncedSearch });
  const { data, loading, error, reload, hasData } = useResource(() => request(path), [request, path]);
  const statusOptions = ["created", "attempted", "paid", "failed", "refunded", "cancelled"].map((status) => [status, titleCase(status)]);
  async function setStatus(payment, status) {
    await request(adminRoutes.payment(payment.id), { method: "PATCH", body: JSON.stringify({ status }) });
    notify("Payment updated");
    reload();
  }
  return (
    <ViewFrame loading={loading && !hasData} error={error && !hasData ? error : ""} reload={reload} skeleton={<PageSkeleton variant="table" />}>
      <PageCommand
        copy="Search customer, plan, receipt, Razorpay order, or payment id."
        loading={loading}
        onRefresh={reload}
      />
      <Toolbar query={query} setQuery={setQuery} searchPlaceholder="Search payments">
        <FilterSelect
          value={query.status}
          onChange={(value) => setQuery({ ...query, status: value, page: 1 })}
          options={[["all", "All statuses"], ...statusOptions]}
        />
      </Toolbar>
      <div className="tableShell">
        <DataTable
          columns={["Customer", "Plan", "Amount", "Status", "Created", "Update"]}
          rows={(data?.items || []).map((payment) => [
            payment.userId && typeof payment.userId === "object" ? <UserRow user={payment.userId} compact /> : <span className="mutedText">Unknown</span>,
            <span className="monoCell">{payment.planCode || "—"}</span>,
            <span className="amountText">{moneyFromPaise(payment.amount, payment.currency)}</span>,
            <Badge>{titleCase(payment.status)}</Badge>,
            <span className="mutedText">{formatDate(payment.createdAt)}</span>,
            <FilterSelect compact value={payment.status} onChange={(value) => setStatus(payment, value)} options={statusOptions} />,
          ])}
        />
        {error && hasData ? <InlineError message={error} reload={reload} /> : null}
        <Pager pagination={data?.pagination} setQuery={setQuery} limit={query.limit} />
      </div>
    </ViewFrame>
  );
}

function PlansView({ request, notify }) {
  const { data, loading, error, reload, hasData } = useResource(() => request(adminRoutes.plans()), [request]);
  const [query, setQuery] = useState({ search: "", status: "all" });
  const debouncedSearch = useDebouncedValue(query.search, 300);
  const allPlans = data?.items || [];
  const plans = allPlans.filter((plan) => {
    const matchesSearch =
      !debouncedSearch ||
      `${plan.name} ${plan.code} ${plan.description}`
        .toLowerCase()
        .includes(debouncedSearch.toLowerCase());
    const matchesStatus =
      query.status === "all" ||
      (query.status === "active" ? plan.isActive : !plan.isActive);
    return matchesSearch && matchesStatus;
  });
  const activeCount = allPlans.filter((plan) => plan.isActive).length;
  async function togglePlan(plan) {
    await request(adminRoutes.plan(plan.id), { method: "PATCH", body: JSON.stringify({ isActive: !plan.isActive }) });
    notify("Plan updated");
    reload();
  }
  return (
    <ViewFrame loading={loading && !hasData} error={error && !hasData ? error : ""} reload={reload} skeleton={<PageSkeleton variant="cards" />}>
      <PageCommand
        copy="Catalog, limits, and availability for every subscription tier."
        loading={loading}
        onRefresh={reload}
      />
      <Toolbar query={query} setQuery={setQuery} searchPlaceholder="Search plans">
        <FilterSelect
          value={query.status}
          onChange={(value) => setQuery({ ...query, status: value })}
          options={[["all", "All plans"], ["active", "Active"], ["inactive", "Inactive"]]}
        />
      </Toolbar>
      {allPlans.length ? (
        <section className="metricStrip">
          <div><span>Plans</span><strong>{compact(allPlans.length)}</strong><small>in catalog</small></div>
          <div><span>Active</span><strong>{compact(activeCount)}</strong><small>available to buy</small></div>
          <div><span>Inactive</span><strong>{compact(allPlans.length - activeCount)}</strong><small>hidden from checkout</small></div>
          <div><span>Showing</span><strong>{compact(plans.length)}</strong><small>after filters</small></div>
        </section>
      ) : null}
      {plans.length ? (
        <section className="planGrid">
          {plans.map((plan) => (
            <article className={plan.isActive ? "planCard" : "planCard isInactive"} key={plan.id}>
              <div className="planHeader">
                <div>
                  <h3>{plan.name}</h3>
                  <p>{plan.description || "No description"}</p>
                </div>
                <Badge>{plan.isActive ? "Active" : "Inactive"}</Badge>
              </div>
              <div className="planPriceRow">
                <strong className="price">{moneyFromPaise(plan.amount, plan.currency)}</strong>
                <span className="quietTag">{plan.code}</span>
              </div>
              <div className="limitGrid">
                <span>Spaces <b>{plan.limits?.spaces ?? "—"}</b></span>
                <span>Notes <b>{plan.limits?.notes ?? "—"}</b></span>
                <span>Tasks <b>{plan.limits?.tasks ?? "—"}</b></span>
              </div>
              <button
                className={plan.isActive ? "ghostButton" : "primaryButton"}
                onClick={() => togglePlan(plan)}
                type="button"
              >
                {plan.isActive ? "Deactivate" : "Activate"}
              </button>
            </article>
          ))}
        </section>
      ) : <div className="emptyHint surfaceEmpty">No plans match these filters</div>}
    </ViewFrame>
  );
}

function AiLayerView({ request }) {
  const { data, loading, error, reload, hasData } = useResource(() => request(adminRoutes.aiLayer()), [request]);
  const collections = data?.collectionCounts || [];
  const runs = data?.extractionRunsByStatus || [];
  const conversations = data?.recentConversations || [];
  const totalRuns = runs.reduce((sum, item) => sum + Number(item.count || 0), 0);
  return (
    <ViewFrame loading={loading && !hasData} error={error && !hasData ? error : ""} reload={reload} skeleton={<PageSkeleton variant="ai" />}>
      <PageCommand
        copy="Collection volume, extraction health, and recent orchestration activity."
        loading={loading}
        onRefresh={reload}
      />
      {collections.length ? (
        <section className="kpiGrid fillGrid">
          {collections.map((item) => (
            <Metric key={item.collection} title={titleCase(item.collection)} value={item.count} detail="documents" icon={Database} />
          ))}
        </section>
      ) : <div className="emptyHint surfaceEmpty">No collection counts yet</div>}

      <section className="blockSection">
        <div className="blockHead">
          <h3>Extraction runs</h3>
          <p>Status across the pipeline</p>
        </div>
        {runs.length ? (
          <section className="kpiGrid fillGrid">
            {runs.map((item) => {
              const count = Number(item.count) || 0;
              const percent = totalRuns ? Math.round((count / totalRuns) * 100) : 0;
              return (
                <article className="kpiCard" key={item.status}>
                  <div className="kpiCardHead">
                    <span>{titleCase(item.status)}</span>
                    <Badge tone={runTone(item.status)}>{percent}%</Badge>
                  </div>
                  <strong className="kpiValue">{compact(count)}</strong>
                  <div className="kpiFoot">
                    <span>runs in this status</span>
                  </div>
                  <div className="runMeter"><i style={{ width: `${Math.max(percent, count ? 6 : 0)}%` }} /></div>
                </article>
              );
            })}
          </section>
        ) : <div className="emptyHint surfaceEmpty">No extraction runs yet</div>}
      </section>

      <DashboardWidget title="Recent conversations" subtitle="Latest sessions">
        {conversations.length ? (
          <div className="stackList">
            {conversations.map((item) => (
              <div className="listRow" key={item.id}>
                <div>
                  <strong>{titleCase(item.status)}</strong>
                  <span>{formatDate(item.createdAt || item.startedAt)}</span>
                </div>
                <span className="quietTag">{item.receivedAudioChunkCount || 0} chunks</span>
              </div>
            ))}
          </div>
        ) : <div className="emptyHint">No conversations yet</div>}
      </DashboardWidget>
    </ViewFrame>
  );
}

function useResource(loader, deps) {
  const [state, setState] = useState({ data: null, loading: true, error: "" });
  const [tick, setTick] = useState(0);
  const reload = useCallback(() => setTick((value) => value + 1), []);
  useEffect(() => {
    let mounted = true;
    setState((current) => ({ ...current, loading: true, error: "" }));
    loader()
      .then((data) => mounted && setState({ data, loading: false, error: "" }))
      .catch((error) => mounted && setState((current) => ({
        data: current.data,
        loading: false,
        error: error.message,
      })));
    return () => { mounted = false; };
  }, [...deps, tick]);
  return { ...state, reload, hasData: state.data !== null };
}

function useDebouncedValue(value, delay = 400) {
  const [debouncedValue, setDebouncedValue] = useState(value);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebouncedValue(value), delay);
    return () => window.clearTimeout(timer);
  }, [value, delay]);

  return debouncedValue;
}

function ViewFrame({ loading, error, reload, skeleton, children }) {
  if (loading) return skeleton || <PageSkeleton variant="table" />;
  if (error) return <div className="statePane errorState"><strong>{error}</strong><button className="primaryButton" onClick={reload}><RefreshCw size={16} /> Retry</button></div>;
  return <div className="viewStack">{children}</div>;
}

function PageCommand({ copy, loading, onRefresh, children }) {
  return (
    <section className="pageCommand">
      <p>{copy}</p>
      <div className="rangeBar">
        {children}
        {loading ? <Loader2 className="spin" size={16} /> : null}
        {onRefresh ? <button className="iconButton" onClick={onRefresh} title="Refresh" type="button"><RefreshCw size={16} /></button> : null}
      </div>
    </section>
  );
}

function PageSkeleton({ variant = "table" }) {
  if (variant === "cards") {
    return (
      <div className="viewStack">
        <div className="skel skelCommand" />
        <div className="skel skelStrip" />
        <section className="planGrid">
          <div className="skel skelChart" />
          <div className="skel skelChart" />
        </section>
      </div>
    );
  }
  if (variant === "ai") {
    return (
      <div className="viewStack">
        <div className="skel skelCommand" />
        <section className="kpiGrid">
          <div className="skel skelKpi" />
          <div className="skel skelKpi" />
          <div className="skel skelKpi" />
          <div className="skel skelKpi" />
        </section>
        <section className="overviewGrid">
          <div className="skel skelChart" />
          <div className="skel skelChart" />
        </section>
      </div>
    );
  }
  return (
    <div className="viewStack">
      <div className="skel skelCommand" />
      <div className="skel skelStrip" />
      <div className="skel skelTable" />
    </div>
  );
}

function InlineLoading() {
  return <div className="inlineStatus"><Loader2 className="spin" size={16} />Refreshing data</div>;
}

function InlineError({ message, reload }) {
  return <div className="inlineStatus errorInline"><span>{message}</span><button onClick={reload}>Retry</button></div>;
}

function Toolbar({ query, setQuery, children, hideSearch, searchPlaceholder = "Search" }) {
  return (
    <div className="toolbar">
      {!hideSearch ? (
        <SearchField
          value={query.search || ""}
          onChange={(value) => setQuery({ ...query, search: value, page: 1 })}
          placeholder={searchPlaceholder}
        />
      ) : <span />}
      <div className="toolbarFilters">
        <SlidersHorizontal size={16} />
        {children}
      </div>
    </div>
  );
}

function SearchField({ value, onChange, placeholder }) {
  return (
    <label className="searchBox">
      <Search size={17} />
      <input value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder} />
    </label>
  );
}

function FilterSelect({ value, onChange, options, compact: isCompact }) {
  const [open, setOpen] = useState(false);
  const [position, setPosition] = useState(null);
  const triggerRef = useRef(null);
  const menuRef = useRef(null);
  const selectedIndex = Math.max(
    options.findIndex(([optionValue]) => String(optionValue) === String(value)),
    0,
  );
  const selectedLabel = options[selectedIndex]?.[1] || "Select";

  const updatePosition = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const menuHeight = Math.min(options.length * 38 + 12, 304);
    const spaceBelow = window.innerHeight - rect.bottom;
    const openAbove = spaceBelow < menuHeight + 10 && rect.top > spaceBelow;
    const width = Math.max(rect.width, isCompact ? 148 : 176);
    const left = Math.min(rect.left, window.innerWidth - width - 12);
    setPosition({
      left: Math.max(12, left),
      top: openAbove ? Math.max(12, rect.top - menuHeight - 6) : rect.bottom + 6,
      width,
    });
  }, [isCompact, options.length]);

  useEffect(() => {
    if (!open) return undefined;
    updatePosition();

    const closeOnOutside = (event) => {
      if (
        !triggerRef.current?.contains(event.target) &&
        !menuRef.current?.contains(event.target)
      ) {
        setOpen(false);
      }
    };
    const closeOnEscape = (event) => {
      if (event.key === "Escape") {
        setOpen(false);
        triggerRef.current?.focus();
      }
    };
    const reposition = () => updatePosition();

    document.addEventListener("pointerdown", closeOnOutside);
    document.addEventListener("keydown", closeOnEscape);
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);
    return () => {
      document.removeEventListener("pointerdown", closeOnOutside);
      document.removeEventListener("keydown", closeOnEscape);
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition, true);
    };
  }, [open, updatePosition]);

  function toggle(event) {
    event.stopPropagation();
    if (!open) updatePosition();
    setOpen((current) => !current);
  }

  function select(optionValue) {
    onChange(optionValue);
    setOpen(false);
    triggerRef.current?.focus();
  }

  function handleTriggerKeyDown(event) {
    if (event.key === "ArrowDown" || event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (!open) {
        updatePosition();
        setOpen(true);
        window.setTimeout(() => {
          const items = menuRef.current?.querySelectorAll('[role="option"]');
          items?.[selectedIndex]?.focus();
        }, 0);
      }
    }
  }

  function handleOptionKeyDown(event) {
    const items = [...(menuRef.current?.querySelectorAll('[role="option"]') || [])];
    const index = items.indexOf(event.currentTarget);
    if (event.key === "ArrowDown") {
      event.preventDefault();
      items[(index + 1) % items.length]?.focus();
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      items[(index - 1 + items.length) % items.length]?.focus();
    }
  }

  return (
    <>
      <div className={isCompact ? "filterSelect compact" : "filterSelect"}>
        <button
          aria-expanded={open}
          aria-haspopup="listbox"
          className={open ? "selectTrigger open" : "selectTrigger"}
          onClick={toggle}
          onKeyDown={handleTriggerKeyDown}
          ref={triggerRef}
          type="button"
        >
          <span>{selectedLabel}</span>
          <ChevronDown className="selectChevron" size={15} />
        </button>
      </div>
      {open && position ? createPortal(
        <div
          className={isCompact ? "selectMenu compact" : "selectMenu"}
          ref={menuRef}
          role="listbox"
          style={position}
        >
          {options.map(([optionValue, label]) => {
            const selected = String(optionValue) === String(value);
            return (
              <button
                aria-selected={selected}
                className={selected ? "selectOption selected" : "selectOption"}
                key={optionValue}
                onClick={(event) => {
                  event.stopPropagation();
                  select(optionValue);
                }}
                onKeyDown={handleOptionKeyDown}
                role="option"
                type="button"
              >
                <span>{label}</span>
                {selected ? <Check size={14} /> : null}
              </button>
            );
          })}
        </div>,
        document.body,
      ) : null}
    </>
  );
}

function Metric({ title, value, detail, icon: Icon, formatter = compact }) {
  return (
    <article className="kpiCard">
      <div className="kpiCardHead">
        <span>{title}</span>
        {Icon ? <div className="kpiIcon"><Icon size={16} /></div> : null}
      </div>
      <strong className="kpiValue">{formatter(value)}</strong>
      {detail ? <div className="kpiFoot"><span>{detail}</span></div> : null}
    </article>
  );
}

function Panel({ title, children }) {
  return <section className="panel"><h3>{title}</h3>{children}</section>;
}

function DashboardWidget({ title, subtitle, range, setRange, onRefresh, loading, flush, children }) {
  return (
    <section className="dashboardWidget">
      <header className="widgetHeader">
        <div>
          <h3>{title}</h3>
          {subtitle ? <p>{subtitle}</p> : null}
        </div>
        {range && setRange ? <DateRangeControl range={range} setRange={setRange} onRefresh={onRefresh} compact /> : null}
      </header>
      <div className={`${loading ? "widgetBody widgetLoading" : "widgetBody"}${flush ? " tableBody" : ""}`}>
        {loading ? <><Loader2 className="spin" size={22} />Loading</> : children}
      </div>
    </section>
  );
}

function DateRangeControl({ range, setRange, onRefresh, label, compact: isCompact, showReset, onReset, isFiltered }) {
  const updateRange = (patch) => setRange(normalizeRange({ ...range, ...patch }));

  return (
    <div className={isCompact ? "dateRange compact" : "dateRange"}>
      {label ? <span className="rangeLabel">{label}</span> : null}
      <CustomDatePicker
        label="From"
        value={range.startDate}
        onChange={(value) => updateRange({ startDate: value })}
        compact={isCompact}
        max={range.endDate}
      />
      <CustomDatePicker
        label="To"
        value={range.endDate}
        onChange={(value) => updateRange({ endDate: value })}
        compact={isCompact}
        min={range.startDate}
      />
      {showReset ? (
        <button
          className="iconButton"
          disabled={!isFiltered}
          onClick={onReset}
          title="Reset filter"
          type="button"
        >
          <RotateCcw size={15} />
        </button>
      ) : null}
      {onRefresh ? (
        <button className="iconButton" onClick={onRefresh} title="Refresh" type="button">
          <RefreshCw size={16} />
        </button>
      ) : null}
    </div>
  );
}

function CustomDatePicker({ label, value, onChange, compact: isCompact, min, max }) {
  const [open, setOpen] = useState(false);
  const [monthDate, setMonthDate] = useState(() => parseInputDate(value) || new Date());
  const rootRef = useRef(null);
  const selected = parseInputDate(value);
  const minDate = parseInputDate(min);
  const maxDate = parseInputDate(max);
  const year = monthDate.getFullYear();
  const month = monthDate.getMonth();
  const firstDay = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const leadingSlots = firstDay.getDay();
  const monthLabel = new Intl.DateTimeFormat("en-IN", { month: "long", year: "numeric" }).format(monthDate);
  const displayValue = selected
    ? new Intl.DateTimeFormat("en-IN", {
        day: "2-digit",
        month: "short",
        ...(isCompact ? {} : { year: "numeric" }),
      }).format(selected)
    : "Select";
  const slots = [
    ...Array.from({ length: leadingSlots }, (_, index) => ({ key: `blank-${index}` })),
    ...Array.from({ length: daysInMonth }, (_, index) => {
      const day = index + 1;
      const date = new Date(year, month, day);
      const key = toInputDate(date);
      const disabled = Boolean(
        (minDate && date < minDate) ||
        (maxDate && date > maxDate),
      );
      return { key, day, date, disabled };
    }),
  ];

  useEffect(() => {
    if (!open) return undefined;

    const onPointerDown = (event) => {
      if (!rootRef.current?.contains(event.target)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event) => {
      if (event.key === "Escape") setOpen(false);
    };

    document.addEventListener("pointerdown", onPointerDown);
    document.addEventListener("keydown", onKeyDown);
    return () => {
      document.removeEventListener("pointerdown", onPointerDown);
      document.removeEventListener("keydown", onKeyDown);
    };
  }, [open]);

  function moveMonth(direction) {
    setMonthDate(new Date(year, month + direction, 1));
  }

  function openCalendar() {
    setMonthDate(selected || new Date());
    setOpen(true);
  }

  function selectDate(date) {
    onChange(toInputDate(date));
    setOpen(false);
  }

  return (
    <div className={open ? "customDate open" : "customDate"} ref={rootRef}>
      <span>{label}</span>
      <button
        aria-expanded={open}
        className={open ? "dateTrigger open" : "dateTrigger"}
        onClick={() => (open ? setOpen(false) : openCalendar())}
        type="button"
      >
        <CalendarDays size={15} />
        {displayValue}
      </button>
      {open ? (
        <div className="calendarPopover" onMouseDown={(event) => event.stopPropagation()}>
          <header>
            <button type="button" onClick={() => moveMonth(-1)} aria-label="Previous month">‹</button>
            <strong>{monthLabel}</strong>
            <button type="button" onClick={() => moveMonth(1)} aria-label="Next month">›</button>
          </header>
          <div className="weekDays">
            {["S", "M", "T", "W", "T", "F", "S"].map((day, index) => (
              <span key={`${day}-${index}`}>{day}</span>
            ))}
          </div>
          <div className="calendarGrid">
            {slots.map((slot) => (slot.day ? (
              <button
                className={[
                  value === slot.key ? "selected" : "",
                  slot.disabled ? "disabled" : "",
                ].filter(Boolean).join(" ") || undefined}
                disabled={slot.disabled}
                key={slot.key}
                onClick={() => {
                  if (!slot.disabled) selectDate(slot.date);
                }}
                type="button"
              >
                {slot.day}
              </button>
            ) : <i key={slot.key} />))}
          </div>
        </div>
      ) : null}
    </div>
  );
}

function OverviewRangeBar({ range, setRange, onRefresh, loading }) {
  const filtered = !isDefaultOverviewRange(range);

  function resetFilter() {
    setRange(defaultRange(DEFAULT_OVERVIEW_DAYS));
  }

  return (
    <div className="rangeBar">
      <div className="rangePills">
        {RANGE_PRESETS.map((preset) => (
          <button
            key={preset.id}
            className={matchesPreset(range, preset.days) ? "active" : ""}
            onClick={() => setRange(defaultRange(preset.days))}
            type="button"
          >
            {preset.label}
          </button>
        ))}
      </div>
      <DateRangeControl
        range={range}
        setRange={setRange}
        onRefresh={onRefresh}
        compact
        showReset
        onReset={resetFilter}
        isFiltered={filtered}
      />
      {loading ? <Loader2 className="spin" size={16} /> : null}
    </div>
  );
}

function OverviewSkeleton() {
  return (
    <div className="viewStack">
      <div className="skel skelCommand" />
      <section className="kpiGrid">
        <div className="skel skelKpi" />
        <div className="skel skelKpi" />
        <div className="skel skelKpi" />
        <div className="skel skelKpi" />
      </section>
      <div className="skel skelStrip" />
      <section className="overviewGrid">
        <div className="skel skelChart" />
        <div className="skel skelChart" />
      </section>
    </div>
  );
}

function OverviewKpi({ title, value, helper, icon: Icon, trend, spark, sparkKey, color }) {
  return (
    <article className="kpiCard">
      <div className="kpiCardHead">
        <span>{title}</span>
        <div className="kpiIcon"><Icon size={16} /></div>
      </div>
      <strong className="kpiValue">{value}</strong>
      <div className="kpiFoot">
        {trend ? (
          <span className={`trendChip ${trend.up ? "up" : "down"}`}>
            {trend.up ? <TrendingUp size={12} /> : <TrendingDown size={12} />}
            {trend.label}
          </span>
        ) : null}
        <span>{helper}</span>
      </div>
      {spark?.length > 1 ? <Sparkline data={spark} dataKey={sparkKey} color={color} /> : null}
    </article>
  );
}

function Sparkline({ data, dataKey, color }) {
  return (
    <div className="kpiSpark">
      <ResponsiveContainer width="100%" height={42}>
        <AreaChart data={data} margin={{ top: 6, right: 0, left: 0, bottom: 0 }}>
          <defs>
            <linearGradient id={`spark-${dataKey}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity={0.28} />
              <stop offset="100%" stopColor={color} stopOpacity={0} />
            </linearGradient>
          </defs>
          <Area type="monotone" dataKey={dataKey} stroke={color} strokeWidth={1.6} fill={`url(#spark-${dataKey})`} dot={false} isAnimationActive={false} />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}

function ChartTooltip({ active, payload, label, formatter }) {
  if (!active || !payload?.length) {
    return null;
  }

  return (
    <div className="chartTooltip">
      <span>{label}</span>
      <strong>{formatter ? formatter(payload[0].value) : payload[0].value}</strong>
    </div>
  );
}

const aiStatusColors = ["#2c6e5a", "#3f5d78", "#6d5b8c", "#a67c3a", "#9b3b3b", "#5e646e"];

function AiStatusWidget({ data }) {
  const total = data.reduce((sum, item) => sum + Number(item.count || 0), 0);
  const topStatus = data[0]?.status || "No activity";

  return (
    <DashboardWidget title="AI conversations" subtitle="Current orchestration mix">
      <div className="aiStatusLayout">
        <div className="aiDonutPanel">
          {total ? (
            <>
              <ResponsiveContainer width="100%" height={230}>
                <PieChart>
                  <Pie
                    data={data}
                    dataKey="count"
                    nameKey="status"
                    innerRadius={72}
                    outerRadius={96}
                    paddingAngle={3}
                    stroke="none"
                  >
                    {data.map((item, index) => <Cell key={item.status} fill={aiStatusColors[index % aiStatusColors.length]} />)}
                  </Pie>
                  <Tooltip content={<ChartTooltip formatter={(value) => `${value} conversations`} />} />
                </PieChart>
              </ResponsiveContainer>
              <div className="donutCenter">
                <strong>{compact(total)}</strong>
                <span>Conversations</span>
              </div>
            </>
          ) : (
            <div className="aiEmpty">No AI conversation data yet</div>
          )}
        </div>
        <div className="aiStatusSide">
          <div className="aiSummaryCard">
            <span>Top status</span>
            <strong>{topStatus}</strong>
            <p>{total ? `${compact(total)} total conversations tracked` : "Waiting for orchestration activity"}</p>
          </div>
          <div className="aiStatusList">
            {data.map((item, index) => {
              const percent = total ? Math.round((item.count / total) * 100) : 0;
              return (
                <div className="aiStatusItem" key={item.status}>
                  <div>
                    <i style={{ background: aiStatusColors[index % aiStatusColors.length] }} />
                    <span>{item.status}</span>
                  </div>
                  <b>{item.count}</b>
                  <em>{percent}%</em>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </DashboardWidget>
  );
}

function UserDetailModal({ user, request, onClose }) {
  const { data, loading, error, reload } = useResource(() => request(adminRoutes.user(user.id)), [request, user.id]);
  const detail = data || {};
  const counts = detail.counts || {};
  const purchaseTotal = counts.purchaseAmount?.map((item) => money(item.amount, item.currency)).join(", ") || "₹0";
  const activeSpaces = (detail.spaces || []).filter((space) => space.isListning && !space.deletedAt);

  return createPortal(
    <div className="modalOverlay" onMouseDown={onClose}>
      <section className="userModal" onMouseDown={(event) => event.stopPropagation()} role="dialog" aria-modal="true">
        <header className="modalHeader">
          <div className="modalTitleBlock">
            <div className="modalUser">
              <UserRow user={detail.user || user} />
              {user.hasActiveListener ? <Badge tone="success">Listening</Badge> : null}
            </div>
            <p>{detail.user?.provider || user.provider || "user"} account · joined {formatDate(detail.user?.createdAt || user.createdAt)}</p>
          </div>
          <div className="modalActions">
            <button className="iconButton" onClick={reload} title="Reload user"><RefreshCw size={16} /></button>
            <button className="iconButton" onClick={onClose} title="Close"><CircleX size={18} /></button>
          </div>
        </header>

        {loading ? <div className="modalState"><div className="skel skelStrip" style={{ width: "80%" }} /></div> : null}
        {error ? <div className="modalState errorState"><strong>{error}</strong><button className="primaryButton" onClick={reload}>Retry</button></div> : null}

        {!loading && !error ? (
          <div className="modalBody">
            <section className="detailGrid">
              <DetailCard label="Spaces" value={counts.totalSpaces || 0} helper={`${counts.activeListeningSpaces || 0} actively listening`} />
              <DetailCard label="Total notes" value={counts.totalNotes || 0} helper={`${counts.stagedNotes || 0} staged, ${counts.publishedNotes || 0} published`} />
              <DetailCard label="Total tasks" value={counts.totalTasks || 0} helper={`${counts.stagedTasks || 0} staged, ${counts.publishedTasks || 0} published`} />
              <DetailCard label="Purchases" value={counts.purchases || 0} helper={purchaseTotal} />
              <DetailCard label="Conversations" value={counts.conversations || 0} helper={`${counts.summaries || 0} summaries`} />
              <DetailCard label="Plan" value={detail.subscription?.planCode || "none"} helper={detail.subscription?.status || "No subscription"} />
            </section>

            <section className="modalColumns">
              <div className="modalPanel">
                <h4>Active Listening Spaces</h4>
                <div className="miniList">
                  {activeSpaces.length ? activeSpaces.map((space) => (
                    <div key={space.id || space._id}>
                      <strong>{space.spacename}</strong>
                      <span>{space.description || "No description"}</span>
                    </div>
                  )) : <p className="mutedText">No active listener right now.</p>}
                </div>
              </div>
              <div className="modalPanel">
                <h4>Recent Purchases</h4>
                <div className="miniList">
                  {(detail.payments || []).length ? detail.payments.map((payment) => (
                    <div key={payment.id}>
                      <strong>{money(payment.amount, payment.currency)}</strong>
                      <span>{payment.planCode} · {titleCase(payment.status)} · {formatDate(payment.paidAt || payment.createdAt)}</span>
                    </div>
                  )) : <p className="mutedText">No purchases found.</p>}
                </div>
              </div>
            </section>
          </div>
        ) : null}
      </section>
    </div>,
    document.body,
  );
}

function DetailCard({ label, value, helper }) {
  return (
    <article className="detailCard">
      <span>{label}</span>
      <strong>{value}</strong>
      <p>{helper}</p>
    </article>
  );
}

function MiniChart({ data, valueKey, labelKey, valueFormatter }) {
  const max = Math.max(...data.map((item) => Number(item[valueKey]) || 0), 1);
  return (
    <div className="miniChart">
      {data.length ? data.map((item) => {
        const value = Number(item[valueKey]) || 0;
        return (
          <div className="miniBar" key={item[labelKey]} title={`${item[labelKey]} - ${valueFormatter(value)}`}>
            <div className="miniBarTrack"><i style={{ height: `${Math.max((value / max) * 100, value > 0 ? 8 : 2)}%` }} /></div>
            <span>{formatDay(item[labelKey])}</span>
          </div>
        );
      }) : <div className="emptyChart">No data for selected range</div>}
    </div>
  );
}

function UserRow({ user, compact }) {
  const source = user || {};
  const text = source.name || source.email || source.phone || "B";
  return (
    <div className={compact ? "userLine compact" : "userLine"}>
      <div className="avatar">{source.avatar ? <img src={source.avatar} alt="" /> : String(text).slice(0, 2).toUpperCase()}</div>
      <div>
        <strong>{source.name || "Unnamed user"}</strong>
        <span>{source.email || source.phone || "No contact"}</span>
      </div>
    </div>
  );
}

function Badge({ children, tone }) {
  const value = String(children || "").toLowerCase();
  const resolved = tone || (
    ["verified", "paid", "active", "success", "listening", "published"].includes(value) ? "success"
      : ["pending", "created", "attempted"].includes(value) ? "warning"
        : ["failed", "cancelled", "refunded", "inactive"].includes(value) ? "danger"
          : "neutral"
  );
  return <span className={`badge ${resolved}`}>{children}</span>;
}

function DataTable({ columns, rows }) {
  return (
    <div className="tableWrap">
      <table>
        <thead><tr>{columns.map((column) => <th key={column}>{column}</th>)}</tr></thead>
        <tbody>
          {rows.length ? rows.map((row, index) => {
            const cells = Array.isArray(row) ? row : row.cells;
            return (
              <tr
                className={Array.isArray(row) ? "" : row.className || ""}
                key={Array.isArray(row) ? index : row.key || index}
                onClick={Array.isArray(row) ? undefined : row.onClick}
                onKeyDown={Array.isArray(row) || !row.onClick ? undefined : (event) => {
                  if (event.key === "Enter" || event.key === " ") {
                    event.preventDefault();
                    row.onClick();
                  }
                }}
                role={Array.isArray(row) || !row.onClick ? undefined : "button"}
                tabIndex={Array.isArray(row) || !row.onClick ? undefined : 0}
              >
                {cells.map((cell, cellIndex) => <td key={cellIndex}>{cell}</td>)}
              </tr>
            );
          }) : <tr><td colSpan={columns.length} className="emptyCell">No records found</td></tr>}
        </tbody>
      </table>
    </div>
  );
}

function Pager({ pagination, setQuery, limit }) {
  if (!pagination) return null;
  const pageSize = pagination.limit || pagination.pageSize || limit || 10;
  const total = pagination.total || 0;
  const start = total ? (pagination.page - 1) * pageSize + 1 : 0;
  const end = Math.min(pagination.page * pageSize, total);
  return (
    <div className="pager">
      <span>{total ? `${start}–${end} of ${total}` : "No records"}</span>
      <div>
        <button className="iconButton" type="button" disabled={!pagination.hasPreviousPage} onClick={() => setQuery((query) => ({ ...query, page: query.page - 1 }))}><ChevronLeft size={18} /></button>
        <button className="iconButton" type="button" disabled={!pagination.hasNextPage} onClick={() => setQuery((query) => ({ ...query, page: query.page + 1 }))}><ChevronRight size={18} /></button>
      </div>
    </div>
  );
}
