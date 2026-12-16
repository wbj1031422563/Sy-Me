/*
 * SceneViewer 的 DOM 面板层：模型管理、实时性能、节点树。拆分自
 * SceneViewer.jsx。
 */
import { useEffect, useMemo, useState } from "react";
import { QUALITY_TIER_LABELS } from "./adaptive-quality.js";

function ModelPanel({
  models,
  modelsInfo,
  modelErrors,
  visibility,
  onToggleVisible,
  onSetAllVisible,
  onRetry,
  onFocus,
}) {
  const [open, setOpen] = useState(true);

  const totals = useMemo(() => {
    let v = 0;
    let t = 0;
    for (const info of Object.values(modelsInfo)) {
      v += info.vertexCount || 0;
      t += info.triangleCount || 0;
    }
    return { v, t };
  }, [modelsInfo]);

  return (
    <div className={`scene-viewer-models ${open ? "is-open" : ""}`}>
      <button className="scene-viewer-models-toggle" onClick={() => setOpen(!open)}>
        模型管理 {open ? "−" : "+"}
      </button>
      {open && (
        <div className="scene-viewer-models-body">
          <div className="scene-viewer-models-actions">
            <span>场景部件</span>
            <div>
              <button type="button" onClick={() => onSetAllVisible(true)}>全部显示</button>
              <button type="button" onClick={() => onSetAllVisible(false)}>全部隐藏</button>
            </div>
          </div>
          {models.map((m) => {
            const info = modelsInfo[m.id];
            const error = modelErrors[m.id];
            const hidden = visibility[m.id] === false;
            return (
              <div key={m.id} className={`scene-viewer-model-item ${hidden ? "is-hidden" : ""}`}>
                <div className="model-item-head">
                  <span className="model-item-name">
                    {m.label || m.id}
                    {m.variantTarget ? <em className="model-item-tag">变体</em> : null}
                  </span>
                  <span className="model-item-actions">
                    <button title="定位到模型" onClick={() => onFocus(m.id)}>◎</button>
                    <button
                      title={hidden ? "显示" : "隐藏"}
                      onClick={() => onToggleVisible(m.id)}
                    >
                      {hidden ? "◌" : "●"}
                    </button>
                  </span>
                </div>
                {error ? (
                  <div className="model-item-error">
                    <span>加载失败：{error}</span>
                    <button type="button" onClick={() => onRetry(m.id)}>重试</button>
                  </div>
                ) : info ? (
                  <div className="model-item-stats">
                    <span>网格 {info.meshCount}</span>
                    <span>顶点 {info.vertexCount.toLocaleString()}</span>
                    <span>三角面 {info.triangleCount.toLocaleString()}</span>
                    <span>
                      尺寸 {info.bbox.size.map((n) => n.toFixed(1)).join(" × ")}
                    </span>
                  </div>
                ) : (
                  <div className="model-item-stats">{m.url ? "加载中…" : "待加载本地文件"}</div>
                )}
              </div>
            );
          })}
          <div className="scene-viewer-models-total">
            合计：顶点 {totals.v.toLocaleString()} · 三角面 {totals.t.toLocaleString()}
          </div>
        </div>
      )}
    </div>
  );
}

function ViewerPerformancePanel({
  stats,
  models,
  modelsInfo,
  renderInfo,
  adaptiveQuality,
  qualityTier,
  progressiveLoading,
  progressiveRootCount,
  progressiveRootTotal,
  onToggleAdaptive,
  open,
  onOpenChange,
}) {
  const loadedCount = models.filter((model) => modelsInfo[model.id]).length;
  const fps = stats?.fps;
  const hasFrameRate = Number.isFinite(fps);
  const tone = !hasFrameRate ? "is-pending" : fps < 30 ? "is-danger" : fps < 45 ? "is-warning" : "is-ready";
  const advice = !stats
    ? "正在采集渲染数据。"
    : hasFrameRate && fps < 30
      ? "帧率偏低，建议关闭高成本灯光、后期或粒子。"
      : stats.triangles > 5000000
        ? "三角面较高，建议准备减面或 LOD 版本。"
        : stats.calls > 800
          ? "Draw Call 较高，建议合并材质槽。"
          : "当前展台负载正常。";
  const format = (value) => Number.isFinite(value) ? value.toLocaleString("zh-CN") : "—";

  return (
    <aside className={`scene-viewer-performance ${open ? "is-open" : ""}`} aria-label="实时性能监控">
      <button type="button" className="scene-viewer-performance-toggle" onClick={() => onOpenChange((value) => !value)}>
        <span>性能监控</span>
        <strong className={tone}>{hasFrameRate ? `${format(fps)} FPS` : "采集中"}</strong>
      </button>
      {open && (
        <div className="scene-viewer-performance-body">
          <div className="scene-viewer-performance-grid">
            <span>模型体检<strong>{loadedCount}/{models.length}</strong><small>已加载 / 总数</small></span>
            <span>Draw Call<strong>{format(stats?.calls)}</strong><small>次 / 帧</small></span>
            <span>三角面<strong>{format(stats?.triangles)}</strong><small>面 / 帧</small></span>
            <span>纹理<strong>{format(stats?.textures)}</strong><small>张</small></span>
          </div>
          <div className="scene-viewer-performance-peak-grid">
            <span>Draw Call 峰值<strong>{format(stats?.callsPeak)}</strong><small>采样周期内</small></span>
            <span>三角面峰值<strong>{format(stats?.trianglesPeak)}</strong><small>面 / 帧</small></span>
            <span>采样帧数<strong>{format(stats?.sampleFrames)}</strong><small>{format(stats?.sampleDurationMs)} ms</small></span>
          </div>
          <p className="scene-viewer-performance-note">平均值用于判断持续负载，峰值用于定位瞬时卡顿；这里不等于系统 GPU 占用率。</p>
          <div className="scene-viewer-loading-info">
            <span>模型加载<strong>{progressiveLoading ? `渐进 ${progressiveRootCount}/${progressiveRootTotal}` : "标准加载"}</strong></span>
            <small>{progressiveLoading ? "完成一组解析后再挂载下一组，降低首屏峰值" : "当前场景按常规方式挂载模型"}</small>
          </div>
          <p className={`scene-viewer-performance-advice ${tone}`}>{advice}</p>
          <div className="scene-viewer-render-info" title={renderInfo?.renderer || "等待渲染器信息"}>
            <span>渲染后端</span>
            <strong className={`is-${renderInfo?.hardware || "unknown"}`}>{renderInfo?.hardwareLabel || "等待检测"}</strong>
            <small>{renderInfo?.context || "WebGL"} · {renderInfo?.renderer || "等待 GPU 信息"}</small>
          </div>
          <div className="scene-viewer-quality-control">
            <span>自动画质<strong>{adaptiveQuality ? QUALITY_TIER_LABELS[qualityTier] : "手动高质量"}</strong></span>
            <button type="button" onClick={onToggleAdaptive}>{adaptiveQuality ? "关闭自动优化" : "开启自动优化"}</button>
          </div>
        </div>
      )}
    </aside>
  );
}

