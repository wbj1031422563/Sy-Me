import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import SceneViewer from "../../viewer/SceneViewer.jsx";
import { inspectAssetFile } from "../../features/asset-workbench/asset-inspector.js";
import { createWarehouseScene, WAREHOUSE_ZONES } from "../../scenes/presets/warehouse-preset.js";
import { rememberWorkspaceSession } from "../../navigation/workspace-session.js";
import "./warehouse-page.less";

const STRUCTURE_MODEL_ID = "warehouse-structure";
/** 默认仓库结构：工作区导出的仓库 GLB（压缩版），探测失败时回退程序化壳体 */
const DEFAULT_STRUCTURE_URL = "/model/harvester-web/仓库导.glb";

function getMachineModels(scene) {
  return (scene?.models || [])
    .filter((model) => model.warehouseRole !== "structure")
    .map((model) => ({ ...model }));
}

function buildWarehouseScene(scene, { structureUrl, machineModels, showShell } = {}) {
  const currentStructure = scene?.models?.find((model) => model.id === STRUCTURE_MODEL_ID);
  return createWarehouseScene({
    title: scene?.title || "农机仓库 · 设备库展示",
    structureUrl: structureUrl ?? currentStructure?.url ?? "",
    machineModels: machineModels ?? getMachineModels(scene),
    showShell: showShell ?? !(structureUrl ?? currentStructure?.url),
  });
}

function getZoneLabel(zoneId) {
  return WAREHOUSE_ZONES.find((zone) => zone.id === zoneId)?.label || "整机展示区";
}

