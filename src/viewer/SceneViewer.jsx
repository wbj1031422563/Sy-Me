/*
 * SceneViewer —— 通用三维场景查看器（外壳）
 *
 * 输入一份场景 JSON（src/scenes/*.scene.json），负责：
 * 1. 多模型填充：models[] 描述模型与摆放变换，逐个加载（支持 Draco）
 * 2. 模型数据：加载后自动体检（网格/顶点/三角形/包围盒/材质），管理面板展示
 * 3. 模型管理：显隐开关、相机定位、变体目标
 * 4. 镜头：JSON shots + 模型内 CAM_* 空物体，补间切换；支持序列自动巡演
 * 5. 材质变体：materialVariants，作用于 variantTarget 的模型（按 VAR_* 槽或全模型）
 * 6. 热点：JSON hotspots + 模型内 HOT_* 空物体
 *
 * 命名约定见 viewer/conventions.js。业务页只传 scene 描述，不写三维细节。
 *
 * 内部按层拆分：
 * - viewer-model-parts.jsx  模型挂载/体检/材质变体/错误边界
 * - scene-env.jsx           地面/后期/渲染器设置/截图
 * - camera-hotspot.jsx      相机地面钳制/镜头补间/热点
 * - scene-content.jsx       Canvas 内场景装配（SceneContent）
 * - viewer-panels.jsx       DOM 面板（模型管理/性能/节点树）
 * - viewer-registries.js    模块级缓存与 K 帧注册表
 */
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Canvas } from "@react-three/fiber";
import { Loader, useGLTF } from "@react-three/drei";
import * as THREE from "three";
import { MeshoptDecoder } from "three-stdlib";
import { mergeById } from "./conventions.js";
import { normalizeScene } from "../core/scene/scene-normalize.js";
import PageThemeControl from "../features/page-theme/PageThemeControl.jsx";
import { inspectWebGLContext } from "./webgl-info.js";
import {
  applyQualityTier,
  getInitialQualityTier,
  nextQualityTier,
  resolveModelLodUrl,
} from "./adaptive-quality.js";
import { isModelGroupSettled, planModelLoadGroups } from "./progressive-model-load.js";
import { createSceneRuntime, useSceneRuntime } from "../core/scene/scene-runtime.js";
import MachinePanel from "./MachinePanel.jsx";
import ScenePerformanceProbe from "./ScenePerformanceProbe.jsx";
import { collectAllPartMotionNodes, PART_MOTION_DEFS } from "./parts-motion.js";
import { offsetShotByLift } from "./assembly-bounds.js";
import { VISUAL_LIMITS } from "../core/scene/scene-visual-limits.js";
import { SceneCapture, getToneMapping } from "./scene-env.jsx";
import { ModelPanel, ShowcaseNodePanel, ViewerPerformancePanel } from "./viewer-panels.jsx";
import { SceneContent } from "./scene-content.jsx";
import "./scene-viewer.less";

// 网页优化分件使用 EXT_meshopt_compression + KHR_mesh_quantization；全局只需设置一次解码器
if (typeof useGLTF.setMeshoptDecoder === "function") {
  useGLTF.setMeshoptDecoder(MeshoptDecoder);
}
// meshopt 解压搬进 worker 池：大件顶点解压（700 万顶点级）原本占主线程
// 数秒，GLTFLoader 见到 decodeGltfBufferAsync 就走异步，解压期间主线程
// 可以继续响应。Worker 用 Blob URL 自建，无需打包器特殊配置。
if (typeof MeshoptDecoder.useWorkers === "function") {
  const workerCount = Math.max(2, Math.min(4, (Number(navigator.hardwareConcurrency) || 4) - 2));
  Promise.resolve(MeshoptDecoder.ready)
    .then(() => MeshoptDecoder.useWorkers(workerCount))
    .catch(() => { /* 初始化失败回落主线程解码，不影响加载 */ });
}

const VIEWER_UI_DEFAULTS = {
  showcase: {
    header: true,
    dock: true,
    models: false,
    nodes: false,
    performance: false,
    machine: true,
    themeControl: true,
    utility: true,
    gestureHint: true,
  },
  studio: {
    header: true,
    dock: true,
    models: true,
    nodes: true,
    performance: true,
    machine: true,
    themeControl: true,
    utility: true,
    gestureHint: true,
  },
};


