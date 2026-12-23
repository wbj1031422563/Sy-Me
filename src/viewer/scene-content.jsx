/*
 * SceneContent —— Canvas 内部场景装配：灯光/地面/模型树/驱动器/热点/相机。
 * 拆分自 SceneViewer.jsx，仍由外壳通过 props 传入全部状态与回调。
 */
import { Suspense, useEffect, useMemo, useRef, useState } from "react";
import { useThree } from "@react-three/fiber";
import { ContactShadows, Environment, OrbitControls } from "@react-three/drei";
import {
  SceneEffectExtensions,
  SceneNodeExtensions,
} from "../core/scene/SceneExtensionLayer.jsx";
import { VISUAL_LIMITS, resolveCameraConstraints } from "../core/scene/scene-visual-limits.js";
import HarvesterAnimationDriver from "./HarvesterAnimationDriver.jsx";
import VehicleMotionDriver from "./VehicleMotionDriver.jsx";
import TreadmillGround from "./TreadmillGround.jsx";
import RollerDyno from "./RollerDyno.jsx";
import MachineSimTicker from "./MachineSimTicker.jsx";
import GrainFillVisual from "./GrainFillVisual.jsx";
import AssemblyGroundAligner from "./AssemblyGroundAligner.jsx";
import AssemblyExplodeDriver from "./AssemblyExplodeDriver.jsx";
import AssemblyBoundsOverlay from "./AssemblyBoundsOverlay.jsx";
import SceneParticles from "./SceneParticles.jsx";
import { StudioFloor, StudioLighting } from "./ProductStudio.jsx";
import { MODEL_CLIP_REGISTRY } from "./viewer-registries.js";
import {
  EmptyViewerModel,
  ModelLoadBoundary,
  ModelLoadingPlaceholder,
  ViewerModel,
} from "./viewer-model-parts.jsx";
import { RendererSettings, SceneEffects, SceneGround } from "./scene-env.jsx";
import { CameraGroundGuard, CameraRig, Hotspot } from "./camera-hotspot.jsx";

/*
 * ModelSettleRenderer —— demand 渲染下的“首帧兜底”：
 * 大型 GLB 在 Suspense 解析完成后挂载，但纹理上传/材质编译/HDR 环境就绪
 * 都发生在挂载之后的若干帧；如果此后没有任何交互触发渲染，画布会一直
 * 停留在加载前的黑帧（仓库页实测复现）。这里在任一模型 newly-loaded 时
 * 连续请求渲染约 1 秒，保证首帧一定被画出来。
 */
/*
 * EnvironmentReadyProbe —— 与 Environment 同 Suspense：HDR/Preset 环境解析完成后
 * 挂载本组件，此时 scene.environment 刚刚可用；demand 渲染下必须主动请求
 * 渲染若干帧，否则 PBR 金属材质（无 env 反射）会把整幅画面画成黑块，
 * 直到下一次用户交互才恢复。
 */
