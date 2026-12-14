/**
 * 展厅轻量偏好。
 *
 * 只保存可重建的字符串配置，不保存本地模型、Blob URL、Three.js 对象或运行时状态。
 * 这样刷新页面后可以保留外观选择，同时不会把大资产写入 localStorage。
 */
export const SHOWROOM_PREFERENCES_STORAGE_KEY = "sy-me.showroom-preferences.v1";

const STRING_KEYS = ["showroomSkin", "stageSurface", "visualPreset", "shotId"];

function sanitizePreferences(value) {
  if (!value || typeof value !== "object") return {};
  return STRING_KEYS.reduce((result, key) => {
    if (typeof value[key] === "string" && value[key].length <= 80) {
      result[key] = value[key];
    }
    return result;
  }, {});
}

export function readShowroomPreferences() {
  if (typeof localStorage === "undefined") return {};
  try {
    return sanitizePreferences(JSON.parse(localStorage.getItem(SHOWROOM_PREFERENCES_STORAGE_KEY) || "null"));
  } catch {
    return {};
  }
}

export function writeShowroomPreferences(patch = {}) {
  if (typeof localStorage === "undefined") return;
  try {
    const next = { ...readShowroomPreferences() };
    STRING_KEYS.forEach((key) => {
      if (patch[key] === null) {
        delete next[key];
      } else if (typeof patch[key] === "string" && patch[key].length <= 80) {
        next[key] = patch[key];
      }
    });
    if (Object.keys(next).length === 0) {
      localStorage.removeItem(SHOWROOM_PREFERENCES_STORAGE_KEY);
      return;
    }
    next.savedAt = new Date().toISOString();
    localStorage.setItem(SHOWROOM_PREFERENCES_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // 偏好只是便利功能，存储失败不应影响展厅使用。
  }
}

export function clearShowroomPreferences() {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.removeItem(SHOWROOM_PREFERENCES_STORAGE_KEY);
  } catch {
    // 偏好清理失败不应阻断当前展厅恢复默认外观。
  }
}
