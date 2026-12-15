/**
 * 全局管理配置 —— 管理员在 /studio/admin 设置的站点级默认值。
 *
 * 只存"决策"（哪些条目启用、默认画质档），不存资产本体或运行时状态。
 * 单键存储 + 手动订阅：页面在自己关心的分片变化时重读即可，
 * 不引入全局状态库。
 */
export const ADMIN_CONFIG_STORAGE_KEY = "sy-me.admin-config.v1";

/**
 * 管理配置结构：
 * {
 *   disabledEntries: string[],   // 停用的展厅条目 id（首页/场景库/路由全屏蔽）
 *   defaultThemeId: string|null, // 站点默认主题（null = 用内置默认）
 *   defaultQualityTier: "auto"|"high"|"balanced"|"performance",
 *   disableAdaptiveLod: boolean, // 禁用 L2 低模自动切换（强制原始模型）
 *   updatedAt: string,
 * }
 */
const EMPTY_CONFIG = Object.freeze({
  disabledEntries: [],
  defaultThemeId: null,
  defaultQualityTier: "auto",
  disableAdaptiveLod: false,
});

const LISTENERS = new Set();

function sanitize(raw) {
  if (!raw || typeof raw !== "object") return { ...EMPTY_CONFIG };
  const disabled = Array.isArray(raw.disabledEntries)
    ? [...new Set(raw.disabledEntries.filter((id) => typeof id === "string" && id.length <= 64))]
    : [];
  return {
    disabledEntries: disabled,
    defaultThemeId: typeof raw.defaultThemeId === "string" && raw.defaultThemeId.length <= 32
      ? raw.defaultThemeId
      : null,
    defaultQualityTier: ["high", "balanced", "performance"].includes(raw.defaultQualityTier)
      ? raw.defaultQualityTier
      : "auto",
    disableAdaptiveLod: raw.disableAdaptiveLod === true,
    // 管理痕迹（不参与 UI 展示契约）透传，供基线合并判断"本机是否有显式配置"
    ...(typeof raw.updatedAt === "string" && raw.updatedAt.length <= 40 ? { updatedAt: raw.updatedAt } : {}),
  };
}

let snapshotCache = null;

export function readAdminConfig() {
  if (typeof localStorage === "undefined") return { ...EMPTY_CONFIG };
  try {
    const raw = JSON.parse(localStorage.getItem(ADMIN_CONFIG_STORAGE_KEY) || "null");
    const next = sanitize(raw);
    // useSyncExternalStore 要求 getSnapshot 返回稳定引用：值不变时复用缓存对象
    if (snapshotCache && JSON.stringify(snapshotCache) === JSON.stringify(next)) {
      return snapshotCache;
    }
    snapshotCache = next;
    return next;
  } catch {
    return snapshotCache || { ...EMPTY_CONFIG };
  }
}

export function writeAdminConfig(patch = {}) {
  if (typeof localStorage === "undefined") return;
  const current = readAdminConfig();
  const next = sanitize({ ...current, ...patch });
  try {
    next.updatedAt = new Date().toISOString();
    localStorage.setItem(ADMIN_CONFIG_STORAGE_KEY, JSON.stringify(next));
    snapshotCache = sanitize(next); // 与下次 getSnapshot 的比较基线保持一致
  } catch {
    // 配置属于便利功能，写入失败不应阻断页面。
  }
  LISTENERS.forEach((listener) => {
    try { listener(next); } catch { /* 单个订阅者异常不扩散 */ }
  });
  return next;
}

export function subscribeAdminConfig(listener) {
  LISTENERS.add(listener);
  return () => LISTENERS.delete(listener);
}

/**
 * 服务端基线：public/admin-config.json（可选，404 时静默跳过）。
 *
 * 用途：交付机上把"停用哪些 Demo、默认主题、画质档"作为文件随构建分发，
 * 多台设备无需逐台手动设置。合并规则——远端只填本地未设置的键，
 * 管理员在本机的显式修改（含"恢复默认"）优先于基线。
 */
const REMOTE_BASELINE_URL = "/admin-config.json";
let baselineLoaded = false;