function EnvironmentReadyProbe() {
  const invalidate = useThree((state) => state.invalidate);
  const advance = useThree((state) => state.advance);
  useEffect(() => {
    let frames = 0;
    let raf = 0;
    const tick = () => {
      frames += 1;
      invalidate();
      advance?.(performance.now());
      if (frames < 30) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [invalidate, advance]);
  return null;
}

function ModelSettleRenderer({ models, modelsInfo, controlsRef }) {
  const invalidate = useThree((state) => state.invalidate);
  const advance = useThree((state) => state.advance);
  const settledSignature = useMemo(
    () => models
      .filter((model) => model.url)
      .map((model) => `${model.id}:${modelsInfo[model.id]?.loadedUrl === model.url ? 1 : 0}`)
      .join("|"),
    [models, modelsInfo]
  );
  const previousRef = useRef("");
  useEffect(() => {
    if (!settledSignature || previousRef.current === settledSignature) return;
    const wasPartial = previousRef.current
      && settledSignature.split("|").some((token, index) => {
        const before = previousRef.current.split("|")[index];
        return before && before !== token;
      });
    previousRef.current = settledSignature;
    if (!wasPartial) return;
    let frames = 0;
    let raf = 0;
    const tick = () => {
      frames += 1;
      const controls = controlsRef?.current;
      if (controls) controls.update();
      invalidate();
      advance?.(performance.now());
      if (frames < 60) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [settledSignature, invalidate, advance, controlsRef]);
  return null;
}

function SceneContent({
  scene,
  models,
  renderModels = models,
  modelsInfo,
  partMotionNodes,
  partMotionToggles,
  assemblyExplodeLevel = 0,
  shot,
  variant,
  hotspots,
  visibility,
  activeHotspot,
  setActiveHotspot,
  onHotspotLookHere,
  onHotspotSelect,
  onInspect,
  modelRefs,
  controlsRef,
  runtime,
  machine,
  motionPreview,
  vehicleMotion,
  onVehicleMotionStop,
  selectedNodeIds,
  onNodeSelect,
  onModelError,
  modelReloadTokens,
  autoRotate,
  showcase = false,
  showLoading = true,
  onAssemblyAligned,
}) {
  const configuredVehicleMotion = vehicleMotion || scene.vehicleMotion || {};
  const env = scene.environment || {};
  const isProductStudio = env.studioLighting === true;
  const background = env.background || "#05060a";
  const controlsCfg = scene.controls || {};
  const cameraConstraints = useMemo(() => resolveCameraConstraints(scene.controls), [scene.controls]);
  const machineIsDriving = scene.machine?.enabled
    && (machine?.state === "driving" || machine?.state === "harvesting");
  // 机器状态面板的“行驶/收割”采用相对运动演示（Maxwell 式）：整车固定在画面中心，
  // 地面按车速向后滚动（TreadmillGround）+ 轮下辊台反转（RollerDyno），轮组原地转。
  // 车速统一取遥测 speed（km/h→m/s）：轮组 ω=v/R（parts-motion speedRefMs），
  // 地面滚速、辊缘线速同用该 v，全链路同源不打滑。
  const machineGroundSpeed = machineIsDriving
    ? ((Number(machine?.telemetry?.speed) || 0) * 1000) / 3600
    : 0;
  const resolvedVehicleMotion = machineIsDriving
    ? { ...configuredVehicleMotion, enabled: false }
    : configuredVehicleMotion;
  const stageGroundY = scene.assemblyMeta?.groundY ?? scene.ground?.y ?? 0;
  const defaultModelId = models[0]?.id;
  const modelById = new Map(renderModels.map((model) => [model.id, model]));
  const childrenById = new Map();
  const assemblyRootRef = useRef(null);
  const adaptiveGround = scene.assemblyMeta?.adaptiveGround !== false
    && (scene.assemblyMeta?.adaptiveGround === true || Boolean(scene.assemblyMeta?.groundOffset));
  const fallbackLiftY = scene.assemblyMeta?.groundOffset?.[1]
    ?? VISUAL_LIMITS.assembly.groundLiftY.default;
  const [assemblyLiftY, setAssemblyLiftY] = useState(adaptiveGround ? fallbackLiftY : 0);
  const [assemblyAlign, setAssemblyAlign] = useState(null);
  const showBoundsOverlay = adaptiveGround
    && (scene.assemblyMeta?.showBounds === true || scene.parameters?.showAssemblyBounds === true);

  // E2E/调试钩子：暴露装配根与轮组分件，供 smoke 脚本量 bbox、验证动作。仅 dev 生效。
  useEffect(() => {
    if (import.meta.env.DEV) {
      window.__SYME_SCENE_DEBUG = {
        getAssemblyRoot: () => assemblyRootRef.current,
        findPart: (id) => {
          let hit = null;
          assemblyRootRef.current?.traverse?.((o) => { if (o.name === id) hit = o; });
          return hit;
        },
      };
    }
    return () => { delete window.__SYME_SCENE_DEBUG; };
  }, []);

  useEffect(() => {
    if (!adaptiveGround) {
      setAssemblyLiftY(0);
      setAssemblyAlign(null);
      return;
    }
    setAssemblyLiftY(fallbackLiftY);
    setAssemblyAlign(null);
  }, [adaptiveGround, fallbackLiftY, scene.id, models.length]);

  renderModels.forEach((model) => {
    if (!model.parentId || !modelById.has(model.parentId)) return;
    const childrenForParent = childrenById.get(model.parentId) || [];
    childrenForParent.push(model);
    childrenById.set(model.parentId, childrenForParent);
  });

  const renderModel = (entry, ancestry = new Set()) => {
    if (ancestry.has(entry.id)) return null;
    const nextAncestry = new Set(ancestry);
    nextAncestry.add(entry.id);
    const ModelComponent = entry.url ? ViewerModel : EmptyViewerModel;
    return (
      <ModelLoadBoundary
        key={`${entry.id}-${modelReloadTokens?.[entry.id] || 0}`}
        modelId={entry.id}
        modelUrl={entry.url}
        label={entry.label}
        resetKey={`${entry.url || "empty"}-${modelReloadTokens?.[entry.id] || 0}`}
        onError={onModelError}
      >
        <Suspense fallback={showLoading ? <ModelLoadingPlaceholder label={entry.label} /> : null}>
          <ModelComponent
            entry={entry}
            dracoPath={scene.dracoDecoderPath || "/draco/"}
            variant={variant}
            visible={visibility[entry.id] !== false}
            modelRefCb={(id, g) => {
              if (g) modelRefs.current.set(id, g);
              else modelRefs.current.delete(id);
            }}
            onInspect={onInspect}
            motionPreview={motionPreview?.modelId === entry.id ? motionPreview : null}
            selectedNodeIds={selectedNodeIds?.[entry.id] || []}
            onNodeSelect={onNodeSelect}
            materialMode={scene.renderer?.materialMode}
            textureAnisotropy={scene.renderer?.textureAnisotropy}
          >
            {(childrenById.get(entry.id) || []).map((child) => renderModel(child, nextAncestry))}
          </ModelComponent>
        </Suspense>
      </ModelLoadBoundary>
    );
  };

  const rootModels = renderModels.filter((model) => !model.parentId || !modelById.has(model.parentId));
  // 爆炸视图只作用于装配分件（有 assemblyId 的根模型），仓库背景等不参与
  const explodeModelIds = useMemo(
    () => rootModels
      .filter((model) => model.assemblyId && !model.warehouseRole)
      .map((model) => model.id),
    [rootModels]
  );

  return (
    <>
      <ModelSettleRenderer models={models} modelsInfo={modelsInfo} controlsRef={controlsRef} />
      <RendererSettings renderer={scene.renderer || {}} />
      <color attach="background" args={[background]} />
      {isProductStudio && <StudioLighting />}
      {!isProductStudio && <ambientLight intensity={env.ambientIntensity ?? 0.3} />}
      {!isProductStudio && env.keyLight && (
        <directionalLight
          position={env.keyLight.position}
          intensity={env.keyLight.intensity ?? 1}
          color={env.keyLight.color || "#ffffff"}
          castShadow
        />
      )}
      {!isProductStudio && env.fillLight && (
        <pointLight
          position={env.fillLight.position}
          intensity={env.fillLight.intensity ?? 1}
          color={env.fillLight.color || "#b7d8ff"}
          distance={env.fillLight.distance ?? 30}
        />
      )}
      {!isProductStudio && env.rimLight && (
        <directionalLight
          position={env.rimLight.position}
          intensity={env.rimLight.intensity ?? 1}
          color={env.rimLight.color || "#ffffff"}
        />
      )}
      {!isProductStudio && (env.preset || env.files) && (
        <Suspense fallback={null}>
          <Environment preset={env.preset} files={env.files} background={false} />
          <EnvironmentReadyProbe />
        </Suspense>
      )}

      <SceneNodeExtensions
        extensions={scene.extensions.filter((extension) => extension.kind !== "effect")}
        runtime={runtime}
      />

      <SceneEffectExtensions
        extensions={scene.extensions.filter((extension) => extension.kind === "effect")}
        runtime={runtime}
      />

      {isProductStudio && scene.ground?.enabled ? (
        <StudioFloor
          ground={scene.ground}
          background={background}
          models={renderModels}
          modelsInfo={modelsInfo}
          modelRefs={modelRefs}
          visibility={visibility}
          assemblyLiftY={assemblyLiftY}
        />
      ) : (
        <SceneGround config={scene.ground} />
      )}
      {machineIsDriving && scene.ground?.enabled !== false && (
        <TreadmillGround
          speed={machineGroundSpeed}
          y={(scene.ground?.y ?? 0) + 0.004}
          size={220}
          color={scene.ground?.color}
        />
      )}
      {machineIsDriving && <RollerDyno playing linearSpeed={machineGroundSpeed} />}
      <SceneParticles config={scene.particles} />

      <group ref={assemblyRootRef} name="assembly-root">
        {rootModels.map((entry) => renderModel(entry))}
        {scene.machine?.enabled && (
          <GrainFillVisual modelRefs={modelRefs} machine={machine} />
        )}
      </group>

      <AssemblyExplodeDriver
        modelRefs={modelRefs}
        modelIds={explodeModelIds}
        level={assemblyExplodeLevel}
      />

      {adaptiveGround && (
        <AssemblyGroundAligner
          enabled
          modelRefs={modelRefs}
          models={models}
          visibility={visibility}
          groundY={scene.assemblyMeta?.groundY ?? scene.ground?.y ?? 0}
          wheelPatterns={scene.assemblyMeta?.wheelModelIdPatterns}
          fallbackLiftY={fallbackLiftY}
          assemblyRootRef={assemblyRootRef}
          onAligned={(result) => {
            setAssemblyLiftY(result.liftY);
            setAssemblyAlign(result);
            onAssemblyAligned?.(result);
          }}
        />
      )}

      <AssemblyBoundsOverlay
        enabled={showBoundsOverlay}
        result={assemblyAlign}
      />

      {scene.machine?.enabled && (
        <>
          <MachineSimTicker enabled={Boolean(scene.machine?.enabled)} runtime={runtime} />
          <HarvesterAnimationDriver
            modelRefs={modelRefs}
            modelId={renderModels[0]?.id}
            modelIds={renderModels.map((model) => model.id)}
            machine={machine}
            partMotionNodes={partMotionNodes}
            manualToggles={partMotionToggles}
            clipRegistry={MODEL_CLIP_REGISTRY}
          />
        </>
      )}

      <VehicleMotionDriver
        rootRef={assemblyRootRef}
        config={resolvedVehicleMotion}
        motionKey={models.map((model) => `${model.id}:${model.url || ""}`).join("|")}
        onStop={() => onVehicleMotionStop?.()}
      />

      {!isProductStudio && env.contactShadow && (
        <ContactShadows
          position={env.contactShadowPosition || [0, 0.02, 0]}
          opacity={0.55}
          scale={env.contactShadowScale || 8}
          blur={2.2}
          far={3}
          frames={env.contactShadowFrames ?? 1}
        />
      )}

      <SceneEffects config={isProductStudio && (!scene.visualPreset || scene.visualPreset === "custom")
        ? { enabled: scene.effects?.enabled, smaa: scene.effects?.smaa }
        : { ...scene.effects, colorGrade: scene.colorGrade }}
      />

      {hotspots.map((spot) => (
        <Hotspot
          key={spot.id}
          spot={spot}
          modelRefs={modelRefs}
          defaultModelId={defaultModelId}
          showcase={showcase}
          onLookHere={onHotspotLookHere}
          onSelect={spot.shotId ? onHotspotSelect : undefined}
          active={onHotspotSelect && spot.shotId ? spot.shotId === shot?.id : activeHotspot === spot.id}
          onToggle={setActiveHotspot}
          assemblyLiftY={adaptiveGround ? assemblyLiftY : 0}
        />
      ))}

      <CameraRig
        shot={shot}
        controlsRef={controlsRef}
        assemblyLiftY={adaptiveGround ? assemblyLiftY : 0}
      />
      <OrbitControls
        ref={controlsRef}
        makeDefault
        autoRotate={autoRotate}
        onStart={() => {
          if (runtime.getState().autoPlay) {
            runtime.dispatch({ type: "autoplay/set", payload: { value: false } });
          }
        }}
        autoRotateSpeed={controlsCfg.autoRotateSpeed ?? 0.6}
        enableDamping={controlsCfg.enableDamping !== false}
        dampingFactor={controlsCfg.dampingFactor ?? 0.08}
        enablePan={controlsCfg.enablePan ?? true}
        enableRotate={controlsCfg.enableRotate ?? true}
        enableZoom={controlsCfg.enableZoom ?? true}
        screenSpacePanning={controlsCfg.screenSpacePanning ?? true}
        rotateSpeed={controlsCfg.rotateSpeed ?? 0.7}
        zoomSpeed={controlsCfg.zoomSpeed ?? 0.8}
        panSpeed={controlsCfg.panSpeed ?? 0.8}
        minDistance={Math.min(controlsCfg.minDistance ?? 1.5, shot?.fitDistance ?? Infinity)}
        maxDistance={Math.max(controlsCfg.maxDistance ?? 80, shot?.fitDistance ?? 0)}
        minPolarAngle={controlsCfg.minPolarAngle ?? 0.12}
        maxPolarAngle={controlsCfg.maxPolarAngle ?? cameraConstraints.maxPolarAngle}
      />
      <CameraGroundGuard
        controlsRef={controlsRef}
        groundY={stageGroundY}
        constraints={cameraConstraints}
      />
    </>
  );
}


export { SceneContent };
