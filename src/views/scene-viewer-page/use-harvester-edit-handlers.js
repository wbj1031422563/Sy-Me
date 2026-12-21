import { useCallback } from "react";

// 融合页编辑回调（镜头 / 热点 / 巡演 / 漆面方案 / 模型槽位）。
// 全部走同一模式：immutable patch scene + runtime dispatch，与 AssetWorkbench
// 的编辑面板回调同构。scene 与 runtime 由 harvester-page 注入。
export function useHarvesterEditHandlers({
  scene,
  setScene,
  runtimeRef,
  setMessage,
  guide,
  setEditingShotId,
  setSelectedHotspotId,
  setSelectedVariantId,
  setSelectedModelId,
}) {
  const patchScene = useCallback((updater) => {
    setScene((previous) => (previous ? updater(previous) : previous));
  }, [setScene]);

  // ---- 镜头预设编辑 ----
  const selectEditingShot = useCallback((shotId) => {
    setEditingShotId(shotId);
    if (!guide.playableIds.includes(shotId)) return;
    runtimeRef.current?.dispatch({ type: "autoplay/set", payload: { value: false } });
    runtimeRef.current?.dispatch({ type: "shot/set", payload: { id: shotId } });
  }, [guide, runtimeRef, setEditingShotId]);

  const updateEditingShot = useCallback((shotId, patchShot) => {
    patchScene((previous) => ({
      ...previous,
      shots: (previous.shots || []).map((shot) => (
        shot.id === shotId ? { ...shot, ...patchShot } : shot
      )),
    }));
  }, [patchScene]);

  const addEditingShot = useCallback((reference) => {
    const shots = scene?.shots || [];
    const existingIds = new Set(shots.map((shot) => shot.id));
    let index = shots.length + 1;
    let id = `custom-shot-${index}`;
    while (existingIds.has(id)) {
      index += 1;
      id = `custom-shot-${index}`;
    }
    const nextShot = {
      id,
      label: `自定义镜头 ${index}`,
      position: [...(reference?.position || [8, 4, 10])],
      target: [...(reference?.target || [0, 1, 0])],
      durationMs: reference?.durationMs ?? 1200,
    };
    patchScene((previous) => ({ ...previous, shots: [...(previous.shots || []), nextShot] }));
    setEditingShotId(id);
    setMessage(`已新增「${nextShot.label}」，可继续编辑位置与观察目标。`);
  }, [patchScene, scene, setEditingShotId, setMessage]);

  const removeEditingShot = useCallback((shotId) => {
    const shots = scene?.shots || [];
    if (shots.length <= 1) {
      setMessage("至少保留一个镜头预设。");
      return;
    }
    const remaining = shots.filter((shot) => shot.id !== shotId);
    const nextShotId = remaining[0].id;
    patchScene((previous) => ({
      ...previous,
      shots: remaining,
      camera: { ...previous.camera, defaultShot: previous.camera?.defaultShot === shotId ? nextShotId : previous.camera?.defaultShot },
    }));
    setEditingShotId(nextShotId);
    setMessage("已移除镜头预设。");
  }, [patchScene, scene, setEditingShotId, setMessage]);

  // ---- 热点编辑 ----
  const updateHotspot = useCallback((hotspotId, patchHotspot) => {
    patchScene((previous) => ({
      ...previous,
      hotspots: (previous.hotspots || []).map((spot) => (
        spot.id === hotspotId ? { ...spot, ...patchHotspot } : spot
      )),
    }));
  }, [patchScene]);

  const addHotspot = useCallback(() => {
    const hotspots = scene?.hotspots || [];
    const existingIds = new Set(hotspots.map((spot) => spot.id));
    let index = hotspots.length + 1;
    let id = `hotspot-${index}`;
    while (existingIds.has(id)) {
      index += 1;
      id = `hotspot-${index}`;
    }
    const nextHotspot = {
      id,
      label: `热点 ${index}`,
      anchor: "object",
      offset: [0, 1.6, 0],
      shotId: scene?.camera?.defaultShot || scene?.shots?.[0]?.id,
      panel: {
        title: `热点 ${index}`,
        body: "在此填写产品讲解文案。",
      },
    };
    patchScene((previous) => ({ ...previous, hotspots: [...(previous.hotspots || []), nextHotspot] }));
    setSelectedHotspotId(id);
    setMessage(`已新增热点「${nextHotspot.label}」。`);
  }, [patchScene, scene, setSelectedHotspotId, setMessage]);

  const removeHotspot = useCallback((hotspotId) => {
    patchScene((previous) => ({
      ...previous,
      hotspots: (previous.hotspots || []).filter((spot) => spot.id !== hotspotId),
    }));
    setSelectedHotspotId((current) => (current === hotspotId ? null : current));
    setMessage("已删除热点。");
  }, [patchScene, setSelectedHotspotId, setMessage]);

  // ---- 巡演顺序编辑 ----
  const updateTour = useCallback((patchTour) => {
    patchScene((previous) => {
      const nextTour = {
        enabled: true,
        loop: true,
        intervalMs: 3800,
        autoStart: false,
        shotIds: (previous.shots || []).map((shot) => shot.id),
        ...(previous.tour || {}),
        ...patchTour,
      };
      return { ...previous, tour: nextTour };
    });
  }, [patchScene]);

  const moveTourShot = useCallback((index, direction) => {
    patchScene((previous) => {
      const shotIds = Array.isArray(previous.tour?.shotIds) && previous.tour.shotIds.length
        ? [...previous.tour.shotIds]
        : (previous.shots || []).map((shot) => shot.id);
      const target = index + direction;
      if (target < 0 || target >= shotIds.length) return previous;
      const next = [...shotIds];
      const [item] = next.splice(index, 1);
      next.splice(target, 0, item);
      return {
        ...previous,
        tour: {
          enabled: true,
          loop: true,
          intervalMs: previous.tour?.intervalMs ?? 3800,
          autoStart: Boolean(previous.tour?.autoStart),
          ...previous.tour,
          shotIds: next,
        },
      };
    });
  }, [patchScene]);

  // ---- 漆面方案编辑 ----
  const setVariant = useCallback((variantId) => {
    runtimeRef.current?.dispatch({ type: "variant/set", payload: { id: variantId } });
    patchScene((previous) => ({ ...previous, defaultVariant: variantId }));
  }, [patchScene, runtimeRef]);

  const selectEditingVariant = useCallback((variantId) => {
    setSelectedVariantId(variantId);
    runtimeRef.current?.dispatch({ type: "variant/set", payload: { id: variantId } });
  }, [runtimeRef, setSelectedVariantId]);

  const updateVariant = useCallback((variantId, patchVariant) => {
    patchScene((previous) => ({
      ...previous,
      materialVariants: (previous.materialVariants || []).map((variant) =>
        variant.id === variantId ? { ...variant, ...patchVariant } : variant
      ),
    }));
  }, [patchScene]);

  const addVariant = useCallback((variant) => {
    patchScene((previous) => ({
      ...previous,
      materialVariants: [...(previous.materialVariants || []), variant],
    }));
    runtimeRef.current?.dispatch({ type: "variant/set", payload: { id: variant.id } });
  }, [patchScene, runtimeRef]);

  const removeVariant = useCallback((variantId) => {
    patchScene((previous) => {
      const variants = (previous.materialVariants || []).filter((variant) => variant.id !== variantId);
      if (variants.length === 0) return previous;
      return {
        ...previous,
        materialVariants: variants,
        defaultVariant: previous.defaultVariant === variantId ? variants[0].id : previous.defaultVariant,
      };
    });
  }, [patchScene]);

  const setDefaultVariant = useCallback((variantId) => {
    patchScene((previous) => ({ ...previous, defaultVariant: variantId }));
    runtimeRef.current?.dispatch({ type: "variant/set", payload: { id: variantId } });
  }, [patchScene, runtimeRef]);

  // ---- 模型槽位编辑 ----
  const selectEditingModel = useCallback((modelId) => {
    setSelectedModelId(modelId);
  }, [setSelectedModelId]);

  const updateModel = useCallback((modelId, patchModel) => {
    patchScene((previous) => ({
      ...previous,
      models: (previous.models || []).map((model) =>
        model.id === modelId ? { ...model, ...patchModel } : model
      ),
    }));
  }, [patchScene]);

  const resetModelTransform = useCallback((modelId) => {
    patchScene((previous) => ({
      ...previous,
      models: (previous.models || []).map((model) =>
        model.id === modelId
          ? { ...model, position: [0, 0, 0], rotation: [0, 0, 0], scale: 1 }
          : model
      ),
    }));
  }, [patchScene]);

  return {
    selectEditingShot,
    updateEditingShot,
    addEditingShot,
    removeEditingShot,
    updateHotspot,
    addHotspot,
    removeHotspot,
    updateTour,
    moveTourShot,
    setVariant,
    selectEditingVariant,
    updateVariant,
    addVariant,
    removeVariant,
    setDefaultVariant,
    selectEditingModel,
    updateModel,
    resetModelTransform,
  };
}
