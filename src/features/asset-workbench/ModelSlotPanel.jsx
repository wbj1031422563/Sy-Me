/*
 * 展台编辑模式「模型槽位编辑」面板：选择槽位后调整位置/旋转/缩放/显隐。
 * 纯展示组件，models 与回调全部由 ShowroomChrome/harvester-page 传入，
 * 变更直接写回 scene.models，SceneViewer 的 R3F group 热更新实时预览。
 */
import { useState } from "react";

const AXIS = ["X", "Y", "Z"];

function Vec3Field({ label, value, step = 0.1, onChange }) {
  const vec = Array.isArray(value) && value.length === 3 ? value : [0, 0, 0];
  return (
    <div className="asset-variant-vec3">
      <span className="asset-variant-vec3-label">{label}</span>
      <div className="asset-variant-vec3-inputs">
        {AXIS.map((axis, index) => (
          <label key={axis} className="asset-camera-number">
            <span>{axis}</span>
            <input
              type="number"
              step={step}
              value={Number.isFinite(vec[index]) ? vec[index] : 0}
              onChange={(event) => {
                const next = [...vec];
                next[index] = Number(event.target.value);
                onChange(next);
              }}
            />
          </label>
        ))}
      </div>
    </div>
  );
}

export default function ModelSlotPanel({
  models = [],
  selectedModelId,
  onSelect,
  onUpdate,
  onReset,
}) {
  const [showAll, setShowAll] = useState(false);
  const selected = models.find((model) => model.id === selectedModelId);
  const listedModels = showAll ? models : models.slice(0, 6);
  if (models.length === 0) return null;

  return (
    <section className="asset-model-slot-editor" aria-label="模型槽位编辑器">
      <div className="asset-capability-heading">
        <h3>模型槽位编辑</h3>
        <span className="asset-capability-state is-ready">{models.length} 槽位</span>
      </div>
      <p className="asset-workbench-hint">
        选择分件后微调位置、旋转与缩放，实时预览并随方案保存。修改只影响当前展台。
      </p>
      <div className="asset-model-slot-list">
        {listedModels.map((model) => (
          <button
            type="button"
            key={model.id}
            className={`asset-theme-option ${model.id === selectedModelId ? "is-active" : ""}`}
            onClick={() => onSelect?.(model.id)}
            title={model.url || model.id}
          >
            <span>{model.label || model.id}{model.visible === false ? " · 已隐藏" : ""}</span>
          </button>
        ))}
      </div>
      {models.length > 6 && (
        <button type="button" className="asset-secondary-button" onClick={() => setShowAll((v) => !v)}>
          {showAll ? "收起" : `展开全部 ${models.length} 个槽位`}
        </button>
      )}
      {selected && (
        <>
          <label className="asset-select-label">
            名称
            <input
              type="text"
              value={selected.label || ""}
              onChange={(event) => onUpdate?.(selected.id, { label: event.target.value })}
            />
          </label>
          <Vec3Field
            label="位置"
            value={selected.position}
            onChange={(next) => onUpdate?.(selected.id, { position: next })}
          />
          <Vec3Field
            label="旋转 (度)"
            value={selected.rotation}
            step={5}
            onChange={(next) => onUpdate?.(selected.id, { rotation: next })}
          />
          <label className="asset-select-label">
            缩放
            <input
              type="number"
              min={0.05}
              max={20}
              step={0.05}
              value={Number.isFinite(selected.scale) ? selected.scale : 1}
              onChange={(event) => onUpdate?.(selected.id, { scale: Number(event.target.value) })}
            />
          </label>
          <div className="asset-camera-toolbar">
            <button
              type="button"
              className={selected.visible === false ? "" : "is-active"}
              onClick={() => onUpdate?.(selected.id, { visible: selected.visible === false })}
            >
              {selected.visible === false ? "显示模型" : "隐藏模型"}
            </button>
            <button
              type="button"
              title="撤销位置/旋转/缩放调整，恢复装配原值"
              onClick={() => onReset?.(selected.id)}
            >
              重置位姿
            </button>
          </div>
        </>
      )}
    </section>
  );
}