export default function SceneViewer({
  scene,
  mode = "studio",
  ui = null,
  onRuntimeReady,
  onModelInspect,
  onModelStatus,
  onAssemblyAligned,
  motionPreview,
  vehicleMotion,
  onVehicleMotionStop,
  onPerformance,
  onCaptureReady,
  selectedNodeIds = {},
  onNodeSelect,
  onSceneApiReady,
  onHotspotSelect,
  tourShotIds,
}) {
  const isShowcase = mode === "showcase";
  const uiFlags = useMemo(
    () => ({ ...(VIEWER_UI_DEFAULTS[isShowcase ? "showcase" : "studio"]), ...(ui || {}) }),
    [isShowcase, ui]
  );
  const normalizedScene = useMemo(() => normalizeScene(scene), [scene]);
  const modelCount = normalizedScene.models.length;
  const configuredInitialQualityTier = normalizedScene.renderer?.initialQualityTier;
  const initialQualityTier = useMemo(
    () => getInitialQualityTier({
      modelCount,
      renderer: { initialQualityTier: configuredInitialQualityTier },
    }),
    [configuredInitialQualityTier, modelCount]
  );
  const runtimeRef = useRef(null);
  if (!runtimeRef.current) runtimeRef.current = createSceneRuntime(normalizedScene);
  const runtime = runtimeRef.current;
  useLayoutEffect(() => {
    runtime.syncScene?.(normalizedScene);
  }, [runtime, normalizedScene]);
  const runtimeState = useSceneRuntime(runtime);

  const {
    modelsInfo,
    visibility,
    parsedShots,
    parsedHotspots,
    activeHotspot,
    autoPlay,
    shotId,
    variantId,
    machine,
  } = runtimeState;

  const modelRefs = useRef(new Map());
  const controlsRef = useRef(null);
  const rendererContextCleanupRef = useRef(null);
  const captureRequestRef = useRef(null);
  const [modelFailures, setModelFailures] = useState({});
  const [modelReloadTokens, setModelReloadTokens] = useState({});
  const [performanceStats, setPerformanceStats] = useState(null);
  const [renderInfo, setRenderInfo] = useState(null);
  const [rendererContextStatus, setRendererContextStatus] = useState("ready");
  const [adaptiveQuality, setAdaptiveQuality] = useState(normalizedScene.renderer?.adaptiveQuality !== false);
  const [qualityTier, setQualityTier] = useState(initialQualityTier);
  const qualityCountersRef = useRef({ down: 0, up: 0 });
  const [nodeVisibility, setNodeVisibility] = useState({});
  const [autoRotate, setAutoRotate] = useState(Boolean(normalizedScene.controls?.autoRotate));
  const [presentationMode, setPresentationMode] = useState(false);
  const [constrainedRenderer, setConstrainedRenderer] = useState(false);
  // 分件内部节点动作（拨禾轮/搅龙/卸粮筒/各类盖板开合），见 parts-motion.js
  const [partMotionToggles, setPartMotionToggles] = useState({});
  const partMotionManualDefs = useMemo(
    () => PART_MOTION_DEFS.filter((def) => def.manual),
    []
  );
  const handleTogglePartMotion = useCallback((defId) => {
    setPartMotionToggles((previous) => ({ ...previous, [defId]: !previous[defId] }));
  }, []);
  // 爆炸视图档位 0..1（装配分件沿注册方向散开）；从 scene.assemblyMeta 读取，由外部页面控制
  const assemblyExplodeLevel = Number(scene.assemblyMeta?.explodeLevel) || 0;

  const adaptiveModelLod = adaptiveQuality && normalizedScene.renderer?.adaptiveModelLod !== false;
  const models = useMemo(() => normalizedScene.models.map((model) => {
    // LOD：自适应性能档切 L2 低模（从 normalizedScene 重算，升档自动回到 L1）
    const lodUrl = resolveModelLodUrl(model, { tier: qualityTier, adaptive: adaptiveModelLod });
    const withLod = lodUrl !== model.url ? { ...model, url: lodUrl } : model;
    const override = nodeVisibility[model.id];
    return override
      ? { ...withLod, nodeVisibility: { ...withLod.nodeVisibility, ...override } }
      : withLod;
  }), [nodeVisibility, normalizedScene.models, qualityTier, adaptiveModelLod]);
  const modelErrors = useMemo(() => Object.fromEntries(models.flatMap(({ id, url }) => {
    const failure = modelFailures[id];
    return failure && failure.url === url ? [[id, failure.message]] : [];
  })), [modelFailures, models]);

  const modelGroups = useMemo(() => planModelLoadGroups(models), [models]);
  const progressiveRootTotal = modelGroups.length;
  const progressiveLoading = normalizedScene.renderer?.progressiveModelLoading !== false
    && progressiveRootTotal > 1;
  const progressiveBatchSize = Math.min(
    4,
    Math.max(1, Math.floor(Number(normalizedScene.renderer?.progressiveModelBatchSize) || 2))
  );
  const progressiveModelKey = useMemo(() => JSON.stringify(
    modelGroups.map((group) => group.map(({ id, parentId, url }) => [id, parentId, url]))
  ), [modelGroups]);
  const planKey = `${progressiveBatchSize}:${progressiveModelKey}`;
  const [mountedPlan, setMountedPlan] = useState(null);
  const progressiveRootCount = progressiveLoading
    ? mountedPlan?.key === planKey ? mountedPlan.count : Math.min(progressiveBatchSize, progressiveRootTotal)
    : progressiveRootTotal;

  const mountedModelIds = useMemo(() => {
    return new Set(modelGroups.slice(0, progressiveRootCount).flatMap((group) => group.map(({ id }) => id)));
  }, [modelGroups, progressiveRootCount]);
  const renderModels = useMemo(
    () => models.filter((model) => mountedModelIds.has(model.id)),
    [models, mountedModelIds]
  );

  // 分件内部节点动作缓存：等模型真正挂载（modelRefs 填充）后重算
  const partMotionSignature = renderModels.map((model) => model.id).join("|");
  const partMotionNodes = useMemo(
    () => collectAllPartMotionNodes(modelRefs.current, renderModels.map((model) => model.id)),
    // modelRefs.current 在模型挂载后填充；用 modelsInfo 触发重算
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [partMotionSignature, modelsInfo]
  );

  const activeGroupsSettled = modelGroups.slice(0, progressiveRootCount)
    .every((group) => isModelGroupSettled(group, modelsInfo, modelErrors));

  // 网络预热：分批挂载只挡「解析+上 GPU」，未挂载件的下载被串行排队，
  // 造成"解析 3s → 才开始下一件"的空窗。这里低优先级预取未挂载模型的
  // 字节流（限并发 4），挂载批次推进时 GLTFLoader 直接命中 HTTP 缓存秒读。
  const pendingWarmUrls = useMemo(() => {
    if (!progressiveLoading) return [];
    return modelGroups
      .slice(progressiveRootCount)
      .flatMap((group) => group.map(({ url }) => url))
      .filter(Boolean);
  }, [modelGroups, progressiveLoading, progressiveRootCount]);
  useEffect(() => {
    if (!pendingWarmUrls.length) return undefined;
    const controller = new AbortController();
    let active = 0;
    let stopped = false;
    const queue = [...new Set(pendingWarmUrls)];
    const pump = () => {
      while (!stopped && active < 4 && queue.length) {
        const url = queue.shift();
        active += 1;
        fetch(url, { signal: controller.signal, priority: "low" })
          .catch(() => { /* 预热失败不阻塞正式加载 */ })
          .finally(() => {
            active -= 1;
            pump();
          });
      }
    };
    pump();
    return () => {
      stopped = true;
      controller.abort();
    };
  }, [pendingWarmUrls]);
  useEffect(() => {
    if (!progressiveLoading || !activeGroupsSettled || progressiveRootCount >= progressiveRootTotal) return undefined;
    // 留出一帧以上给浏览器显示已就绪的部件，再启动下一批。
    const timer = setTimeout(() => setMountedPlan({
      key: planKey,
      count: Math.min(progressiveRootTotal, progressiveRootCount + progressiveBatchSize),
    }), 60);
    return () => clearTimeout(timer);
  }, [activeGroupsSettled, planKey, progressiveBatchSize, progressiveLoading, progressiveRootCount, progressiveRootTotal]);

  const sourceModelKey = JSON.stringify(normalizedScene.models.map(({ id, url }) => [id, url]));
  useEffect(() => {
    setNodeVisibility({});
  }, [sourceModelKey]);

  useEffect(() => {
    if (!onModelStatus) return undefined;
    const failed = models
      .filter((model) => modelErrors[model.id])
      .map((model) => ({
        id: model.id,
        label: model.label || model.id,
        message: modelErrors[model.id],
      }));
    const loadedIds = renderModels
      .filter((model) => model.url && modelsInfo[model.id]?.loadedUrl === model.url && !modelErrors[model.id])
      .map((model) => model.id);
    onModelStatus({
      total: models.length,
      loaded: loadedIds.length,
      loadedIds,
      failed,
      pending: Math.max(0, models.length - loadedIds.length - failed.length),
    });
    return undefined;
  }, [models, modelsInfo, modelErrors, onModelStatus, renderModels]);

  useEffect(() => {
    setAutoRotate(Boolean(normalizedScene.controls?.autoRotate));
  }, [normalizedScene.controls?.autoRotate]);

  useEffect(() => {
    setAdaptiveQuality(normalizedScene.renderer?.adaptiveQuality !== false);
    setQualityTier(initialQualityTier);
    qualityCountersRef.current = { down: 0, up: 0 };
  }, [initialQualityTier, normalizedScene.renderer?.adaptiveQuality]);

  useEffect(() => {
    if (!presentationMode) return undefined;
    const handleKeyDown = (event) => {
      if (event.key === "Escape") setPresentationMode(false);
    };
    document.addEventListener("keydown", handleKeyDown);
    return () => document.removeEventListener("keydown", handleKeyDown);
  }, [presentationMode]);

  const sceneApi = useMemo(() => ({
    alignSocket({ childId, childSocketId, parentId, parentSocketId }) {
      const childGroup = modelRefs.current.get(childId);
      const parentGroup = modelRefs.current.get(parentId);
      if (!childGroup || !parentGroup) return null;
      let childSocket = null;
      let parentSocket = null;
      childGroup.traverse((node) => {
        if (!childSocket && node.userData?.__editorSocketId === childSocketId) childSocket = node;
      });
      parentGroup.traverse((node) => {
        if (!parentSocket && node.userData?.__editorSocketId === parentSocketId) parentSocket = node;
      });
      if (!childSocket || !parentSocket) return null;

      childGroup.updateMatrixWorld(true);
      parentGroup.updateMatrixWorld(true);
      const childSocketLocal = new THREE.Matrix4()
        .copy(childGroup.matrixWorld)
        .invert()
        .multiply(childSocket.matrixWorld);
      const desiredChildWorld = new THREE.Matrix4()
        .copy(parentSocket.matrixWorld)
        .multiply(new THREE.Matrix4().copy(childSocketLocal).invert());
      const parentWorldInverse = new THREE.Matrix4()
        .copy(childGroup.parent?.matrixWorld || new THREE.Matrix4())
        .invert();
      const desiredChildLocal = parentWorldInverse.multiply(desiredChildWorld);
      const position = new THREE.Vector3();
      const quaternion = new THREE.Quaternion();
      const scale = new THREE.Vector3();
      desiredChildLocal.decompose(position, quaternion, scale);
      const rotation = new THREE.Euler().setFromQuaternion(quaternion, "XYZ");
      return {
        position: position.toArray(),
        rotation: [rotation.x, rotation.y, rotation.z],
        scale: Math.max(Math.abs(scale.x), 0.001),
      };
    },
  }), []);

  const handleInspect = useCallback((id, info, url) => {
    runtime.dispatch({ type: "model/inspected", payload: { id, info: { ...info, loadedUrl: url } } });
    setModelFailures((previous) => {
      if (!previous[id] || previous[id].url !== url) return previous;
      const next = { ...previous };
      delete next[id];
      return next;
    });
    onModelInspect?.(id, info, url);
  }, [onModelInspect, runtime]);

  const handleModelError = useCallback((id, error, url) => {
    const message = String(error?.message || "无法解析模型文件")
      .replace(/\s+/g, " ")
      .slice(0, 120);
    setModelFailures((previous) => ({
      ...previous,
      [id]: { url, message: message || "无法解析模型文件" },
    }));
  }, []);

  const handlePerformance = useCallback((stats) => {
    const enrichedStats = {
      ...stats,
      qualityTier,
      adaptiveQuality,
      renderInfo,
    };
    setPerformanceStats(enrichedStats);
    onPerformance?.(enrichedStats);
    if (!adaptiveQuality || !Number.isFinite(stats.fps)
      || (progressiveLoading && (progressiveRootCount < progressiveRootTotal || !activeGroupsSettled))) return;
    const result = nextQualityTier(qualityTier, stats, qualityCountersRef.current);
    qualityCountersRef.current = result.counters;
    if (result.tier !== qualityTier) setQualityTier(result.tier);
  }, [activeGroupsSettled, adaptiveQuality, onPerformance, progressiveLoading, progressiveRootCount, progressiveRootTotal, qualityTier, renderInfo]);

  const toggleAdaptiveQuality = useCallback(() => {
    setAdaptiveQuality((enabled) => {
      const nextEnabled = !enabled;
      if (!nextEnabled) {
        setQualityTier("high");
        qualityCountersRef.current = { down: 0, up: 0 };
      }
      return nextEnabled;
    });
  }, []);

  const toggleNodeVisibility = useCallback((modelId, nodeId, visible) => {
    setNodeVisibility((previous) => ({
      ...previous,
      [modelId]: { ...previous[modelId], [nodeId]: visible },
    }));
  }, []);

  const isolateNode = useCallback((modelId, nodeId) => {
    const nodes = modelsInfo[modelId]?.nodeHierarchy || [];
    const target = nodes.find((node) => node.id === nodeId);
    if (!target) return;
    const allowed = new Set(nodes.filter((node) => node.id === nodeId || node.id.startsWith(`${nodeId}/`)).map((node) => node.id));
    const parentById = new Map(nodes.map((node) => [node.id, node.parentId]));
    let cursor = target.parentId;
    while (cursor) {
      allowed.add(cursor);
      cursor = parentById.get(cursor) || null;
    }
    setNodeVisibility((previous) => ({
      ...previous,
      [modelId]: Object.fromEntries(nodes.map((node) => [node.id, allowed.has(node.id)])),
    }));
  }, [modelsInfo]);

  const resetNodeVisibility = useCallback((modelId) => {
    if (!modelId) return;
    setNodeVisibility((previous) => {
      if (!previous[modelId]) return previous;
      const next = { ...previous };
      delete next[modelId];
      return next;
    });
  }, []);

  const retryModel = useCallback((id) => {
    const model = models.find((item) => item.id === id);
    if (model?.url) useGLTF.clear(model.url);
    setModelFailures((previous) => {
      if (!previous[id]) return previous;
      const next = { ...previous };
      delete next[id];
      return next;
    });
    setModelReloadTokens((previous) => ({
      ...previous,
      [id]: (previous[id] || 0) + 1,
    }));
  }, [models]);

  useEffect(() => {
    onRuntimeReady?.(runtime);
  }, [onRuntimeReady, runtime]);

  // JSON 与模型解析结果合并，JSON 优先
  const shots = useMemo(() => {
    const merged = mergeById(normalizedScene.shots, parsedShots);
    return merged.map((s) => ({ target: [0, 0, 0], ...s }));
  }, [normalizedScene.shots, parsedShots]);

  const hotspots = useMemo(() => {
    const activeModels = new Map(renderModels.map((model) => [model.id, model]));
    return mergeById(normalizedScene.hotspots, parsedHotspots).filter((spot) => {
      if (!spot.modelId) return true;
      const model = activeModels.get(spot.modelId);
      return model?.url && visibility[spot.modelId] !== false
        && modelsInfo[spot.modelId]?.loadedUrl === model.url && !modelErrors[spot.modelId];
    });
  }, [modelErrors, modelsInfo, normalizedScene.hotspots, parsedHotspots, renderModels, visibility]);

  const variants = normalizedScene.materialVariants;

  useEffect(() => {
    if (!shotId && shots.length > 0) {
      runtime.dispatch({ type: "shot/set", payload: { id: shots[0].id } });
    }
  }, [runtime, shots, shotId]);

  const shot = shots.find((s) => s.id === shotId) || shots[0];
  const variant = variants.find((v) => v.id === variantId) || variants[0];

  // 机位序列自动巡演（优先使用 scene.tour.shotIds，否则按 shots 顺序）
  useEffect(() => {
    if (!autoPlay) return;
    const configuredIds = normalizedScene.tour?.shotIds;
    const allowedIds = tourShotIds ?? (configuredIds?.length ? configuredIds : shots.map((shot) => shot.id));
    const tourIds = allowedIds.filter((id) => shots.some((shot) => shot.id === id));
    if (normalizedScene.tour?.enabled === false || tourIds.length < 2) {
      runtime.dispatch({ type: "autoplay/set", payload: { value: false } });
      return;
    }
    const intervalMs = normalizedScene.tour?.intervalMs || 3800;
    const timer = setInterval(() => {
      const currentShotId = runtime.getState().shotId;
      const idx = tourIds.indexOf(currentShotId);
      if (idx === tourIds.length - 1 && normalizedScene.tour?.loop === false) {
        runtime.dispatch({ type: "autoplay/set", payload: { value: false } });
        return;
      }
      const nextId = tourIds[(idx + 1) % tourIds.length];
      runtime.dispatch({
        type: "shot/set",
        payload: { id: nextId },
      });
    }, intervalMs);
    return () => clearInterval(timer);
  }, [autoPlay, normalizedScene.tour, runtime, shots, tourShotIds]);

  useEffect(() => {
    if (!isShowcase || !normalizedScene.tour?.autoStart || shots.length < 2) return;
    runtime.dispatch({ type: "autoplay/set", payload: { value: true } });
  }, [isShowcase, normalizedScene.tour?.autoStart, runtime, shots.length]);

  const focusShot = useRef(null);

  // 相机定位到指定模型（按包围盒适配，保持当前方位角）
  const focusModel = useCallback((id) => {
    const group = modelRefs.current.get(id);
    if (!group) return;
    const box = new THREE.Box3().setFromObject(group);
    const center = box.getCenter(new THREE.Vector3());
    const radius = Math.max(box.getSize(new THREE.Vector3()).length() / 2, 0.5);
    const cam = controlsRef.current;
    const dir = new THREE.Vector3(0.6, 0.45, 1).normalize();
    if (cam?.object) {
      dir.copy(cam.object.position).sub(cam.target).normalize();
    }
    const pos = center.clone().add(dir.multiplyScalar(radius * 2.4));
    focusShot.current = {
      id: `__focus_${id}`,
      position: pos.toArray(),
      target: center.toArray(),
      durationMs: 1200,
    };
    runtime.dispatch({ type: "shot/set", payload: { id: `__focus_${id}` } });
  }, [runtime]);

  // 将当前可见模型整体收入镜头，适合多模型展台快速构图。
  const focusAllModels = useCallback(() => {
    const box = new THREE.Box3();
    const visibleGroups = models
      .filter((model) => visibility[model.id] !== false)
      .map((model) => modelRefs.current.get(model.id))
      .filter(Boolean);
    const groups = visibleGroups.length > 0
      ? visibleGroups
      : models.map((model) => modelRefs.current.get(model.id)).filter(Boolean);
    groups.forEach((group) => box.expandByObject(group));
    if (box.isEmpty()) return;
    const center = box.getCenter(new THREE.Vector3());
    const radius = Math.max(box.getSize(new THREE.Vector3()).length() / 2, 0.8);
    const cam = controlsRef.current;
    const dir = new THREE.Vector3(0.6, 0.45, 1).normalize();
    if (cam?.object) {
      dir.copy(cam.object.position).sub(cam.target).normalize();
    }
    const camera = cam?.object;
    const verticalHalfFov = THREE.MathUtils.degToRad(camera?.fov ?? 40) / 2;
    const horizontalHalfFov = Math.atan(Math.tan(verticalHalfFov) * (camera?.aspect || 1));
    const distance = radius * 1.08 / Math.sin(Math.min(verticalHalfFov, horizontalHalfFov));
    const pos = center.clone().addScaledVector(dir, distance);
    focusShot.current = {
      id: "__focus_all",
      position: pos.toArray(),
      target: center.toArray(),
      fitDistance: distance,
      durationMs: 1200,
    };
    runtime.dispatch({ type: "autoplay/set", payload: { value: false } });
    runtime.dispatch({ type: "shot/set", payload: { id: "__focus_all" } });
  }, [models, runtime, visibility]);

  // 模型源真正发生变化后，等新模型完成解析再自动构图一次。
  // 仅在场景声明 autoFrameOnLoad 时对首次挂载自动构图；预设展厅仍以 defaultShot 为准。
  // 用户手动切换镜头后不会被加载状态反复打断。
  const previousSourceModelKeyRef = useRef(sourceModelKey);
  const pendingSourceAutoFrameRef = useRef(false);
  const initialAutoFrameDoneRef = useRef(false);
  useEffect(() => {
    if (previousSourceModelKeyRef.current === sourceModelKey) return;
    previousSourceModelKeyRef.current = sourceModelKey;
    pendingSourceAutoFrameRef.current = true;
  }, [sourceModelKey]);

  useEffect(() => {
    const initialAutoFrame = normalizedScene.camera?.autoFrameOnLoad === true
      && !initialAutoFrameDoneRef.current;
    // 场景显式声明 autoFrameOnLoad:false 时（如仓库页：结构 GLB 自带巨型基面，
    // 自动构图会把相机框到一万单位外），模型源热替换也不做自动构图。
    if (normalizedScene.camera?.autoFrameOnLoad === false) pendingSourceAutoFrameRef.current = false;
    if (!pendingSourceAutoFrameRef.current && !initialAutoFrame) return undefined;
    const sourceModels = models.filter((model) => model.url);
    const readyModels = sourceModels.filter((model) => (
      model.url
      && (
        modelsInfo[model.id]?.loadedUrl === model.url
        || modelErrors[model.id]
      )
    ));
    if (sourceModels.length === 0 || readyModels.length < sourceModels.length) return undefined;
    const frame = window.requestAnimationFrame(() => {
      if (!pendingSourceAutoFrameRef.current && !initialAutoFrame) return;
      pendingSourceAutoFrameRef.current = false;
      initialAutoFrameDoneRef.current = true;
      focusAllModels();
    });
    return () => window.cancelAnimationFrame(frame);
  }, [focusAllModels, modelErrors, models, modelsInfo, normalizedScene.camera?.autoFrameOnLoad, sourceModelKey]);

  useEffect(() => {
    onSceneApiReady?.({ ...sceneApi, focusAllModels });
  }, [focusAllModels, onSceneApiReady, sceneApi]);

  const activeShot = shotId?.startsWith("__focus_") ? focusShot.current : shot;
  const renderScene = useMemo(
    () => {
      const qualityScene = applyQualityTier(normalizedScene, adaptiveQuality ? qualityTier : "high");
      if (!constrainedRenderer) return qualityScene;
      const constrainedDpr = qualityTier === "performance"
        ? [0.5, 0.65]
        : qualityTier === "balanced"
          ? [0.7, 0.8]
          : [0.8, 0.9];
      return {
        ...qualityScene,
        renderer: {
          ...qualityScene.renderer,
          dpr: constrainedDpr,
        },
      };
    },
    [adaptiveQuality, constrainedRenderer, normalizedScene, qualityTier]
  );
  const renderer = renderScene.renderer;
  const viewerRootRef = useRef(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [rendererReady, setRendererReady] = useState(false);
  const [captureToken, setCaptureToken] = useState(0);
  const [performancePanelOpen, setPerformancePanelOpen] = useState(false);
  const handleRendererCreated = useCallback(({ gl }) => {
    rendererContextCleanupRef.current?.();
    setRendererReady(true);
    setRendererContextStatus("ready");
    const inspected = inspectWebGLContext(gl);
    setRenderInfo(inspected);
    // 仅在明确识别为软件渲染时强制进入受限档位；WebGL 1 或信息未知不代表没有 GPU。
    const isConstrained = inspected.hardware === "software";
    setConstrainedRenderer(isConstrained);
    if (isConstrained) {
      setQualityTier("performance");
    }
    const handleContextLost = (event) => {
      event.preventDefault();
      setRendererReady(false);
      setRendererContextStatus("lost");
    };
    const handleContextRestored = () => {
      setRendererReady(true);
      setRendererContextStatus("ready");
      setRenderInfo(inspectWebGLContext(gl));
    };
    gl.domElement.addEventListener("webglcontextlost", handleContextLost, false);
    gl.domElement.addEventListener("webglcontextrestored", handleContextRestored, false);
    rendererContextCleanupRef.current = () => {
      gl.domElement.removeEventListener("webglcontextlost", handleContextLost);
      gl.domElement.removeEventListener("webglcontextrestored", handleContextRestored);
    };
    gl.toneMapping = getToneMapping(renderer.toneMapping);
    gl.toneMappingExposure = renderer.exposure;
  }, [renderer.exposure, renderer.toneMapping, rendererContextCleanupRef]);

  const requestCapture = useCallback(() => new Promise((resolve) => {
    if (!rendererReady) {
      resolve(null);
      return;
    }
    captureRequestRef.current = resolve;
    setCaptureToken((token) => token + 1);
  }), [rendererReady]);

  useEffect(() => {
    onCaptureReady?.(requestCapture);
  }, [onCaptureReady, requestCapture]);

  useEffect(() => () => rendererContextCleanupRef.current?.(), []);

  useEffect(() => {
    const syncFullscreenState = () => {
      setIsFullscreen(document.fullscreenElement === viewerRootRef.current);
    };
    document.addEventListener("fullscreenchange", syncFullscreenState);
    return () => document.removeEventListener("fullscreenchange", syncFullscreenState);
  }, []);

  const toggleFullscreen = useCallback(async () => {
    try {
      if (document.fullscreenElement) {
        await document.exitFullscreen();
      } else {
        await viewerRootRef.current?.requestFullscreen?.();
      }
    } catch {
      // 浏览器禁止全屏时保持当前展示状态，不影响模型浏览。
    }
  }, []);

  const captureScreenshot = useCallback(async () => {
    const dataUrl = await requestCapture();
    if (!dataUrl) return;
    const fileName = (normalizedScene.title || "model-showcase")
      .replace(/[\\/:*?"<>|]/g, "-")
      .trim() || "model-showcase";
    const anchor = document.createElement("a");
    anchor.download = `${fileName}.png`;
    anchor.href = dataUrl;
    anchor.style.display = "none";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
  }, [normalizedScene.title, requestCapture]);

  const continuousRender = autoRotate
    || Boolean(motionPreview?.playing || motionPreview?.clipPlaying)
    || performancePanelOpen
    || machine?.state === "driving"
    || machine?.state === "harvesting"
    || machine?.state === "unloading";

  const lookAtHotspotShot = useCallback((nextShotId) => {
    if (!nextShotId) return;
    runtime.dispatch({ type: "autoplay/set", payload: { value: false } });
    runtime.dispatch({ type: "shot/set", payload: { id: nextShotId } });
  }, [runtime]);

  const resetView = useCallback(() => {
    const nextShotId = normalizedScene.camera?.defaultShot || shots[0]?.id;
    if (!nextShotId) return;
    runtime.dispatch({ type: "autoplay/set", payload: { value: false } });
    runtime.dispatch({ type: "shot/set", payload: { id: nextShotId } });
  }, [normalizedScene.camera?.defaultShot, runtime, shots]);

  const bootstrapLiftY = (
    normalizedScene.assemblyMeta?.adaptiveGround === true
    || Boolean(normalizedScene.assemblyMeta?.groundOffset)
  )
    ? (normalizedScene.assemblyMeta?.groundOffset?.[1] ?? VISUAL_LIMITS.assembly.groundLiftY.default)
    : 0;
  const canvasCameraShot = offsetShotByLift(activeShot, bootstrapLiftY);

  return (
    <div
      ref={viewerRootRef}
      className={`scene-viewer ${presentationMode ? "is-presentation" : ""} ${isShowcase ? "is-showcase-mode" : ""}`}
      data-viewer-mode={mode}
    >
      <Canvas
        frameloop={continuousRender ? "always" : "demand"}
        dpr={renderer.dpr}
        camera={{
          position: canvasCameraShot?.position || [0, 0, 5],
          fov: renderScene.camera?.fov ?? 40,
          near: renderScene.camera?.near ?? 0.1,
          far: renderScene.camera?.far ?? 200,
        }}
        gl={{
          antialias: renderer.antialias === true,
          outputColorSpace: THREE.SRGBColorSpace,
          powerPreference: "high-performance",
          preserveDrawingBuffer: false,
          logarithmicDepthBuffer: renderer.logarithmicDepthBuffer === true,
        }}
        onCreated={handleRendererCreated}
        shadows={renderer.shadows}
      >
        <ScenePerformanceProbe onUpdate={handlePerformance} />
        <SceneCapture requestRef={captureRequestRef} requestToken={captureToken} />
        <SceneContent
          scene={renderScene}
          models={models}
          renderModels={renderModels}
          modelsInfo={modelsInfo}
          partMotionNodes={partMotionNodes}
          partMotionToggles={partMotionToggles}
          assemblyExplodeLevel={assemblyExplodeLevel}

          shot={activeShot}
          variant={variant}
          hotspots={hotspots}
          visibility={visibility}
          activeHotspot={activeHotspot}
          setActiveHotspot={(id) =>
            runtime.dispatch({
              type: "hotspot/set-active",
              payload: { id },
            })
          }
          onHotspotLookHere={lookAtHotspotShot}
          onHotspotSelect={onHotspotSelect}
          onInspect={handleInspect}
          modelRefs={modelRefs}
          controlsRef={controlsRef}
          runtime={runtime}
          machine={machine}
          motionPreview={motionPreview}
          vehicleMotion={vehicleMotion}
          onVehicleMotionStop={onVehicleMotionStop}
          selectedNodeIds={selectedNodeIds}
          onNodeSelect={onNodeSelect}
          onModelError={handleModelError}
          modelReloadTokens={modelReloadTokens}
          autoRotate={autoRotate}
          showcase={isShowcase}
          showLoading={uiFlags.loading !== false}
          onAssemblyAligned={onAssemblyAligned}
        />
      </Canvas>
      {uiFlags.loading !== false && <Loader />}
      {rendererContextStatus === "lost" && (
        <div className="scene-viewer-context-overlay" role="alert">
          <div>
            <strong>WebGL 渲染上下文已丢失</strong>
            <p>浏览器暂时无法继续使用当前 GPU 渲染器，正在等待恢复。</p>
            <button type="button" onClick={() => window.location.reload()}>重新初始化渲染器</button>
          </div>
        </div>
      )}

      <div className="scene-viewer-ui">
        {uiFlags.header && (
          <header className="scene-viewer-header">
            <div className="scene-viewer-header-content">
              <div className="scene-viewer-header-copy">
                {isShowcase && <span className="scene-viewer-brand-mark">AGRI·VISTA</span>}
                <h2>{normalizedScene.title}</h2>
              </div>
              {uiFlags.themeControl && (
                <PageThemeControl className="scene-viewer-theme-control" />
              )}
            </div>
          </header>
        )}

        {uiFlags.machine && (
          <MachinePanel
            config={normalizedScene.machine}
            machine={machine}
            showcase={isShowcase}
            onDispatch={runtime.dispatch}
            partMotionDefs={partMotionManualDefs}
            partMotionToggles={partMotionToggles}
            onTogglePartMotion={handleTogglePartMotion}
            onFocusPart={(part) => {
              runtime.dispatch({ type: "autoplay/set", payload: { value: false } });
              if (Array.isArray(part?.modelIds) && part.modelIds.length > 0) {
                const known = new Set(models.map((model) => model.id));
                const focusIds = part.modelIds.filter((id) => known.has(id));
                if (focusIds.length > 0) {
                  // 先保证关联分件可见，再切镜头
                  focusIds.forEach((id) => {
                    runtime.dispatch({
                      type: "model/set-visibility",
                      payload: { id, visible: true },
                    });
                  });
                }
              }
              if (part?.shotId) {
                runtime.dispatch({ type: "shot/set", payload: { id: part.shotId } });
              } else if (part?.modelIds?.[0]) {
                focusModel(part.modelIds[0]);
              }
            }}
          />
        )}

        {uiFlags.models && (
          <ModelPanel
            models={models}
            modelsInfo={modelsInfo}
            modelErrors={modelErrors}
            visibility={visibility}
            onToggleVisible={(id) =>
              runtime.dispatch({
                type: "model/toggle-visibility",
                payload: { id },
              })
            }
            onSetAllVisible={(visible) =>
              runtime.dispatch({
                type: "model/set-visibility",
                payload: { visible },
              })
            }
            onRetry={retryModel}
            onFocus={focusModel}
          />
        )}

        {uiFlags.nodes && (
          <ShowcaseNodePanel
            models={models}
            modelsInfo={modelsInfo}
            nodeVisibility={nodeVisibility}
            onToggle={toggleNodeVisibility}
            onIsolate={isolateNode}
            onReset={resetNodeVisibility}
          />
        )}

        {uiFlags.performance && (
          <ViewerPerformancePanel
            stats={performanceStats}
            models={models}
            modelsInfo={modelsInfo}
            renderInfo={renderInfo}
            adaptiveQuality={adaptiveQuality}
            qualityTier={qualityTier}
            progressiveLoading={progressiveLoading}
            progressiveRootCount={progressiveRootCount}
            progressiveRootTotal={progressiveRootTotal}
            onToggleAdaptive={toggleAdaptiveQuality}
            open={performancePanelOpen}
            onOpenChange={setPerformancePanelOpen}
          />
        )}

        {uiFlags.dock && (
          <div className={`scene-viewer-dock ${isShowcase ? "is-showcase" : ""}`}>
            {shots.length > 0 && (
              <div className="scene-viewer-group scene-viewer-shot-rail">
                <span className="scene-viewer-group-label">镜头</span>
                {shots.map((s) => (
                  <button
                    type="button"
                    key={s.id}
                    className={s.id === shotId ? "is-active" : ""}
                    onClick={() => {
                      runtime.dispatch({ type: "autoplay/set", payload: { value: false } });
                      runtime.dispatch({ type: "shot/set", payload: { id: s.id } });
                    }}
                  >
                    {s.label}
                  </button>
                ))}
                {shots.length > 1 && (
                  <button
                    type="button"
                    className={`scene-viewer-play ${autoPlay ? "is-active" : ""}`}
                    title="机位自动巡演"
                    onClick={() =>
                      runtime.dispatch({
                        type: "autoplay/set",
                        payload: { value: !autoPlay },
                      })
                    }
                  >
                    {autoPlay ? "⏸ 巡演" : "▶ 巡演"}
                  </button>
                )}
              </div>
            )}
            {variants.length > 0 && (
              <div className="scene-viewer-group">
                <span className="scene-viewer-group-label">材质</span>
                {variants.map((v) => (
                  <button
                    type="button"
                    key={v.id}
                    className={`scene-viewer-swatch ${
                      v.id === variant?.id ? "is-active" : ""
                    } ${v.useOriginal ? "is-original" : ""}`}
                    style={{ "--swatch": v.color }}
                    title={v.useOriginal ? "使用模型自带的颜色、贴图和材质" : v.label}
                    aria-pressed={v.id === variant?.id}
                    onClick={() =>
                      runtime.dispatch({ type: "variant/set", payload: { id: v.id } })
                    }
                  >
                    {v.label}
                  </button>
                ))}
              </div>
            )}
            {uiFlags.utility && (
              <div className="scene-viewer-group scene-viewer-utility-group">
                <span className="scene-viewer-group-label">展示</span>
                <button type="button" onClick={focusAllModels} title="将当前可见模型全部收入镜头">适配全部</button>
                <button type="button" disabled={!rendererReady} onClick={captureScreenshot} title="导出当前展台画面">导出截图</button>
                <button type="button" onClick={toggleFullscreen} title="切换全屏展示">
                  {isFullscreen ? "退出全屏" : "全屏展示"}
                </button>
                <button type="button" className={autoRotate ? "is-active" : ""} onClick={() => setAutoRotate((value) => !value)}>
                  {autoRotate ? "停止旋转" : "自动旋转"}
                </button>
                <button type="button" onClick={() => setPresentationMode(true)}>纯净展示</button>
              </div>
            )}
          </div>
        )}
        {uiFlags.gestureHint && (
          <div className="scene-viewer-gesture-hint" role="note">
            <span>拖拽旋转 · 滚轮缩放 · 右键平移</span>
            <button type="button" onClick={resetView}>初始视角</button>
            <button type="button" onClick={focusAllModels}>适配全部</button>
          </div>
        )}
        {presentationMode && (
          <button type="button" className="scene-viewer-presentation-restore" onClick={() => setPresentationMode(false)}>
            显示控制
          </button>
        )}
      </div>
    </div>
  );
}

// 预加载工具：路由跳转前可调用
SceneViewer.preload = (scene) => {
  for (const m of scene?.models || []) {
    if (m?.url) useGLTF.preload(m.url, scene.dracoDecoderPath || "/draco/");
  }
};
