import { useCallback } from "react";
import { inspectAssetFile } from "../../features/asset-workbench/asset-inspector.js";
import {
  applyShowroomSkin,
} from "../../features/showroom-props/showroom-skins.js";
import {
  preferProductShowroom,
  readMyShowroom,
  rememberMyModels,
} from "../../navigation/my-showroom.js";
import {
  createGenericShowcaseScene,
  createLocalShowcaseScene,
  LOCAL_LAYOUT_ASSEMBLE,
} from "./harvester-showcase-factory.js";

// 本地模型展台流程：选择文件 → 体检 → 装配成场景；以及示例模型兜底。
// 状态 setter 与偏好清理回调由 harvester-page 注入（见页内 use-local-model-state 段）。
export function useLocalModelLoading({
  setAssetStatus,
  setMessage,
  setScene,
  setAssetLabel,
  setActivePresetId,
  setTwinMode,
  setMyShowroom,
  setHealthReports,
  setLoadStatus,
  setSelectedPartId,
  setLocalLayout,
  setLocalMultiSelect,
  clearRememberedVisualPreset,
  clearRememberedShot,
  clearLocalSelection,
  localFilesRef,
  localUrlsRef,
  localLoadRequestRef,
  showroomSkin,
  demoModelUrl,
}) {
  const chooseLocalModels = useCallback(async (event) => {
    const files = Array.from(event.target.files || []);
    event.target.value = "";
    if (!files.length) return;
    const requestId = localLoadRequestRef.current + 1;
    localLoadRequestRef.current = requestId;
    setAssetStatus("loading");
    setMessage(`正在检查 ${files.length} 个模型…`);
    const inspected = await Promise.all(files.map(async (file) => ({ file, report: await inspectAssetFile(file) })));
    if (requestId !== localLoadRequestRef.current) return;
    const supported = inspected.filter(({ report }) => report.previewSupported);
    const skipped = inspected.length - supported.length;
    if (!supported.length) {
      setAssetStatus("select");
      setMessage("没有可直接预览的模型，请将外部依赖打包为单文件 GLB。");
      return;
    }
    localUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    const urls = supported.map(({ file }) => URL.createObjectURL(file));
    const localFiles = supported.map(({ file }) => file);
    localUrlsRef.current = urls;
    localFilesRef.current = localFiles;
    const layout = LOCAL_LAYOUT_ASSEMBLE;
    setLocalLayout(layout);
    setLocalMultiSelect(localFiles.length > 1);
    setSelectedPartId(null);
    setLoadStatus(null);
    setScene(applyShowroomSkin(createLocalShowcaseScene(localFiles, urls, { layout }), showroomSkin));
    setActivePresetId("custom");
    clearRememberedVisualPreset();
    clearRememberedShot();
    setAssetLabel(
      localFiles.length > 1
        ? `${localFiles.length} 个本地模型 · 按原坐标装配`
        : localFiles[0].name
    );
    setTwinMode(false);
    setAssetStatus("ready");
    rememberMyModels(localFiles);
    setMyShowroom(readMyShowroom());
    if (skipped) {
      setMessage(`已按原坐标装配 ${localFiles.length} 个模型，跳过 ${skipped} 个需转换文件。`);
    } else if (localFiles.length > 1) {
      setMessage(`已按原坐标自动装配 ${localFiles.length} 个本地模型（identity + 关闭逐件落地）。`);
    } else {
      setMessage(`已加载本地模型「${localFiles[0].name}」。`);
    }
    // 健康检查：把资产检视报告中的性能评级与关键建议附在加载反馈里。
    setHealthReports(inspected.map(({ file, report }) => ({ name: file.name, report })));
  }, [
    localFilesRef,
    localLoadRequestRef,
    localUrlsRef,
    setAssetStatus,
    setMessage,
    setLoadStatus,
    setScene,
    setLocalLayout,
    setLocalMultiSelect,
    setSelectedPartId,
    showroomSkin,
    setActivePresetId,
    clearRememberedVisualPreset,
    clearRememberedShot,
    setAssetLabel,
    setTwinMode,
    setMyShowroom,
    setHealthReports,
  ]);

  const openDemo = useCallback(() => {
    clearLocalSelection();
    setLoadStatus(null);
    setSelectedPartId(null);
    setScene(applyShowroomSkin(createGenericShowcaseScene({
      modelUrl: demoModelUrl,
      modelLabel: "示例汽车",
      title: "模型展台 · 示例资产",
    }), showroomSkin));
    setAssetLabel("示例汽车 · 工作区资产");
    setActivePresetId("custom");
    clearRememberedVisualPreset();
    clearRememberedShot();
    setTwinMode(false);
    setAssetStatus("ready");
    preferProductShowroom();
    setMyShowroom(readMyShowroom());
    setMessage("已打开产品展台，可继续替换为本地模型。");
  }, [
    clearLocalSelection,
    demoModelUrl,
    setLoadStatus,
    setSelectedPartId,
    setScene,
    showroomSkin,
    setAssetLabel,
    setActivePresetId,
    clearRememberedVisualPreset,
    clearRememberedShot,
    setTwinMode,
    setAssetStatus,
    setMyShowroom,
    setMessage,
  ]);

  const applyLocalLayout = useCallback((layout) => {
    const files = localFilesRef.current;
    const urls = localUrlsRef.current;
    if (files.length < 2 || urls.length < 2) return;
    setLocalLayout(layout);
    const next = createLocalShowcaseScene(files, urls, { layout });
    setScene((previous) => ({
      ...previous,
      id: next.id,
      title: next.title,
      models: next.models,
      shots: next.shots,
      camera: next.camera,
      localLayout: next.localLayout,
      assemblyMeta: next.assemblyMeta,
    }));
    setSelectedPartId(null);
    setTwinMode(false);
    setMessage(
      layout === LOCAL_LAYOUT_ASSEMBLE
        ? `已按原坐标自动装配 ${files.length} 个模型（关闭逐件落地）。`
        : `已切换为并排对比：${files.length} 个模型沿 X 轴展开。`
    );
  }, [localFilesRef, localUrlsRef, setLocalLayout, setScene, setSelectedPartId, setTwinMode, setMessage]);

  return { chooseLocalModels, openDemo, applyLocalLayout };
}
