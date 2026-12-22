import { useEffect, useMemo, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { Grid, OrbitControls } from "@react-three/drei";
import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { MeshoptDecoder } from "three-stdlib";
import {
  listSpinCandidates,
  suggestRate,
  toMotionDefSnippet,
} from "../../core/motion/motion-analysis.js";
import {
  createMotionVerifier,
  formatVerdict,
} from "../../core/motion/motion-verify.js";
import {
  MOTION_LAB_MODELS,
  getMotionDefsForModel,
  motionLabPartUrl,
} from "../../core/motion/motion-lab-models.js";
import "./motion-lab.less";

const AXIS_OPTIONS = ["x", "y", "z"];
const AXIS_VECTORS = {
  x: [1, 0, 0],
  y: [0, 1, 0],
  z: [0, 0, 1],
};

/** PreviewModel 捕获的基准 position（MotionProbe 漂移基准），WeakMap<node, Vector3> */
const BASE_POSE = new WeakMap();

/** pivot:"center" 首算缓存，WeakMap<node, Vector3>（与生产 pivotCache 同策略） */
const PIVOT_CACHE = new WeakMap();

/**
 * 动作实验室：轴心自动分析 + 人工调整 + 运行时验证。
 *
 * 流程：选分件 → GLTFLoader 解析 → listSpinCandidates 自动分析（轴类/盘类、
 * 轴向、pivot 类型、置信度）→ 点选候选节点进入 3D 预览真实转动（与生产
 * applySpinWithPivot 同一套 P·R·P⁻¹ 数学）→ 改轴/支点/转速即时生效 →
 * 验证器读节点四元数/位置出「在转/漂移/未动」结论 → 复制注册代码贴进
 * parts-motion.js 的 PART_MOTION_DEFS。
 */
export default function MotionLabPage() {
  const [modelId, setModelId] = useState("");        // 车型 id
  const [partId, setPartId] = useState("");          // 分件 id
  const [candidates, setCandidates] = useState(null); // null=未加载
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [selected, setSelected] = useState(null);
  const [partRoot, setPartRoot] = useState(null);
  const [snippet, setSnippet] = useState("");
  const [activeState, setActiveState] = useState(""); // 状态按钮组（影响预览里注册动作的启停）
  const probeTextRef = useRef(null);
  const [copied, setCopied] = useState(false);

  const modelEntry = MOTION_LAB_MODELS.find((m) => m.id === modelId) || null;
  // 该车型已注册的动作（生产注册表过滤）：后续预览端按 activeState 叠加驱动
  const registeredDefs = useMemo(
    () => (modelEntry ? getMotionDefsForModel(modelEntry) : []),
    [modelEntry]
  );

  async function loadPart(nextModelId, nextPartId) {
    const entry = MOTION_LAB_MODELS.find((m) => m.id === nextModelId);
    const nextPart = entry?.parts.find((p) => p.id === nextPartId);
    if (!entry || !nextPart) return;
    setModelId(nextModelId);
    setPartId(nextPartId);
    setSelected(null);
    setCandidates(null);
    setError("");
    setLoading(true);
    try {
      const loader = new GLTFLoader();
      if (typeof loader.setMeshoptDecoder === "function") {
        loader.setMeshoptDecoder(MeshoptDecoder);
      }
      const url = motionLabPartUrl(entry, nextPart.file);
      const gltf = await loader.loadAsync(url);
      const root = gltf.scene;
      // 分析依赖 matrixWorld：挂到临时场景并强制更新一次。
      // root 本体保留引用（后续 3D 预览要以 <primitive object={root}> 整树
      // 挂进 R3F——挂子节点会因对象已有 parent 而渲染不出来）
      new THREE.Scene().add(root);
      root.updateMatrixWorld(true);
      const found = listSpinCandidates(root);
      setPartRoot(root);
      setCandidates(found.slice(0, 40));
    } catch (err) {
      setError(`加载失败：${String(err?.message || err).slice(0, 140)}`);
    } finally {
      setLoading(false);
    }
  }

  function pickCandidate(candidate) {
    setSelected({
      ...candidate,
      axis: candidate.analysis.axis || "y",
      pivot: candidate.analysis.pivot || "center",
      rate: suggestRate(candidate.analysis),
      playing: true,
      speedScale: 1,
    });
    setSnippet("");
    setCopied(false);
  }

  function copySnippet() {
    if (!selected) return;
    const text = toMotionDefSnippet({
      name: selected.name,
      modelId: partId,
      analysis: selected,
      rate: selected.rate,
    });
    setSnippet(text);
    navigator.clipboard?.writeText(text).then(
      () => { setCopied(true); setTimeout(() => setCopied(false), 2000); },
      () => {},
    );
  }

  return (
    <div className="motion-lab">
      <header className="motion-lab-header">
        <span className="motion-lab-kicker">动作实验室</span>
        <h2>轴心分析与动作调参</h2>
        <p>
          选车型与分件，自动分析各节点的旋转轴与轴心类型（轴类件取长轴、盘类件取最短边法向，
          三向相近用角向熵切片方差法）。点选候选节点进入 3D
          预览真实转动并微调，已注册部件叠加生产动作参数，满意后复制注册代码贴进 <code>parts-motion.js</code>。
        </p>
      </header>

      <div className="motion-lab-body">
        <aside className="motion-lab-side">
          <label className="motion-lab-field">
            <span>车型</span>
            <select
              value={modelId}
              onChange={(e) => {
                setModelId(e.target.value);
                setPartId("");
                setCandidates(null);
                setSelected(null);
                setActiveState("");
              }}
            >
              <option value="">— 选择车型 —</option>
              {MOTION_LAB_MODELS.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}{m.ready ? "" : "（仅分析）"}
                </option>
              ))}
            </select>
          </label>
          <label className="motion-lab-field">
            <span>分件</span>
            <select
              value={partId}
              disabled={!modelEntry}
              onChange={(e) => loadPart(modelId, e.target.value)}
            >
              <option value="">— 选择分件 GLB —</option>
              {(modelEntry?.parts || []).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label}
                </option>
              ))}
            </select>
          </label>
          {modelEntry && (
            <div className="motion-lab-field">
              <span>状态预览</span>
              <div className="motion-lab-states">
                {modelEntry.states.map((s) => (
                  <button
                    key={s}
                    type="button"
                    className={activeState === s ? "is-active" : ""}
                    onClick={() => setActiveState(activeState === s ? "" : s)}
                  >
                    {s}
                  </button>
                ))}
              </div>
            </div>
          )}
          {loading && <p className="motion-lab-status">解析中…大件可能需要几十秒</p>}
          {error && <p className="motion-lab-error">{error}</p>}
          {candidates && (
            <ul className="motion-lab-candidates">
              {candidates.length === 0 && <li>未发现可旋转候选节点</li>}
              {candidates.map((c) => (
                <li
                  key={c.node.uuid}
                  className={`motion-lab-candidate ${selected?.node === c.node ? "is-active" : ""}`}
                >
                  <button type="button" onClick={() => pickCandidate(c)}>
                    <strong>{c.name}</strong>
                    <small>
                      {c.analysis.shape === "shaft"
                        ? "轴类"
                        : c.analysis.shape === "disc"
                          ? "盘类"
                          : c.analysis.shape === "rotational"
                            ? "回转体"
                            : "三向相近"}
                      {c.analysis.axis ? ` · 轴 ${c.analysis.axis}` : " · 轴待定"}
                      {c.analysis.pivot === "center" ? " · pivot" : " · 原点在轴上"}
                      {" · 置信度 "}
                      {Math.round(c.analysis.confidence * 100)}%
                    </small>
                    {c.analysis.warnings.length > 0 && <em>{c.analysis.warnings[0]}</em>}
                  </button>
                </li>
              ))}
            </ul>
          )}
        </aside>

        <main className="motion-lab-main">
          {selected ? (
            <>
              <div className="motion-lab-canvas">
                <Canvas camera={{ position: [3, 2, 4], fov: 50 }}>
                  <color attach="background" args={["#20242a"]} />
                  <ambientLight intensity={0.9} />
                  <directionalLight position={[5, 8, 5]} intensity={1.2} />
                  {partRoot && <primitive object={partRoot} />}
                  <SpinDriver
                    node={selected.node}
                    axis={selected.axis}
                    pivot={selected.pivot}
                    rate={selected.rate}
                    playing={selected.playing}
                    speedScale={selected.speedScale}
                  />
                  <MotionProbe
                    node={selected.node}
                    playing={selected.playing}
                    probeRef={probeTextRef}
                    probeKey={`${selected.axis}:${selected.pivot}:${selected.rate}`}
                  />
                  <Grid
                    args={[10, 10]}
                    cellColor="#3a4048"
                    sectionColor="#556677"
                    fadeDistance={20}
                    infiniteGrid
                  />
                  <CameraFit partRoot={partRoot} />
                  <OrbitControls makeDefault />
                </Canvas>
                <div className="motion-lab-probe" ref={probeTextRef}>采样中…</div>
              </div>
              <div className="motion-lab-controls">
                <div className="motion-lab-row">
                  <span>节点</span>
                  <code>{selected.name}</code>
                </div>
                {(() => {
                  const reg = registeredDefs.find((d) =>
                    d.match.some((token) => selected.name === token || selected.name.includes(token))
                  );
                  return reg ? (
                    <div className="motion-lab-row motion-lab-registered">
                      <span>生产注册</span>
                      <code>
                        {reg.id} · {reg.kind}
                        {reg.kind === "spin" ? ` · 轴 ${reg.axis} · ${reg.rate} rad/s` : ""}
                        {reg.pivot ? " · pivot" : ""}
                        {(reg.states || []).join("/")}
                      </code>
                    </div>
                  ) : null;
                })()}
                <label className="motion-lab-row">
                  <span>旋转轴</span>
                  <select
                    value={selected.axis}
                    onChange={(e) => setSelected((s) => ({ ...s, axis: e.target.value }))}
                  >
                    {AXIS_OPTIONS.map((a) => <option key={a} value={a}>{a}</option>)}
                  </select>
                </label>
                <label className="motion-lab-row">
                  <span>轴心</span>
                  <select
                    value={selected.pivot}
                    onChange={(e) => setSelected((s) => ({ ...s, pivot: e.target.value }))}
                  >
                    <option value="node">节点原点（原点在轴线上）</option>
                    <option value="center">几何中心（pivot:&quot;center&quot;）</option>
                  </select>
                </label>
                <label className="motion-lab-row">
                  <span>转速 {selected.rate.toFixed(1)} rad/s</span>
                  <input
                    type="range" min="0.2" max="20" step="0.2"
                    value={selected.rate}
                    onChange={(e) => setSelected((s) => ({ ...s, rate: Number(e.target.value) }))}
                  />
                </label>
                <label className="motion-lab-row">
                  <span>时间倍率 ×{selected.speedScale.toFixed(1)}</span>
                  <input
                    type="range" min="0.1" max="3" step="0.1"
                    value={selected.speedScale}
                    onChange={(e) => setSelected((s) => ({ ...s, speedScale: Number(e.target.value) }))}
                  />
                </label>
                <div className="motion-lab-row">
                  <span>操作</span>
                  <button
                    type="button"
                    onClick={() => setSelected((s) => ({ ...s, playing: !s.playing }))}
                  >
                    {selected.playing ? "暂停" : "播放"}
                  </button>
                  <button type="button" onClick={copySnippet}>
                    {copied ? "已复制 ✓" : "复制注册代码"}
                  </button>
                </div>
                {snippet && <pre className="motion-lab-snippet">{snippet}</pre>}
              </div>
            </>
          ) : (
            <div className="motion-lab-empty">
              <p>← 先在左侧选择分件，再点选候选节点</p>
              <p className="motion-lab-hint">
                已验证案例：018 驱动轮（轴类·原点在轴上）、018 转向轮（盘类·pivot）、
                020 中间传动轴（轴类·pivot）。
              </p>
            </div>
          )}
        </main>
      </div>
    </div>
  );
}

