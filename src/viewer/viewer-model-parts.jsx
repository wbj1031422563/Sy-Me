/*
 * SceneViewer 的模型挂载层：ViewerModel（GLB 挂载 + 体检 + 材质变体）、
 * 空模型占位、加载占位与错误边界。拆分自 SceneViewer.jsx。
 */
import { Component, useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { Html, useGLTF } from "@react-three/drei";
import * as THREE from "three";
import TWEEN from "@tweenjs/tween.js";
import { buildNodeHierarchy, inspectModel, PREFIX } from "./conventions.js";
import { describeAnimationClips } from "./animation-clips.js";
import ModelClipAnimationDriver from "./ModelClipAnimationDriver.jsx";
import ModelMotionDriver from "./ModelMotionDriver.jsx";
import MotionDiagnostics from "./MotionDiagnostics.jsx";
import { GLTF_CACHE_REFERENCES, MODEL_CLIP_REGISTRY } from "./viewer-registries.js";

function applyMaterialPreset(baseMaterial, preset) {
  const material = preset.physical
    ? new THREE.MeshPhysicalMaterial({
      color: baseMaterial.color?.clone?.() || 0xffffff,
      map: baseMaterial.map || null,
      alphaMap: baseMaterial.alphaMap || null,
      aoMap: baseMaterial.aoMap || null,
      bumpMap: baseMaterial.bumpMap || null,
      displacementMap: baseMaterial.displacementMap || null,
      emissiveMap: baseMaterial.emissiveMap || null,
      metalnessMap: baseMaterial.metalnessMap || null,
      normalMap: baseMaterial.normalMap || null,
      roughnessMap: baseMaterial.roughnessMap || null,
      emissive: baseMaterial.emissive?.clone?.() || 0x000000,
      emissiveIntensity: baseMaterial.emissiveIntensity ?? 1,
      metalness: baseMaterial.metalness ?? 0,
      roughness: baseMaterial.roughness ?? 0.5,
      normalScale: baseMaterial.normalScale?.clone?.() || new THREE.Vector2(1, 1),
      opacity: baseMaterial.opacity ?? 1,
      transparent: baseMaterial.transparent ?? false,
      alphaTest: baseMaterial.alphaTest ?? 0,
      side: baseMaterial.side ?? THREE.FrontSide,
      vertexColors: baseMaterial.vertexColors ?? false,
      flatShading: baseMaterial.flatShading ?? false,
    })
    : baseMaterial.clone();
  if (preset.color && material.color) material.color.set(preset.color);
  if (preset.metalness != null && "metalness" in material) {
    material.metalness = preset.metalness;
  }
  if (preset.roughness != null && "roughness" in material) {
    material.roughness = preset.roughness;
  }
  if (preset.emissive && material.emissive) {
    material.emissive.set(preset.emissive);
    material.emissiveIntensity = preset.emissiveIntensity ?? 0.3;
  }
  if (preset.clearcoat != null && "clearcoat" in material) {
    material.clearcoat = preset.clearcoat;
    material.clearcoatRoughness = preset.clearcoatRoughness ?? 0.12;
  }
  if (preset.opacity != null) {
    material.opacity = preset.opacity;
    material.transparent = preset.opacity < 1 || preset.transparent === true;
  }
  material.needsUpdate = true;
  return material;
}

function NodeSelectionHelpers({ root, parentRef, selectedNodeIds }) {
  const helpersRef = useRef([]);

  useEffect(() => {
    const parent = parentRef.current?.parent;
    if (!parent || selectedNodeIds.length === 0) return undefined;
    const selected = new Set(selectedNodeIds);
    const helpers = [];
    root.traverse((node) => {
      if (!selected.has(node.userData?.__editorNodeKey)) return;
      const helper = new THREE.BoxHelper(node, 0x78e1ae);
      helper.renderOrder = 999;
      helper.material.depthTest = false;
      helper.material.transparent = true;
      helper.material.opacity = 0.9;
      parent.add(helper);
      helpers.push(helper);
    });
    helpersRef.current = helpers;
    return () => {
      helpers.forEach((helper) => {
        parent.remove(helper);
        helper.geometry.dispose();
        helper.material.dispose();
      });
      helpersRef.current = [];
    };
  }, [root, parentRef, selectedNodeIds]);

  useFrame(() => {
    helpersRef.current.forEach((helper) => helper.update());
  });

  return null;
}

function ViewerModel({
  entry,
  dracoPath,
  variant,
  visible,
  modelRefCb,
  onInspect,
  motionPreview,
  selectedNodeIds = [],
  onNodeSelect,
  materialMode,
  textureAnisotropy = 0,
  children,
}) {
  const gl = useThree((state) => state.gl);
  const gltf = useGLTF(entry.url, dracoPath);
  const scene3 = useMemo(() => gltf.scene.clone(true), [gltf]);

  useEffect(() => {
    if (!entry.url) return undefined;
    GLTF_CACHE_REFERENCES.set(entry.url, (GLTF_CACHE_REFERENCES.get(entry.url) || 0) + 1);
    return () => {
      const remaining = (GLTF_CACHE_REFERENCES.get(entry.url) || 1) - 1;
      if (remaining > 0) {
        GLTF_CACHE_REFERENCES.set(entry.url, remaining);
        return;
      }
      GLTF_CACHE_REFERENCES.delete(entry.url);
      if (typeof useGLTF.clear === "function") useGLTF.clear(entry.url);
    };
  }, [entry.url]);

  // 贴图锐化：在倾斜视角下减少糊感（各向异性过滤）
  useEffect(() => {
    if (gltf.animations?.length) {
      MODEL_CLIP_REGISTRY.set(entry.id, { root: scene3, animations: gltf.animations });
    } else {
      MODEL_CLIP_REGISTRY.delete(entry.id);
    }
    return () => MODEL_CLIP_REGISTRY.delete(entry.id);
  }, [entry.id, scene3, gltf.animations]);

  useEffect(() => {
    if (!textureAnisotropy) return;
    const max = Math.min(Number(gl?.capabilities?.getMaxAnisotropy?.()) || 1, Number(textureAnisotropy) || 1);
    if (!Number.isFinite(max) || max <= 1) return;
    scene3.traverse((node) => {
      if (!node.isMesh) return;
      const materials = Array.isArray(node.material) ? node.material : [node.material];
      materials.forEach((material) => {
        ["map", "normalMap", "roughnessMap", "metalnessMap", "aoMap", "emissiveMap", "bumpMap"].forEach((slot) => {
          const texture = material?.[slot];
          if (texture && "anisotropy" in texture) {
            texture.anisotropy = max;
            texture.needsUpdate = true;
          }
        });
      });
    });
  }, [scene3, gl, textureAnisotropy]);
  const clipPreview = motionPreview || entry.clipAnimation
    ? {
      ...(motionPreview || {}),
      clipId: motionPreview?.clipId || entry.clipAnimation?.clipId,
      clipRate: motionPreview?.clipRate ?? entry.clipAnimation?.rate ?? 1,
      clipPlaying: motionPreview?.clipPlaying ?? entry.clipAnimation?.playing ?? false,
    }
    : null;
  const groupRef = useRef(null);
  const invalidate = useThree((state) => state.invalidate);
  const meshMaterials = useMemo(() => {
    const meshes = [];
    scene3.traverse((mesh) => {
      if (mesh.isMesh && mesh.material) meshes.push([mesh, mesh.material]);
    });
    return meshes;
  }, [scene3]);

  useEffect(() => {
    buildNodeHierarchy(scene3, { annotate: true });
  }, [scene3]);

  useEffect(() => {
    const overrides = entry.nodeVisibility || {};
    scene3.traverse((node) => {
      const userData = node.userData || (node.userData = {});
      if (userData.__editorDefaultVisible == null) {
        userData.__editorDefaultVisible = node.visible;
      }
      const key = userData.__editorNodeKey;
      node.visible = Object.prototype.hasOwnProperty.call(overrides, key)
        ? overrides[key] !== false
        : userData.__editorDefaultVisible;
    });
  }, [scene3, entry.nodeVisibility]);

  useEffect(() => {
    buildNodeHierarchy(scene3, { annotate: true });
    const deltas = entry.nodeTransformDeltas || {};
    scene3.traverse((node) => {
      if (!node.userData.__editorBaseTransform) {
        node.userData.__editorBaseTransform = {
          position: node.position.clone(),
          rotation: node.rotation.clone(),
          scale: node.scale.clone(),
        };
      }
      const base = node.userData.__editorBaseTransform;
      const delta = deltas[node.userData?.__editorNodeKey];
      if (!delta) {
        node.position.copy(base.position);
        node.rotation.copy(base.rotation);
        node.scale.copy(base.scale);
        node.updateMatrix();
        return;
      }
      const position = delta.position || [0, 0, 0];
      const rotation = delta.rotation || [0, 0, 0];
      const scale = delta.scale ?? 1;
      node.position.set(
        base.position.x + (position[0] || 0),
        base.position.y + (position[1] || 0),
        base.position.z + (position[2] || 0),
      );
      node.rotation.set(
        base.rotation.x + (rotation[0] || 0),
        base.rotation.y + (rotation[1] || 0),
        base.rotation.z + (rotation[2] || 0),
        base.rotation.order,
      );
      node.scale.set(
        base.scale.x * scale,
        base.scale.y * scale,
        base.scale.z * scale,
      );
      node.updateMatrix();
    });
  }, [scene3, entry.nodeTransformDeltas]);

  useEffect(() => {
    if (gltf.animations?.length > 0 || entry.motionTracks?.length > 0) return undefined;
    scene3.updateMatrixWorld(true);
    scene3.traverse((node) => {
      node.updateMatrix();
      node.matrixAutoUpdate = false;
    });
    scene3.updateMatrixWorld(true);
    return () => {
      scene3.traverse((node) => {
        node.matrixAutoUpdate = true;
      });
    };
  }, [entry.motionTracks?.length, gltf.animations?.length, scene3, entry.nodeTransformDeltas]);

  useEffect(() => {
    if (!entry.variantTarget && !entry.material) return;
    for (const [mesh] of meshMaterials) {
      mesh.castShadow = true;
      mesh.receiveShadow = true;
    }
  }, [meshMaterials, entry.variantTarget, entry.material]);

  // 体检 + 命名约定解析，上报给外壳
  useEffect(() => {
    if (!onInspect) return;
    const motionTrackIds = (entry.motionTracks || [])
      .filter((track) => scene3.getObjectByName(track.node))
      .map((track) => track.id);
    onInspect(entry.id, {
      ...inspectModel(scene3),
      motionTrackIds,
      animationNames: describeAnimationClips(gltf.animations || []),
    }, entry.url);
  }, [gltf.animations, scene3, entry.id, entry.motionTracks, entry.url, onInspect]);

  // 进场渐显（gamemcu 式的分块出现）：缩放从 1% 弹到目标值
  useEffect(() => {
    const g = groupRef.current;
    if (!g) return;
    if (entry.autoFrame) {
      const box = new THREE.Box3().setFromObject(scene3);
      if (!box.isEmpty()) {
        const center = box.getCenter(new THREE.Vector3());
        const anchor = new THREE.Vector3(...(entry.position || [0, 0, 0]));
        g.position.set(
          anchor.x - center.x,
          anchor.y - box.min.y,
          anchor.z - center.z
        );
      }
    }
    const target = entry.scale ?? 1;
    // demand 渲染下，GLB 挂载帧之后纹理上传/材质编译仍需若干帧才完整，
    // 挂载后一小段时间内持续请求渲染，保证大模型首帧一定被画出来。
    const settleFrames = entry.reveal === false ? 30 : null;
    if (settleFrames) {
      let count = 0;
      const tick = () => {
        count += 1;
        invalidate();
        if (count < settleFrames) raf = requestAnimationFrame(tick);
      };
      let raf = requestAnimationFrame(tick);
      return () => cancelAnimationFrame(raf);
    }
    if (entry.reveal === false) {
      g.scale.setScalar(target);
      invalidate();
      return;
    }
    g.scale.setScalar(target * 0.01);
    const tween = new TWEEN.Tween({ v: target * 0.01 })
      .to({ v: target }, 900)
      .easing(TWEEN.Easing.Cubic.Out)
      .onUpdate(({ v }) => {
        g.scale.setScalar(v);
        invalidate();
      })
      .start();
    invalidate();
    return () => tween.stop();
  }, [invalidate, scene3, entry.autoFrame, entry.position, entry.scale, entry.reveal]);

  // 材质：变体目标模型用 variant，其他模型可用 entry.material 做覆盖；都没有则保留原材质
  useEffect(() => {
    const preset = entry.variantTarget ? variant : entry.material;
    const materialOverrides = entry.materialOverrides || [];
    if ((!preset || preset.useOriginal) && materialOverrides.length === 0) return;

    const hasVariantSlot = (material) => material?.name?.startsWith(PREFIX.VARIANT_SLOT);
    const variantSlots = entry.variantTarget && meshMaterials.some(([, original]) =>
      Array.isArray(original) ? original.some(hasVariantSlot) : hasVariantSlot(original)
    );
    const generated = new Map();
    const replaceMaterial = (material) => {
      if (!material) return material;
      const override = materialOverrides.find((item) => item.materialName === material.name);
      const nextPreset = override || preset;
      if (!nextPreset || nextPreset.useOriginal || (!override && variantSlots && !hasVariantSlot(material))) {
        return material;
      }
      const generatedKey = override ? `${material.uuid}:${override.materialName}` : material;
      if (!generated.has(generatedKey)) {
        generated.set(generatedKey, applyMaterialPreset(material, nextPreset));
      }
      return generated.get(generatedKey);
    };

    for (const [mesh, original] of meshMaterials) {
      mesh.material = Array.isArray(original)
        ? original.map(replaceMaterial)
        : replaceMaterial(original);
    }

    // 切换预设或卸载前恢复 GLB 的材质引用，只释放预设生成的副本。
    return () => {
      for (const [mesh, original] of meshMaterials) mesh.material = original;
      for (const material of generated.values()) material.dispose();
    };
  }, [meshMaterials, variant, entry.variantTarget, entry.material, entry.materialOverrides]);

  useEffect(() => {
    if (materialMode !== "basic" && materialMode !== "flat") return undefined;
    const generated = [];
    const previousMaterials = new Map();
    const simplify = (material) => {
      if (!material) return material;
      const basic = new THREE.MeshBasicMaterial({
        alphaMap: material.alphaMap || null,
        alphaTest: material.alphaTest ?? 0,
        color: material.color?.clone?.() || 0xffffff,
        // 性能降级仍保留原始贴图，避免模型在低端设备上变成无纹理轮廓。
        map: material.map || null,
        opacity: material.opacity ?? 1,
        side: material.side ?? THREE.FrontSide,
        transparent: material.transparent ?? false,
        vertexColors: material.vertexColors ?? false,
      });
      basic.name = material.name || "performance-material";
      generated.push(basic);
      return basic;
    };
    meshMaterials.forEach(([mesh]) => {
      const material = mesh.material;
      previousMaterials.set(mesh, material);
      mesh.material = Array.isArray(material) ? material.map(simplify) : simplify(material);
    });
    return () => {
      previousMaterials.forEach((material, mesh) => {
        mesh.material = material;
      });
      generated.forEach((material) => material.dispose());
    };
  }, [materialMode, meshMaterials]);

  return (
    <group
      ref={(g) => {
        groupRef.current = g;
        modelRefCb(entry.id, g);
      }}
      name={`model-${entry.id}`}
      position={entry.position || [0, 0, 0]}
      rotation={entry.rotation || [0, 0, 0]}
      scale={entry.scale ?? 1}
      visible={visible}
    >
      <primitive
        object={scene3}
        onClick={(event) => {
          event.stopPropagation();
          const nodeId = event.object?.userData?.__editorNodeKey;
          if (nodeId) onNodeSelect?.(entry.id, nodeId, { multi: Boolean(event.shiftKey) });
        }}
      />
      {gltf.animations?.length > 0 && (
        <ModelClipAnimationDriver
          root={scene3}
          animations={gltf.animations}
          preview={clipPreview}
        />
      )}
      {entry.motionTracks?.length > 0 && (
        <>
          <ModelMotionDriver root={scene3} definitions={entry.motionTracks} preview={motionPreview} />
          <MotionDiagnostics
            root={scene3}
            containerRef={groupRef}
            definitions={entry.motionTracks}
            visible={motionPreview?.diagnostics}
          />
        </>
      )}
      {children}
      <NodeSelectionHelpers
        root={scene3}
        parentRef={groupRef}
        selectedNodeIds={selectedNodeIds}
      />
    </group>
  );
}

class ModelLoadBoundary extends Component {
  state = { error: null };

  static getDerivedStateFromError(error) {
    return { error };
  }

  componentDidCatch(error) {
    this.props.onError?.(this.props.modelId, error, this.props.modelUrl);
  }

  componentDidUpdate(previousProps) {
    if (previousProps.resetKey !== this.props.resetKey && this.state.error) {
      this.setState({ error: null });
    }
  }

  render() {
    if (this.state.error) {
      return (
        <Html center zIndexRange={[30, 0]}>
          <div className="scene-viewer-model-error" role="status">
            <strong>模型加载失败</strong>
            <span>{this.props.label || this.props.modelId}</span>
            <small>可在右侧模型管理中重试</small>
          </div>
        </Html>
      );
    }
    return this.props.children;
  }
}

function ModelLoadingPlaceholder({ label }) {
  return (
    <Html center zIndexRange={[25, 0]}>
      <div className="scene-viewer-model-loading" role="status">
        <span className="scene-viewer-model-loading-dot" />
        <span>正在加载 {label || "模型"}</span>
      </div>
    </Html>
  );
}

function EmptyViewerModel({ entry, visible, modelRefCb, children }) {
  const groupRef = useRef(null);

  useEffect(() => {
    modelRefCb(entry.id, groupRef.current);
    return () => modelRefCb(entry.id, null);
  }, [entry.id, modelRefCb]);

  return (
    <group
      ref={groupRef}
      name={`model-${entry.id}`}
      position={entry.position || [0, 0, 0]}
      rotation={entry.rotation || [0, 0, 0]}
      scale={entry.scale || 1}
      visible={visible}
    >
      <Html center distanceFactor={6} zIndexRange={[10, 0]}>
        <div className="scene-viewer-empty-model-label">{entry.label || "未加载模型"}</div>
      </Html>
      {children}
    </group>
  );
}

export {
  NodeSelectionHelpers,
  ViewerModel,
  ModelLoadBoundary,
  ModelLoadingPlaceholder,
  EmptyViewerModel,
};
