import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { applyExplodeLevel, resetExplodePositions } from "./assembly-explode.js";

/**
 * 爆炸视图驱动：每帧把档位阻尼插值应用到各分件 group.position。
 * 档位为 0 时不干扰（位置保持在 CAD 原位）。
 */
export default function AssemblyExplodeDriver({
  modelRefs,
  modelIds = [],
  level = 0,
}) {
  const invalidate = useThree((state) => state.invalidate);
  const basePositionsRef = useRef(null);
  const dampStatesRef = useRef(new Map());
  const levelRef = useRef(level);

  useEffect(() => {
    levelRef.current = level;
  }, [level]);

  // 模型集合变化时重置基准位置与状态
  const signature = modelIds.join("|");
  useEffect(() => {
    basePositionsRef.current = null;
    dampStatesRef.current = new Map();
  }, [signature]);

  useFrame((_, delta) => {
    if (!modelRefs?.current || modelIds.length === 0) return;
    if (levelRef.current === 0) {
      if (dampStatesRef.current.size > 0) {
        resetExplodePositions(modelRefs.current, modelIds, getBasePositions());
        dampStatesRef.current = new Map();
      }
      return;
    }
    if (!basePositionsRef.current) {
      const bases = new Map();
      for (const id of modelIds) {
        const group = modelRefs.current.get(id);
        if (group) bases.set(id, [group.position.x, group.position.y, group.position.z]);
      }
      basePositionsRef.current = bases;
    }
    applyExplodeLevel(
      modelRefs.current,
      modelIds,
      levelRef.current,
      basePositionsRef.current,
      dampStatesRef.current,
      delta
    );
    invalidate();
  });

  function getBasePositions() {
    return basePositionsRef.current || new Map();
  }

  return null;
}