/**
 * 预览场景的旋转驱动（分件整树由外层 <primitive object={partRoot}> 挂进
 * R3F，本组件只每帧对选中节点施加动作）。与生产 parts-motion.
 * applySpinWithPivot 同一套 P·R·P⁻¹ 数学：每帧把节点写回基准姿态再叠加
 * 累计角，轴/支点/转速改动即时生效。不直接复用生产函数——它绑定注册表/
 * 缓存/clipBindings。
 */
function SpinDriver({ node, axis, pivot, rate, playing, speedScale }) {
  const stateRef = useRef({ total: 0, key: "" });
  const baseRef = useRef(null);
  const key = `${axis}:${pivot}:${node.uuid}`;

  const baseRefCapture = useMemo(() => {
    // 组件挂载/节点切换时锁一次基准姿态；轴或支点改动重置累计角。
    // 基准 position 同步进 BASE_POSE 共享表，MotionProbe 的验证器拿它
    // 当漂移基准（pivot 模式下节点 position 每帧被重写，不能拿首采样）。
    return () => {
      baseRef.current = {
        position: node.position.clone(),
        quaternion: node.quaternion.clone(),
      };
      BASE_POSE.set(node, baseRef.current.position);
      stateRef.current = { total: 0, key };
    };
  }, [key, node]);

  // key 变化时重置（useMemo 内函数在渲染期注册，首帧由 tick 调用）
  const needResetRef = useRef(true);
  if (needResetRef.current || baseRef.current?.key !== key) {
    baseRefCapture();
    needResetRef.current = false;
  }

  useFrame((_, delta) => {
    const base = baseRef.current;
    if (!base) return;
    const state = stateRef.current;
    if (playing) state.total += rate * speedScale * Math.min(delta, 0.1);
    const axisVec = new THREE.Vector3(...AXIS_VECTORS[axis]);
    const rotation = new THREE.Quaternion().setFromAxisAngle(axisVec, state.total);
    if (pivot === "center") {
      // 支点必须首算缓存：节点已被转过，每帧重算 bbox 中心会让支点跟着
      // 漂（生产 applySpinWithPivot 的 pivotCache 同理）
      let cached = PIVOT_CACHE.get(node);
      if (!cached) {
        const box = new THREE.Box3().setFromObject(node);
        const center = box.getCenter(new THREE.Vector3());
        const parentInv = new THREE.Matrix4().copy(node.parent.matrixWorld).invert();
        cached = center.applyMatrix4(parentInv);
        PIVOT_CACHE.set(node, cached);
      }
      const pivotPoint = cached;
      const pivotM = new THREE.Matrix4().makeTranslation(pivotPoint.x, pivotPoint.y, pivotPoint.z);
      const pivotInv = pivotM.clone().invert();
      const rotM = new THREE.Matrix4().makeRotationFromQuaternion(rotation);
      const transform = pivotM.multiply(rotM).multiply(pivotInv);
      const baseLocal = new THREE.Matrix4().compose(base.position, base.quaternion, node.scale);
      const newLocal = new THREE.Matrix4().multiplyMatrices(transform, baseLocal);
      const tmpScale = new THREE.Vector3();
      newLocal.decompose(node.position, node.quaternion, tmpScale);
    } else {
      node.quaternion.copy(base.quaternion).premultiply(rotation);
    }
  });

  return null;
}

