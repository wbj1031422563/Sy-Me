import * as THREE from "three";

/**
 * K 帧动画绑定层：把 GLB 内嵌动画片段（gltf.animations）接到部件动作注册表。
 *
 * 约定（与建模同事）：
 * - 一个动作一个 clip，clip.name 用真实动作名（如 "卸粮筒展开"），
 *   注册表用 clip 字段引用该名字
 * - 开合类动作从"闭合"姿态 K 到"打开"姿态；关闭 = 倒放（timeScale -1）
 * - K 帧节点名保持 CAD 原名——clip 缺失时程序化动作（parts-motion.js）可按
 *   同一批节点兜底
 *
 * 切换逻辑：
 *   模型加载 → gltf.animations 自动解析（GLTFLoader 已有行为）
 *   → bindClipMotions 按注册表 clip 名建 AnimationAction
 *   → 每帧 tickClipMotions 按机器状态算目标档位（复用 resolveMotionTarget 语义）
 *   → 开合类：目标 1 正放、0 倒放，播完 clamp 停住；循环类（spin 源）持续播放
 *   → 找不到 clip 的注册项不绑定，由程序化层兜底，页面不报错
 */

/** 单条注册项的 clip 绑定（按 def.clip 名匹配，支持数个别名） */
function findClip(animations, names) {
  const list = Array.isArray(names) ? names : [names];
  for (const name of list) {
    const hit = animations.find(
      (clip) => clip.name === name || clip.name.includes(name)
    );
    if (hit) return hit;
  }
  return null;
}

/**
 * 建立注册表 ↔ AnimationMixer 绑定。
 * @param {Map<string, object[]>} byDefId parts-motion 的收集结果（提供 def + modelId）
 * @param {Map<string, {root: THREE.Object3D, animations: THREE.AnimationClip[]}>} modelClips
 *        每个分件 id → 模型根 + 动画数组（由调用方从 gltf 缓存传入）
 * @returns {Map<string, {def, mixer, action, kind, loop}>} defId → 绑定
 */
export function bindClipMotions(byDefId, modelClips) {
  const bindings = new Map();
  if (!byDefId || !modelClips) return bindings;
  for (const [defId, entries] of byDefId) {
    const def = entries[0]?.def;
    if (!def?.clip) continue;
    const modelId = def.modelId;
    const source = modelId ? modelClips.get(modelId) : null;
    if (!source?.animations?.length) continue;
    const clip = findClip(source.animations, def.clip);
    if (!clip) continue;

    const mixer = new THREE.AnimationMixer(source.root);
    const action = mixer.clipAction(clip);
    const loop = def.kind === "spin";
    if (loop) {
      action.loop = THREE.LoopRepeat;
    } else {
      // 开合类：一次播放，播完停在末帧（倒放时停在首帧）
      action.loop = THREE.LoopOnce;
      action.clampWhenFinished = true;
    }
    action.play();
    action.enabled = false; // 初始停用，tick 时按目标档位启用
    mixer.update(0);
    bindings.set(defId, { def, mixer, action, kind: def.kind, loop });
  }
  return bindings;
}

/**
 * 每帧推进 clip 绑定。语义与程序化层一致：
 * - spin：states 命中 → 正常播放，否则停用（保留相位）
 * - hinge：目标档位 > 0.5 → 正放（timeScale +1），≤ 0.5 → 倒放；用
 *   action.paused + timeScale 实现"播完停住、可倒回"，不做插值（K 帧自带缓动）
 */
export function tickClipMotions(bindings, { delta, machineState, telemetry, manualToggles }) {
  void telemetry;
  if (!bindings || bindings.size === 0) return;
  for (const { def, mixer, action, loop } of bindings.values()) {
    // 与 parts-motion.resolveMotionTarget 同语义（manual 优先，其后 states）
    const target = def.manual
      ? manualToggles?.[def.id]
        ? 1
        : 0
      : def.states?.includes(machineState)
        ? 1
        : 0;
    if (loop) {
      // 循环类：命中状态就转，退出状态立即停（相位保留，下次继续）
      action.enabled = target > 0;
      if (target > 0) mixer.update(delta);
      continue;
    }
    // 开合类
    action.enabled = true;
    const finishedAtEnd = action.time >= clipDuration(action) - 1e-4;
    const finishedAtStart = action.time <= 1e-4;
    if (target > 0.5) {
      if (finishedAtEnd) {
        action.paused = true; // 已到打开位，停住
      } else {
        action.paused = false;
        action.timeScale = 1; // 正向播到打开
      }
    } else {
      if (finishedAtStart) {
        action.paused = true; // 已回闭合位，停住
      } else {
        action.paused = false;
        action.timeScale = -1; // 倒放回闭合
      }
    }
    mixer.update(delta);
  }
}

function clipDuration(action) {
  return action.getClip().duration;
}

/** 释放全部绑定（模型切换时调用） */
export function disposeClipMotions(bindings) {
  if (!bindings) return;
  for (const { mixer, action } of bindings.values()) {
    action.stop();
    mixer.stopAllAction();
  }
  bindings.clear();
}
