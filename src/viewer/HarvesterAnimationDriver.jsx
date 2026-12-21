import { useEffect, useRef } from "react";
import { useFrame } from "@react-three/fiber";
import * as THREE from "three";
import {
  tickPartMotions,
  resetPartMotionState,
  setClipMotionBindings,
} from "./parts-motion.js";
import {
  bindClipMotions,
  tickClipMotions,
  disposeClipMotions,
} from "./part-clip-motions.js";

/**
 * 收获机动画适配器（支持多模型装配）。
 *
 * 三层驱动：
 * 0. K 帧绑定（part-clip-motions.js）：注册表声明 clip 字段且模型 GLB 内嵌
 *    同名动画片段时，走 AnimationMixer 播 K 帧（开合正/倒放），程序化层避让
 * 1. part-motion 注册表（parts-motion.js）：按 GS8239 分件内部节点名驱动
 *    拨禾轮 / 搅龙 / 卸粮筒回转 / 各盖板开合等真实铰接动作
 * 2. ANIM_* 命名约定节点（历史约定，保持兼容）
 * 3. 分件 id 兜底示意旋转（轮系 / 割台 / 卸粮）
 */
function collectAnimNodes(root) {
  const nodes = {
    wheels: [],
    headers: [],
    conveyors: [],
    unload: [],
  };
  if (!root) return nodes;
  root.traverse((node) => {
    const name = (node.name || "").toUpperCase();
    if (name.startsWith("ANIM_WHEEL")) nodes.wheels.push(node);
    if (name.startsWith("ANIM_HEADER")) nodes.headers.push(node);
    if (name.startsWith("ANIM_CONVEYOR")) nodes.conveyors.push(node);
    if (name.startsWith("ANIM_UNLOAD")) nodes.unload.push(node);
  });
  return nodes;
}