/**
 * 相机自适应：分件 GLB 的世界尺寸/位置差异极大（CAD 顶点毫米级×根缩放
 * 0.01，位置在车体坐标系几米外），固定相机位对大件会整个跑出画面。
 * 挂载后按 partRoot 世界 bbox 把 OrbitControls target 对准中心、相机
 * 拉到能看全的距离。只跑一次（partRoot 变化时重挂）。
 */
function CameraFit({ partRoot }) {
  const controlsRef = useThree((s) => s.controls);
  const cameraRef = useThree((s) => s.camera);
  const doneRef = useRef(false);
  useEffect(() => {
    doneRef.current = false;
  }, [partRoot]);
  useFrame(() => {
    if (doneRef.current || !partRoot || !controlsRef) return;
    const box = new THREE.Box3().setFromObject(partRoot);
    if (box.isEmpty()) return;
    const center = box.getCenter(new THREE.Vector3());
    const radius = box.getBoundingSphere(new THREE.Sphere()).radius;
    if (!Number.isFinite(radius) || radius <= 0) return;
    const dir = new THREE.Vector3(1, 0.6, 1).normalize();
    cameraRef.position.copy(center).addScaledVector(dir, radius * 2.6);
    controlsRef.target.copy(center);
    controlsRef.update();
    doneRef.current = true;
  });
  return null;
}

/**
 * 验证探针：生产 motion-verify 判定跑在预览 Canvas 里（Canvas 子组件
 * 无法 setState 到页面层，ref 直改文本）。pause 时读不到角增量，
 * 结论如实显示未动。
 */
function MotionProbe({ node, playing, probeRef, probeKey }) {
  const setupRef = useRef(null);
  if (!setupRef.current || setupRef.current.node !== node || setupRef.current.key !== probeKey) {
    setupRef.current = {
      node,
      key: probeKey,
      verifier: createMotionVerifier("preview", {
        node,
        basePosition: BASE_POSE.get(node),
      }),
    };
  }

  useFrame(() => {
    if (!playing) return;
    const { verifier } = setupRef.current;
    const report = verifier.sample();
    if (report && probeRef?.current) {
      probeRef.current.textContent = formatVerdict(report);
    }
  });

  return null;
}
