import { useCallback } from "react";
import {
  HARVESTER_ASSEMBLY_MODES,
  applyHarvesterMeshDetail,
} from "../../scenes/presets/harvester-preset.js";
import {
  SHOWROOM_SKINS,
  PRODUCT_STUDIO_SKIN,
  applyShowroomSkin,
} from "../../features/showroom-props/showroom-skins.js";
import {
  STAGE_SURFACE_PRESETS,
  applyStageSurface,
  applyCustomStageSurface,
} from "../../features/showroom-props/stage-surface-presets.js";
import {
  HARVESTER_VISIBILITY_PRESETS,
  applyHarvesterVisibilityPreset,
} from "../../scenes/presets/harvester-visibility.js";
import { clearShowroomPreferences } from "../../navigation/showroom-preferences.js";
import {
  applyVisualPreset,
  buildWorkspaceScene,
  describeAssemblyMode,
} from "./harvester-showcase-factory.js";

// 外观与装配状态回调：装配模式 / 仓库实景 / 皮肤 / 基面 / 显隐 / 网格档 /
// 视觉预设 / 外观记忆清理。共同套路是重建或 patch scene 后同步偏好存储。
// 状态与 refs 由 harvester-page 注入。
export function useHarvesterAppearanceHandlers({
  setScene,
  setMessage,
  setActivePresetId,
  setAssemblyMode,
  setVisibilityPreset,
  setLoadStatus,
  setAssetLabel,
  setTwinMode,
  setSavedShowroomPreferences,
  setWarehouseBackdrop,
  scene,
  showroomSkin,
  stageSurface,
  visibilityPreset,
  assemblyMode,
  warehouseBackdrop,
  partsAvailable,
  partsWebAvailable,
  partsL2Available,
  meshDetailTouchedRef,
  localFilesRef,
  syncShowroomPreferences,
  clearRememberedVisualPreset,
  clearRememberedShot,
  clearLocalSelection,
  setSelectedPartId,
}) {
  /** 重建装配场景（装配模式/仓库实景切换共用）：皮肤+基面+显隐+网格档原样套回 */
  const rebuildAssemblyScene = useCallback(({
    assembly: nextAssembly = assemblyMode,
    withBackdrop = warehouseBackdrop,
  } = {}) => {
    const skinned = buildWorkspaceScene(nextAssembly, partsAvailable, showroomSkin, partsWebAvailable, partsL2Available, withBackdrop);
    const withSurface = stageSurface && stageSurface !== "custom"
      ? applyStageSurface(skinned, stageSurface)
      : skinned;
    return applyHarvesterVisibilityPreset(
      applyHarvesterMeshDetail(withSurface, scene?.assemblyMeta?.meshDetail),
      visibilityPreset
    );
  }, [assemblyMode, warehouseBackdrop, partsAvailable, showroomSkin, partsWebAvailable, partsL2Available, stageSurface, scene, visibilityPreset]);

  const applyAssemblyMode = useCallback((mode) => {
    clearLocalSelection();
    setSelectedPartId(null);
    setAssemblyMode(mode);
    setLoadStatus(null);
    setScene(rebuildAssemblyScene({ assembly: mode }));
    setAssetLabel(describeAssemblyMode(mode, partsAvailable));
    setTwinMode(false);
    setActivePresetId("custom");
    clearRememberedVisualPreset();
    clearRememberedShot();
    const meta = HARVESTER_ASSEMBLY_MODES[mode];
    setMessage(meta ? `已切换为「${meta.label}」：${meta.description}` : "已切换装配模式。");
  }, [
    rebuildAssemblyScene,
    clearLocalSelection,
    setSelectedPartId,
    setAssemblyMode,
    setLoadStatus,
    setScene,
    partsAvailable,
    setAssetLabel,
    setTwinMode,
    setActivePresetId,
    clearRememberedVisualPreset,
    clearRememberedShot,
    setMessage,
  ]);

  /** 开/关仓库实景背景：重建装配场景并把外观偏好（皮肤/基面/显隐/网格档）原样套回 */
  const applyWarehouseBackdrop = useCallback((enabled) => {
    if (warehouseBackdrop === enabled) return;
    setWarehouseBackdrop(enabled);
    if (localFilesRef.current.length) {
      setMessage(enabled
        ? "本地模型模式下暂不支持仓库实景，请先切回产品装配。"
        : "已关闭仓库实景。");
      return;
    }
    setSelectedPartId(null);
    setLoadStatus(null);
    setScene(rebuildAssemblyScene({ withBackdrop: enabled }));
    setTwinMode(false);
    clearRememberedShot();
    setMessage(enabled
      ? "已开启仓库实景：收获机已放入仓库内部，加载大模型需要片刻。"
      : "已关闭仓库实景，回到产品展台。");
  }, [warehouseBackdrop, setWarehouseBackdrop, localFilesRef, setScene, rebuildAssemblyScene, setSelectedPartId, setLoadStatus, setTwinMode, clearRememberedShot, setMessage]);

  const applyShowroomSkinChoice = useCallback((skinId) => {
    const skin = SHOWROOM_SKINS.find((item) => item.id === skinId) || SHOWROOM_SKINS[0];
    setScene((previous) => {
      if (!previous) return previous;
      return applyShowroomSkin({ ...previous, visualPreset: undefined }, skin.id, {
        groundY: previous.ground?.y,
      });
    });
    syncShowroomPreferences({
      showroomSkin: skin.id,
      stageSurface: skin.stageSurface || null,
      visualPreset: null,
    });
    setActivePresetId("custom");
    setMessage(`已应用展厅皮肤「${skin.label}」：${skin.description}`);
  }, [setScene, syncShowroomPreferences, setActivePresetId, setMessage]);

  const applyStageSurfaceChoice = useCallback((presetId) => {
    setScene((previous) => (previous ? applyStageSurface(previous, presetId) : previous));
    syncShowroomPreferences({ stageSurface: presetId, visualPreset: null });
    setActivePresetId("custom");
    const preset = STAGE_SURFACE_PRESETS.find((item) => item.id === presetId);
    setMessage(preset ? `已切换背景基面「${preset.label}」：${preset.description}` : "已更新背景基面。");
  }, [setScene, syncShowroomPreferences, setActivePresetId, setMessage]);

  const applyCustomStageSurfaceChoice = useCallback((patch) => {
    setScene((previous) => (previous ? applyCustomStageSurface(previous, patch) : previous));
    syncShowroomPreferences({ stageSurface: null, visualPreset: null });
    setActivePresetId("custom");
    setMessage("已自定义背景 / 地面 / 地台颜色。");
  }, [setScene, syncShowroomPreferences, setActivePresetId, setMessage]);

  const applyVisibilityChoice = useCallback((presetId) => {
    setVisibilityPreset(presetId);
    setScene((previous) => (previous ? applyHarvesterVisibilityPreset(previous, presetId) : previous));
    const preset = HARVESTER_VISIBILITY_PRESETS.find((item) => item.id === presetId);
    setMessage(preset ? `已切换性能档「${preset.label}」：${preset.description}` : "已更新显隐预设。");
  }, [setVisibilityPreset, setScene, setMessage]);

  const applyMeshDetail = useCallback((detail) => {
    if (scene?.assemblyMeta?.meshDetail === detail) return;
    meshDetailTouchedRef.current = true;
    setLoadStatus(null);
    setScene((previous) => applyHarvesterMeshDetail(previous, detail));
    setMessage(detail === "light" ? "大型部件正在切换到轻量网格。" : "大型部件正在恢复标准网格。");
  }, [scene, meshDetailTouchedRef, setLoadStatus, setScene, setMessage]);

  const applyPreset = useCallback((preset) => {
    setScene((previous) => (previous ? applyVisualPreset(previous, preset) : previous));
    syncShowroomPreferences({ visualPreset: preset.id, shotId: preset.shot });
    setActivePresetId(preset.id);
    setMessage(`已应用“${preset.label}”：${preset.description}`);
  }, [setScene, syncShowroomPreferences, setActivePresetId, setMessage]);

  const clearAppearancePreferences = useCallback(() => {
    clearShowroomPreferences();
    setSavedShowroomPreferences({});
    setScene((previous) => {
      if (!previous) return previous;
      const productStudioScene = applyShowroomSkin({ ...previous, visualPreset: undefined }, PRODUCT_STUDIO_SKIN, {
        groundY: previous.ground?.y,
      });
      return applyStageSurface(productStudioScene, "soft-grey");
    });
    setActivePresetId("custom");
    setMessage("已清除外观记忆，恢复产品影棚默认。");
  }, [setSavedShowroomPreferences, setScene, setActivePresetId, setMessage]);

  return {
    applyAssemblyMode,
    applyWarehouseBackdrop,
    applyShowroomSkinChoice,
    applyStageSurfaceChoice,
    applyCustomStageSurfaceChoice,
    applyVisibilityChoice,
    applyMeshDetail,
    applyPreset,
    clearAppearancePreferences,
  };
}
