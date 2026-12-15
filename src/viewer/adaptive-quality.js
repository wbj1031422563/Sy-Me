import { readAdminConfig } from "../navigation/admin-config.js";

export const QUALITY_TIER_LABELS = Object.freeze({
  high: "高质量",
  balanced: "平衡优化",
  performance: "性能优先",
});

/**
 * 根据浏览器可见的硬件信息选择首帧画质。
 *
 * 这里只决定“首次进入”使用的档位，后续仍由运行时 FPS / Draw Call /
 * 三角面采样自动升降级；没有硬件信息时保持原来的高质量默认值。
 */
export function getInitialQualityTier(scene, navigatorLike = globalThis.navigator) {
  const requested = scene?.renderer?.initialQualityTier;
  if (requested === "performance" || requested === "balanced" || requested === "high") {
    return requested;
  }

  // 管理中枢的站点级画质策略：固定档覆盖硬件探测。
  try {
    const adminTier = readAdminConfig().defaultQualityTier;
    if (adminTier === "performance" || adminTier === "balanced" || adminTier === "high") {
      return adminTier;
    }
  } catch { /* 存储异常时继续走硬件探测 */ }

  const deviceMemory = Number(navigatorLike?.deviceMemory);
  const hardwareConcurrency = Number(navigatorLike?.hardwareConcurrency);
  const modelCount = Number.isFinite(scene?.modelCount)
    ? scene.modelCount
    : Array.isArray(scene?.models)
      ? scene.models.length
      : 0;
  const heavyScene = modelCount >= 8;
  const lowMemory = Number.isFinite(deviceMemory) && deviceMemory > 0 && deviceMemory <= 2;
  const limitedMemory = Number.isFinite(deviceMemory) && deviceMemory > 0 && deviceMemory <= 4;
  const limitedCpu = Number.isFinite(hardwareConcurrency) && hardwareConcurrency > 0 && hardwareConcurrency <= 4;

  if (lowMemory || (heavyScene && limitedMemory && limitedCpu)) return "performance";
  if (limitedMemory || limitedCpu || (heavyScene && hardwareConcurrency > 0 && hardwareConcurrency <= 6)) {
    return "balanced";
  }
  return "high";
}

export function nextQualityTier(currentTier, stats, counters = { down: 0, up: 0 }) {
  const fps = Number.isFinite(stats?.fps) ? stats.fps : 60;
  const triangles = Number.isFinite(stats?.triangles) ? stats.triangles : 0;
  const calls = Number.isFinite(stats?.calls) ? stats.calls : 0;
  const textures = Number.isFinite(stats?.textures) ? stats.textures : 0;
  const severe = fps < 30 || triangles > 12000000 || calls > 1800 || textures > 600;
  const heavy = fps < 45 || triangles > 5000000 || calls > 800 || textures > 250;
  const smooth = fps >= 52 && triangles < 4500000 && calls < 700 && textures < 220;
  let nextTier = currentTier;
  let down = counters.down || 0;
  let up = counters.up || 0;

  if (severe) {
    down += 1;
    up = 0;
    if (down >= 2) nextTier = currentTier === "high" ? "balanced" : "performance";
  } else if (heavy) {
    down += 1;
    up = 0;
    if (down >= 3 && currentTier === "high") nextTier = "balanced";
  } else if (smooth) {
    up += 1;
    down = 0;
    if (up >= 6) nextTier = currentTier === "performance" ? "balanced" : "high";
  } else {
    down = 0;
    up = 0;
  }

  return { tier: nextTier, counters: { down, up } };
}

/**
 * 模型 LOD 决策：仅在「自适应开启 + 性能档」时切到 L2 低模地址。
 * 非破坏式 —— 调用方每次从原始 scene 重算，升档后自动回到 L1。
 */
export function resolveModelLodUrl(model, { tier = "high", adaptive = true } = {}) {
  // 管理中枢禁用 L2 切换时，任何档位都保持原始高模。
  try {
    if (readAdminConfig().disableAdaptiveLod) return model?.url;
  } catch { /* 存储异常时按原有策略 */ }
  if (adaptive && tier === "performance" && model?.lodL2Url) return model.lodL2Url;
  return model?.url;
}

export function applyQualityTier(scene, tier) {
  if (!scene || tier === "high") return scene;
  const originalDpr = scene.renderer?.dpr || [1, 1.5];
  const dpr = tier === "performance"
    ? [0.75, 0.9]
    : [0.9, Math.min(originalDpr[1] || 1.1, 1.1)];
  const baseEffects = scene.effects || {};
  const baseParticles = scene.particles || {};
  const performanceEffects = {
    ...baseEffects,
    enabled: tier !== "performance",
    multisampling: 0,
    smaa: { enabled: tier !== "performance" },
    bloom: { ...baseEffects.bloom, enabled: false },
    noise: { ...baseEffects.noise, enabled: false, opacity: 0 },
    vignette: tier === "performance" ? { ...baseEffects.vignette, enabled: false } : baseEffects.vignette,
  };
  const baseEnvironment = scene.environment || {};
  const performanceEnvironment = {
    ...baseEnvironment,
    contactShadow: false,
  };

  return {
    ...scene,
    renderer: {
      ...scene.renderer,
      dpr,
      shadows: false,
    },
    environment: performanceEnvironment,
    effects: performanceEffects,
    particles: { ...baseParticles, enabled: false, count: 0 },
  };
}