export default function WarehouseViewerPage() {
  const structureInputRef = useRef(null);
  const assetsInputRef = useRef(null);
  const runtimeRef = useRef(null);
  const objectUrlsRef = useRef(new Map());
  const [scene, setScene] = useState(() => createWarehouseScene());
  const [defaultStructureState, setDefaultStructureState] = useState("checking");
  const [activeZoneId, setActiveZoneId] = useState("display");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("正在检查默认仓库结构…");
  const [reports, setReports] = useState([]);

  useEffect(() => {
    rememberWorkspaceSession({
      route: "/viewer/warehouse",
      label: "农机仓库",
      detail: "设备库与空间分区展示",
    });
  }, []);

  // 默认仓库结构探测：压缩版仓库 GLB 可用时自动加载，否则保持程序化壳体。
  useEffect(() => {
    let cancelled = false;
    fetch(DEFAULT_STRUCTURE_URL, { method: "HEAD" })
      .then((response) => {
        const contentType = response.headers.get("content-type") || "";
        if (cancelled || !response.ok || contentType.includes("text/html")) return;
        setScene((previous) => {
          if (previous.models.some((model) => model.id === STRUCTURE_MODEL_ID)) return previous;
          return buildWarehouseScene(previous, {
            structureUrl: DEFAULT_STRUCTURE_URL,
            showShell: false,
          });
        });
        setDefaultStructureState("loaded");
        setMessage("已加载默认仓库结构，可继续导入设备模型或替换结构。");
      })
      .catch(() => {
        if (!cancelled) {
          setDefaultStructureState("missing");
          setMessage("程序化仓库已就绪，可先导入建筑结构或设备模型。");
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const releaseUrl = useCallback((id) => {
    const url = objectUrlsRef.current.get(id);
    if (!url) return;
    URL.revokeObjectURL(url);
    objectUrlsRef.current.delete(id);
  }, []);

  const registerUrl = useCallback((id, file) => {
    releaseUrl(id);
    const url = URL.createObjectURL(file);
    objectUrlsRef.current.set(id, url);
    return url;
  }, [releaseUrl]);

  useEffect(() => () => {
    objectUrlsRef.current.forEach((url) => URL.revokeObjectURL(url));
    objectUrlsRef.current.clear();
  }, []);

  const inspectFiles = useCallback(async (files) => {
    const entries = [];
    for (const file of files) {
      const report = await inspectAssetFile(file);
      entries.push({ file, report });
    }
    return entries;
  }, []);

  const handleStructureChange = useCallback(async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setBusy(true);
    try {
      const [{ report }] = await inspectFiles([file]);
      if (!report.previewSupported) {
        setMessage(`${file.name} 需要先转换为单文件 GLB，暂不能作为仓库结构预览。`);
        return;
      }
      const url = registerUrl(STRUCTURE_MODEL_ID, file);
      setScene((previous) => buildWarehouseScene(previous, {
        structureUrl: url,
        machineModels: getMachineModels(previous),
        showShell: false,
      }));
      setReports((previous) => [
        ...previous.filter((item) => item.role !== "structure"),
        { name: file.name, role: "structure", zoneId: null, report },
      ]);
      setMessage(`${file.name} 已作为仓库结构加载，程序化壳体已隐藏。`);
    } catch (error) {
      setMessage(`仓库结构预处理失败：${error.message}`);
    } finally {
      setBusy(false);
    }
  }, [inspectFiles, registerUrl]);

  const handleAssetsChange = useCallback(async (event) => {
    const files = Array.from(event.target.files || []);
    event.target.value = "";
    if (!files.length) return;
    setBusy(true);
    try {
      const inspected = await inspectFiles(files);
      const accepted = inspected.filter(({ report }) => report.previewSupported);
      const skipped = inspected.length - accepted.length;
      const previousModels = getMachineModels(scene);
      const nextModels = accepted.map(({ file }, index) => {
        const zone = WAREHOUSE_ZONES.find((item) => item.id === activeZoneId) || WAREHOUSE_ZONES[1];
        const modelId = `warehouse-local-${Date.now()}-${index + 1}`;
        const url = registerUrl(modelId, file);
        return {
          id: modelId,
          assetId: modelId,
          label: file.name.replace(/\.(glb|gltf)$/i, ""),
          url,
          position: [zone.position[0] + index * 2.4, 0, zone.position[2] + index * 1.5],
          rotation: [0, 0, 0],
          scale: 1,
          visible: true,
          autoFrame: true,
          variantTarget: previousModels.length === 0 && index === 0,
          assetSource: "local",
          assetFormat: file.name.toLowerCase().endsWith(".gltf") ? "gltf" : "glb",
          warehouseRole: "machine",
          warehouseZoneId: zone.id,
          assemblyId: `warehouse-${zone.id}`,
          loadPriority: previousModels.length + index + 1,
        };
      });
      if (nextModels.length) {
        setScene((previous) => buildWarehouseScene(previous, {
          machineModels: [...getMachineModels(previous), ...nextModels],
        }));
        setReports((previous) => [
          ...previous,
          ...accepted.map(({ file, report }) => ({
            name: file.name,
            role: "machine",
            zoneId: activeZoneId,
            report,
          })),
        ]);
      }
      setMessage(
        nextModels.length
          ? `已加入 ${nextModels.length} 个设备模型，默认放入“${getZoneLabel(activeZoneId)}”。${skipped ? ` ${skipped} 个文件需要先转换。` : ""}`
          : "批量预处理完成，但没有可直接预览的设备模型。"
      );
    } catch (error) {
      setMessage(`设备模型预处理失败：${error.message}`);
    } finally {
      setBusy(false);
    }
  }, [activeZoneId, inspectFiles, registerUrl, scene]);

  const resetStructure = useCallback(() => {
    releaseUrl(STRUCTURE_MODEL_ID);
    const backToDefault = defaultStructureState === "loaded";
    setScene((previous) => buildWarehouseScene(previous, {
      structureUrl: backToDefault ? DEFAULT_STRUCTURE_URL : "",
      machineModels: getMachineModels(previous),
      showShell: !backToDefault,
    }));
    setReports((previous) => previous.filter((item) => item.role !== "structure"));
    setMessage(backToDefault
      ? "已恢复默认仓库结构，设备模型保持不变。"
      : "已恢复程序化仓库结构，设备模型保持不变。 ");
  }, [defaultStructureState, releaseUrl]);

  const focusZone = useCallback((zone) => {
    setActiveZoneId(zone.id);
    runtimeRef.current?.dispatch({ type: "autoplay/set", payload: { value: false } });
    runtimeRef.current?.dispatch({ type: "shot/set", payload: { id: zone.shotId } });
  }, []);

  const structureLoaded = scene.models.some((model) => model.id === STRUCTURE_MODEL_ID);
  const localAssetCount = scene.models.filter((model) => model.assetSource === "local").length;
  const zoneAssets = useMemo(() => scene.models.filter((model) => model.warehouseZoneId === activeZoneId), [activeZoneId, scene.models]);

  return (
    <div className="warehouse-viewer-page">
      <SceneViewer
        scene={scene}
        mode="showcase"
        onRuntimeReady={(runtime) => { runtimeRef.current = runtime; }}
      />
      <input ref={structureInputRef} hidden type="file" accept=".glb,.gltf" onChange={handleStructureChange} />
      <input ref={assetsInputRef} hidden type="file" accept=".glb,.gltf" multiple onChange={handleAssetsChange} />

      <header className="warehouse-viewer-header">
        <div>
          <span className="warehouse-viewer-kicker">WAREHOUSE / ASSET SPACE</span>
          <h1>农机仓库 · 设备库</h1>
          <p>{structureLoaded ? "真实仓库结构已接入" : "程序化空间预览"} · {localAssetCount} 个本地资产</p>
        </div>
        <nav>
          <Link to="/studio">统一工作区</Link>
          <Link to="/studio/scenes">场景库</Link>
          <Link to="/tools/asset-workbench">资产工作台</Link>
          <Link to="/">门户</Link>
        </nav>
      </header>

      <aside className="warehouse-viewer-panel" aria-label="仓库资产导入">
        <div className="warehouse-viewer-panel-heading">
          <div>
            <span>空间资产</span>
            <strong>导入与分区</strong>
          </div>
          <small>{busy ? "预处理中…" : "当前会话"}</small>
        </div>
        <div className="warehouse-viewer-actions">
          <button type="button" disabled={busy} onClick={() => structureInputRef.current?.click()}>
            {structureLoaded ? "替换仓库结构" : "选择仓库结构"}
          </button>
          <button type="button" disabled={busy} onClick={() => assetsInputRef.current?.click()}>
            批量加入设备
          </button>
          {structureLoaded && (
            <button type="button" className="is-subtle" disabled={busy} onClick={resetStructure}>
              恢复程序化结构
            </button>
          )}
        </div>
        <div className="warehouse-viewer-zone-list">
          <span className="warehouse-viewer-label">导入到分区</span>
          {WAREHOUSE_ZONES.map((zone) => (
            <button
              key={zone.id}
              type="button"
              className={activeZoneId === zone.id ? "is-active" : ""}
              aria-pressed={activeZoneId === zone.id}
              onClick={() => focusZone(zone)}
            >
              {zone.label}
              <small>{scene.models.filter((model) => model.warehouseZoneId === zone.id).length}</small>
            </button>
          ))}
        </div>
        <div className="warehouse-viewer-status" role="status">
          <strong>{getZoneLabel(activeZoneId)}</strong>
          <span>{zoneAssets.length ? `已配置 ${zoneAssets.length} 个设备` : "尚未配置设备"}</span>
          <p>{message}</p>
        </div>
        {reports.length > 0 && (
          <div className="warehouse-viewer-report">
            <span>最近预处理</span>
            {reports.slice(-4).map((item, index) => (
              <div key={`${item.role}-${item.name}-${index}`}>
                <strong>{item.name}</strong>
                <small>{item.role === "structure" ? "仓库结构" : getZoneLabel(item.zoneId)} · {item.report.performanceLabel || "已完成检查"}</small>
              </div>
            ))}
          </div>
        )}
        <small className="warehouse-viewer-note">文件只在当前浏览器会话中使用，不会上传；需要长期保存时请从工作台导出场景配置。</small>
      </aside>
    </div>
  );
}