export async function loadAdminBaseline(fetchImpl = fetch) {
  if (baselineLoaded || typeof localStorage === "undefined") return readAdminConfig();
  baselineLoaded = true;
  try {
    const response = await fetchImpl(REMOTE_BASELINE_URL, { cache: "no-cache" });
    if (!response.ok) return readAdminConfig();
    const raw = await response.json();
    const baseline = sanitize(raw);
    // 口令独立于配置合并：只认基线声明，不接受本地覆写（本地存储可被访客篡改）
    if (typeof raw?.adminPasscode === "string" && raw.adminPasscode.length <= 64) {
      baselinePasscode = raw.adminPasscode;
    }
    const local = readAdminConfig();
    // 本地存在"管理痕迹"（updatedAt）则本机配置优先，否则整份基线作为初始值
    const hasLocalEdits = Boolean(local.updatedAt);
    const merged = hasLocalEdits
      ? {
        ...local,
        disabledEntries: local.disabledEntries.length ? local.disabledEntries : baseline.disabledEntries,
        defaultThemeId: local.defaultThemeId ?? baseline.defaultThemeId,
        defaultQualityTier: local.defaultQualityTier !== "auto" ? local.defaultQualityTier : baseline.defaultQualityTier,
        disableAdaptiveLod: local.disableAdaptiveLod || baseline.disableAdaptiveLod,
      }
      : baseline;
    const changed = JSON.stringify(merged) !== JSON.stringify(local);
    if (changed) {
      try {
        // 基线合并不写 updatedAt：那是"管理员本机修改"的标记，
        // 误标会让这台设备从此不再采纳新下发的基线。
        localStorage.setItem(ADMIN_CONFIG_STORAGE_KEY, JSON.stringify(merged));
        snapshotCache = null; // 下次 getSnapshot 重建
        LISTENERS.forEach((listener) => {
          try { listener(readAdminConfig()); } catch { /* 单个订阅者异常不扩散 */ }
        });
      } catch { /* 存储不可写时基线只对本会话生效 */ }
    }
  } catch {
    // 基线文件不存在或格式错误：完全无感，走本地配置。
  }
  return readAdminConfig();
}

/** 条目是否被管理员停用 */
export function isEntryDisabled(entryId, config = readAdminConfig()) {
  return config.disabledEntries.includes(entryId);
}

/* ---- 管理中枢访问控制 ----
 *
 * 口令来源优先级：基线文件的 adminPasscode > 开发默认（空 = 免验证）。
 * 空口令 = 不设防，开发环境零摩擦；交付机上在 admin-config.json 里
 * 配置 adminPasscode 后，进入管理中枢需输口令（会话内记住一次）。
 * 口令比对在前端进行——这是防误触的门槛，不是安全边界；
 * 真正的敏感操作永远不放在浏览器里。
 */
const DEV_DEFAULT_PASSCODE = "";
const SESSION_UNLOCK_KEY = "sy-me.admin-unlocked.v1";
let baselinePasscode = null; // loadAdminBaseline 抓取，null = 基线未声明

export function getAdminPasscode() {
  if (typeof window === "undefined") return DEV_DEFAULT_PASSCODE;
  if (typeof window.__ADMIN_PASSCODE__ === "string") return window.__ADMIN_PASSCODE__;
  return baselinePasscode ?? DEV_DEFAULT_PASSCODE;
}

export function isSessionUnlocked() {
  if (typeof sessionStorage === "undefined") return true;
  if (!getAdminPasscode()) return true;
  return sessionStorage.getItem(SESSION_UNLOCK_KEY) === "1";
}

export function verifyAdminPasscode(input) {
  const expected = getAdminPasscode();
  if (!expected) return true;
  if (typeof input !== "string" || input !== expected) return false;
  try { sessionStorage.setItem(SESSION_UNLOCK_KEY, "1"); } catch { /* 隐私模式下只对本次渲染生效 */ }
  return true;
}

export function lockAdminSession() {
  try { sessionStorage.removeItem(SESSION_UNLOCK_KEY); } catch { /* 忽略 */ }
}

/**
 * 过滤目录：屏蔽被停用条目。首页、场景库、工作区总览统一走这里，
 * 保证一处停用、全站消失。
 */
export function filterEnabledEntries(entries, config = readAdminConfig()) {
  if (!config.disabledEntries.length) return entries;
  return entries.filter((entry) => !config.disabledEntries.includes(entry.id));
}
