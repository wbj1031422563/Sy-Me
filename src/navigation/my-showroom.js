/**
 * 「我的展台」——记录用户自己的模型偏好，替代示例模型作为展厅默认开场。
 *
 * 设计约束（与 showroom-preferences.js 一致）：
 * - 只存元数据（文件名、大小、数量、数量、保存时间），不存 blob URL 或文件句柄
 *   ——句柄刷新后必然失效，恢复时要用户重新选择文件，但配置和开场流程已经就位
 * - 不存模型二进制，localStorage 保持轻量
 *
 * mode:
 * - "mine"     ：进入展厅优先回到我的模型流程（默认）
 * - "showcase" ：进入展厅优先打开产品展台（收获机装配）
 */
export const MY_SHOWROOM_STORAGE_KEY = "sy-me.my-showroom.v1";

function sanitize(value) {
  if (!value || typeof value !== "object") return {};
  const result = {};
  if (value.mode === "mine" || value.mode === "showcase") result.mode = value.mode;
  if (typeof value.modelName === "string" && value.modelName.length <= 120) {
    result.modelName = value.modelName;
  }
  if (typeof value.modelCount === "number" && value.modelCount >= 1 && value.modelCount <= 99) {
    result.modelCount = Math.round(value.modelCount);
  }
  if (typeof value.totalMB === "number" && value.totalMB >= 0 && value.totalMB <= 100000) {
    result.totalMB = value.totalMB;
  }
  if (typeof value.savedAt === "string" && value.savedAt.length <= 40) {
    result.savedAt = value.savedAt;
  }
  return result;
}

export function readMyShowroom() {
  if (typeof localStorage === "undefined") return null;
  try {
    const parsed = sanitize(JSON.parse(localStorage.getItem(MY_SHOWROOM_STORAGE_KEY) || "null"));
    return Object.keys(parsed).length ? parsed : null;
  } catch {
    return null;
  }
}

export function writeMyShowroom(patch = {}) {
  if (typeof localStorage === "undefined") return;
  try {
    const next = { ...readMyShowroom(), ...sanitize(patch) };
    if (!next.mode && !next.modelName) {
      localStorage.removeItem(MY_SHOWROOM_STORAGE_KEY);
      return;
    }
    localStorage.setItem(MY_SHOWROOM_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // 偏好只是便利功能，存储失败不应影响展厅使用。
  }
}

/** 加载本地模型成功后调用：记录"我的模型"元信息并把开场方式切到 mine */
export function rememberMyModels(files) {
  if (!files?.length) return;
  const totalMB = files.reduce((sum, file) => sum + (file.size || 0), 0) / 1048576;
  writeMyShowroom({
    mode: "mine",
    modelName: files.length > 1 ? `${files[0].name} 等 ${files.length} 件` : files[0].name,
    modelCount: files.length,
    totalMB: Math.round(totalMB * 10) / 10,
    savedAt: new Date().toISOString(),
  });
}

/** 切回产品展台开场时调用：保留模型元信息，仅改开场方式 */
export function preferProductShowroom() {
  writeMyShowroom({ mode: "showcase" });
}

export function clearMyShowroom() {
  if (typeof localStorage === "undefined") return;
  try {
    localStorage.removeItem(MY_SHOWROOM_STORAGE_KEY);
  } catch {
    // 清理失败不应阻断页面。
  }
}
