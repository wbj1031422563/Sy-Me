/**
 * 运行时动作验证器：判断「某个 spin 注册项是否真的在转、轴心是否漂移」。
 *
 * 把 E2E 排查 018/020 时的临时 console.log 探针正式化。帧差法对被罩壳
 * 半遮、表面近对称的细长件完全失效（收割态整机平移渗入 + 像素 diff 与
 * 噪声同量级，见 d60eb10 提交说明）；读节点姿态是唯一可靠信号：
 *
 *   - 在转：累计旋转角随帧单调增长（四元数连续变化）
 *   - 无漂移：子树**世界 bbox 中心**与初始值恒定。这是「原地自转」的直接
 *     定义——pivot 正确时轮子绕过轮心的轴线转，世界中心不动；pivot 错误
 *     时整个件绕错误支点公转，世界 bbox 中心画圆。
 *     注意不能用节点本地 position 当漂移指标：pivot:"center" 的
 *     P·R·P⁻¹ 会周期性重写本地 position（绕支点的圆周运动在父本地空间的
 *     表现），本地位置变化≠世界中心漂移。
 *
 * 用法（实验室页或任何挂载了动作的场景）：
 *   const verifier = createMotionVerifier(defId, entry);
 *   // 每次 tickPartMotions 后：
 *   const report = verifier.sample();       // 每帧调用，内部按窗口节流
 *   // 采样窗口满后 report = { spinning, driftMeters, driftRatio, rotatedRad, verdict }
 */

import * as THREE from "three";

const DEFAULT_WINDOW = 90;          // 采样帧数（~1.5s @60fps）
const MIN_ROTATED_RAD = 0.05;       // 窗口内累计角低于此值 = 没在转
const DRIFT_TOLERANCE_RATIO = 0.05; // 世界中心位移超过特征半径 5% = 漂移
const DRIFT_SAMPLE_EVERY = 6;       // 世界 bbox 每隔几帧测一次（全子树遍历贵）

/**
 * @param {string} defId 注册项 id（仅用于报告）
 * @param {{node: THREE.Object3D, basePosition?: THREE.Vector3}} entry
 *   collectPartMotionNodes 条目。basePosition（初始姿态快照）优先作漂移基准——
 *   pivot 模式下 position 每帧被 P·R·P⁻¹ 重写，首采样 position 可能落在
 *   任意相位上；基准姿态才是「静止位」。
 * @param {object} [options]
 * @param {number} [options.window] 采样窗口帧数
 */
export function createMotionVerifier(defId, entry, { window: windowSize = DEFAULT_WINDOW } = {}) {
  const node = entry?.node;
  if (!node) return null;
  const lastQuat = node.quaternion.clone();
  const featureRadius = featureRadiusOf(node);
  let samples = 0;
  let rotatedRad = 0;
  let maxDrift = 0;

  function featureRadiusOf(target) {
    const box = new THREE.Box3().setFromObject(target);
    return Math.max(box.getSize(new THREE.Vector3()).length() / 2, 1e-6);
  }

  // 漂移基准：节点当前世界 bbox 中心（调用方需在动作起转前创建验证器）
  const centerVec = new THREE.Vector3();
  const baseCenter = new THREE.Box3().setFromObject(node).getCenter(new THREE.Vector3());

  return {
    defId,
    /** 每帧调用；窗口未满返回 null，满了返回一次报告并自动重开窗口 */
    sample() {
      // 累计角：与上一帧四元数的夹角（pivot 模式四元数被覆写，直接差分）
      const q = node.quaternion;
      const angle = 2 * Math.acos(Math.min(1, Math.abs(lastQuat.dot(q))));
      rotatedRad += angle;
      lastQuat.copy(q);

      // 漂移：世界 bbox 中心偏离初始值（每几帧测一次，全子树遍历贵）
      if (samples % DRIFT_SAMPLE_EVERY === 0) {
        new THREE.Box3().setFromObject(node).getCenter(centerVec);
        maxDrift = Math.max(maxDrift, baseCenter.distanceTo(centerVec));
      }

      samples += 1;
      if (samples < windowSize) return null;

      const spinning = rotatedRad >= MIN_ROTATED_RAD;
      const driftRatio = maxDrift / featureRadius;
      const drifted = spinning && driftRatio > DRIFT_TOLERANCE_RATIO;
      const report = {
        defId,
        window: windowSize,
        rotatedRad,
        spinning,
        driftMeters: maxDrift,
        driftRatio,
        drifted,
        verdict: !spinning ? "idle" : drifted ? "drift" : "ok",
      };
      samples = 0;
      rotatedRad = 0;
      maxDrift = 0;
      return report;
    },
  };
}

/** verdict → 中文结论（实验室页直接展示） */
export function formatVerdict(report) {
  if (!report) return "采样中…";
  switch (report.verdict) {
    case "ok":
      return `✓ 在转，轴心稳定（窗口累计 ${report.rotatedRad.toFixed(2)} rad，漂移 ${(report.driftMeters * 100).toFixed(1)} cm）`;
    case "drift":
      return `⚠ 在转但轴心漂移（相对半径 ${(report.driftRatio * 100).toFixed(0)}%）——检查 pivot 设置`;
    case "idle":
      return "✗ 未检测到旋转——确认 match 命中节点、states 包含当前状态、rate > 0";
    default:
      return "采样中…";
  }
}
