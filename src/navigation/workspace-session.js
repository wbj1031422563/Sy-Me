/**
 * 记录最近一次进入的产品页面。
 * 只保存路由和展示信息，不保存模型二进制或本地文件句柄，避免把大资产写进 localStorage。
 */
export const WORKSPACE_SESSION_STORAGE_KEY = "sy-me.workspace-session.v1";

const RESUMABLE_PREFIXES = ["/studio", "/tools/", "/viewer/"];

function isResumableRoute(route) {
  return typeof route === "string"
    && RESUMABLE_PREFIXES.some((prefix) => route.startsWith(prefix));
}

export function readWorkspaceSession() {
  if (typeof localStorage === "undefined") return null;
  try {
    const saved = JSON.parse(localStorage.getItem(WORKSPACE_SESSION_STORAGE_KEY) || "null");
    if (!saved || typeof saved !== "object" || !isResumableRoute(saved.route)) return null;
    return saved;
  } catch {
    return null;
  }
}

export function rememberWorkspaceSession({ route, label, detail = "本地工作区" } = {}) {
  if (!isResumableRoute(route) || typeof localStorage === "undefined") return;
  try {
    localStorage.setItem(WORKSPACE_SESSION_STORAGE_KEY, JSON.stringify({
      route,
      label: label || route,
      detail,
      savedAt: new Date().toISOString(),
    }));
  } catch {
    // 最近入口只是便利功能，存储失败不应影响页面使用。
  }
}

export function clearWorkspaceSession() {
  if (typeof localStorage === "undefined") return;
  localStorage.removeItem(WORKSPACE_SESSION_STORAGE_KEY);
}

