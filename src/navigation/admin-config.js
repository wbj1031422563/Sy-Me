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

/** 条目是否被管理员停用 */
export function isEntryDisabled(entryId, config = readAdminConfig()) {
  return config.disabledEntries.includes(entryId);
}

/**
 * 过滤目录：屏蔽被停用条目。首页、场景库、工作区总览统一走这里，
 * 保证一处停用、全站消失。
 */
export function filterEnabledEntries(entries, config = readAdminConfig()) {
  if (!config.disabledEntries.length) return entries;
  return entries.filter((entry) => !config.disabledEntries.includes(entry.id));
}