function ShowcaseNodePanel({ models, modelsInfo, nodeVisibility, onToggle, onIsolate, onReset }) {
  const [open, setOpen] = useState(false);
  const loadedModels = models.filter((model) => modelsInfo[model.id]?.nodeHierarchy?.length);
  const [activeModelId, setActiveModelId] = useState(loadedModels[0]?.id || models[0]?.id || "");

  useEffect(() => {
    if (loadedModels.some((model) => model.id === activeModelId)) return;
    setActiveModelId(loadedModels[0]?.id || models[0]?.id || "");
  }, [activeModelId, loadedModels, models]);

  const activeModel = models.find((model) => model.id === activeModelId) || models[0];
  const nodes = modelsInfo[activeModel?.id]?.nodeHierarchy || [];
  const visibility = nodeVisibility[activeModel?.id] || {};
  const hiddenCount = nodes.filter((node) => visibility[node.id] === false).length;

  return (
    <aside className={`scene-viewer-node-panel ${open ? "is-open" : ""}`} aria-label="模型节点树">
      <button type="button" className="scene-viewer-node-toggle" onClick={() => setOpen((value) => !value)}>
        <span>节点树</span>
        <strong>{nodes.length ? `${nodes.length} 个` : "待加载"}</strong>
        <span>{open ? "−" : "+"}</span>
      </button>
      {open && (
        <div className="scene-viewer-node-body">
          {models.length > 1 && (
            <label className="scene-viewer-node-model-select">
              <span>当前模型</span>
              <select value={activeModel?.id || ""} onChange={(event) => setActiveModelId(event.target.value)}>
                {models.map((model) => <option key={model.id} value={model.id}>{model.label || model.id}</option>)}
              </select>
            </label>
          )}
          {nodes.length > 0 ? (
            <div className="scene-viewer-node-list">
              {nodes.map((node) => {
                const hidden = visibility[node.id] === false;
                return (
                  <div key={node.id} className={`scene-viewer-node-row ${hidden ? "is-hidden" : ""}`} style={{ paddingLeft: `${7 + node.depth * 12}px` }}>
                    <span className="scene-viewer-node-name" title={node.id}>
                      <i>{node.childCount > 0 ? "▾" : "·"}</i>{node.name}
                    </span>
                    <div>
                      <button type="button" aria-label={`${hidden ? "显示" : "隐藏"}${node.name}`} onClick={() => onToggle(activeModel.id, node.id, !hidden)}>{hidden ? "显示" : "隐藏"}</button>
                      <button type="button" aria-label={`隔离${node.name}`} onClick={() => onIsolate(activeModel.id, node.id)}>隔离</button>
                    </div>
                  </div>
                );
              })}
            </div>
          ) : (
            <p className="scene-viewer-node-empty">模型加载完成后，这里会显示 GLB 内部节点结构。</p>
          )}
          <div className="scene-viewer-node-footer">
            <span>{hiddenCount > 0 ? `已隐藏 ${hiddenCount} 个节点` : "节点可单独控制"}</span>
            <button type="button" onClick={() => onReset(activeModel?.id)} disabled={!activeModel || nodes.length === 0}>恢复全部</button>
          </div>
        </div>
      )}
    </aside>
  );
}

export { ModelPanel, ViewerPerformancePanel, ShowcaseNodePanel };