export default function HarvesterAnimationDriver({
  modelRefs,
  modelId,
  machine,
  modelIds = [],
  partMotionNodes = null,
  manualToggles = {},
  clipRegistry = null,
}) {
  const machineRef = useRef(machine);
  const cacheRef = useRef({ signature: "", named: null, fallback: null });
  const togglesRef = useRef(manualToggles);
  const clipBindingsRef = useRef(null);
  const clipSignatureRef = useRef("");

  useEffect(() => {
    machineRef.current = machine;
  }, [machine]);

  useEffect(() => {
    togglesRef.current = manualToggles;
  }, [manualToggles]);

  // K 帧绑定：注册表里声明了 clip 的动作，在模型 animations 就绪后建立
  useEffect(() => {
    if (!partMotionNodes || !clipRegistry) return undefined;
    // 签名必须包含每个注册项的模型根引用：画质档切换会热替换 GLB（L2↔web），
    // registry 的 key 集合不变但 root 已换新模型——只按 key 判重会跳过重绑，
    // mixer 继续驱动已卸载的旧模型（K 帧失效），程序化兜底随即用错误轴心
    // 接管新模型节点（拨禾轮立起绕 z 公转的“旋转中心错误”即源于此）。
    const signature = [...partMotionNodes.keys()].sort().join("|")
      + "#" + [...clipRegistry.entries()]
        .map(([id, reg]) => `${id}:${reg.root?.uuid ?? "noroot"}`)
        .sort()
        .join("|");
    if (signature === clipSignatureRef.current) return undefined;
    disposeClipMotions(clipBindingsRef.current);
    const bindings = bindClipMotions(partMotionNodes, clipRegistry);
    clipBindingsRef.current = bindings.size > 0 ? bindings : null;
    setClipMotionBindings(clipBindingsRef.current);
    clipSignatureRef.current = signature;
    return () => {
      disposeClipMotions(clipBindingsRef.current);
      clipBindingsRef.current = null;
      setClipMotionBindings(null);
    };
  }, [partMotionNodes, clipRegistry]);
  useFrame((_, delta) => {
    const refs = modelRefs?.current;
    if (!refs) return;

    // —— 0. K 帧动画（注册表 clip 字段命中模型内嵌动画时优先）——
    if (clipBindingsRef.current?.size > 0 && machineRef.current) {
      tickClipMotions(clipBindingsRef.current, {
        delta,
        machineState: machineRef.current.state,
        telemetry: machineRef.current.telemetry,
        manualToggles: togglesRef.current,
      });
    }

    // —— 1. 分件内部节点动作（真实建模节点；已绑 K 帧的注册项自动避让）——
    if (partMotionNodes && machineRef.current) {
      tickPartMotions(partMotionNodes, {
        delta,
        machineState: machineRef.current.state,
        telemetry: machineRef.current.telemetry,
        manualToggles: togglesRef.current,
        spinRate: machineRef.current.animation?.speed || 1,
      });
    }

    const ids = modelIds.length > 0 ? modelIds : (modelId ? [modelId] : [...refs.keys()]);
    const signature = ids.join("|");
    if (cacheRef.current.signature !== signature || !cacheRef.current.named) {
      const named = { wheels: [], headers: [], conveyors: [], unload: [] };
      const fallback = { wheels: [], headers: [], unload: [] };
      ids.forEach((id) => {
        const root = refs.get(id);
        if (!root) return;
        const collected = collectAnimNodes(root);
        named.wheels.push(...collected.wheels);
        named.headers.push(...collected.headers);
        named.conveyors.push(...collected.conveyors);
        named.unload.push(...collected.unload);

        const lower = String(id).toLowerCase();
        if (lower.includes("wheel") || lower.includes("018") || lower.includes("axle") || lower.includes("019")) {
          fallback.wheels.push(root);
        }
        if (lower.includes("header") || lower.includes("001") || lower.includes("feeder") || lower.includes("004")) {
          fallback.headers.push(root);
        }
        if (lower.includes("unload") || lower.includes("015")) {
          fallback.unload.push(root);
        }
      });
      cacheRef.current = { signature, named, fallback };
      resetPartMotionState();
    }

    const current = machineRef.current;
    if (!current) return;
    const state = current.state;
    const speed = current.telemetry?.speed || 0;
    const animationSpeed = current.animation?.speed || 1;
    const isDriving = state === "driving" || state === "harvesting";
    const isHarvesting = state === "harvesting";
    const rotation = delta * Math.max(speed, 0.6) * Math.max(animationSpeed, 0.2);

    // 兜底示意旋转只服务"单模型 + 无注册动作"的旧场景；分件装配模式下
    // 注册表（含 K 帧）已提供真实动作，整机级示意旋转会造成轨迹错乱，
    // 有 part-motion 注册动作时一律停用。
    const named = cacheRef.current.named;
    const fallback = cacheRef.current.fallback;
    const hasRegistryMotions = Boolean(partMotionNodes && partMotionNodes.size > 0);
    const useNamed = named.wheels.length + named.headers.length + named.conveyors.length + named.unload.length > 0;
    const useFallback = !hasRegistryMotions && !useNamed;

    if (isDriving) {
      if (useNamed || useFallback) {
        const wheels = useNamed ? named.wheels : fallback.wheels;
        wheels.forEach((node) => {
          if (useNamed) node.rotation.x += rotation;
          else node.rotation.y += rotation * 0.15;
        });
      }
    }
    if (isHarvesting) {
      if (useNamed || useFallback) {
        const headers = useNamed ? named.headers : fallback.headers;
        headers.forEach((node) => {
          if (useNamed) node.rotation.y += rotation * 1.3;
          else node.rotation.y += rotation * 0.08;
        });
        named.conveyors.forEach((node) => {
          node.rotation.z += rotation * 1.8;
        });
      }
    }

    const unloadTarget = state === "unloading" ? -Math.PI * 0.42 : 0;
    if (useNamed) {
      named.unload.forEach((node) => {
        node.rotation.z = THREE.MathUtils.damp(node.rotation.z, unloadTarget, 4, delta);
      });
    } else if (useFallback) {
      fallback.unload.forEach((node) => {
        node.rotation.y = THREE.MathUtils.damp(node.rotation.y, unloadTarget * 0.35, 3, delta);
      });
    }
  });

  return null;
}
