export const DEFAULT_ADMIN_API_BASE_URL =
  import.meta.env.VITE_BUDDY_ADMIN_API_URL ||
  "https://buddy-node-backend-710178903619.asia-south1.run.app/api/v1/admin";

export const API_STORAGE_KEYS = {
  adminKey: "buddyAdminKey",
};

export const normalizeApiBaseUrl = (url) => String(url || "").trim().replace(/\/+$/, "");

export const buildQuery = (query) => {
  const params = new URLSearchParams(
    Object.entries(query || {}).filter(([, value]) => value !== "" && value !== "all" && value !== undefined && value !== null),
  );
  return params.toString();
};

export const withQuery = (path, query) => {
  const queryString = buildQuery(query);
  return queryString ? `${path}?${queryString}` : path;
};

export const adminRoutes = {
  behaviour: (query) => withQuery("/analytics/behaviour", query),
  analytics: (query) => withQuery("/analytics", query),
  overview: (query) => withQuery("/overview", query),
  users: (query) => withQuery("/users", query),
  user: (id) => `/users/${id}`,
  payments: (query) => withQuery("/payments", query),
  payment: (id) => `/payments/${id}`,
  plans: () => "/plans",
  plan: (id) => `/plans/${id}`,
  aiLayer: () => "/ai-layer",
};
