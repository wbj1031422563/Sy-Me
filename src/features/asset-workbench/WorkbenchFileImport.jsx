/*
 * 资产工作台「文件预处理与加载」区：按格式选择入口、批量加载与布局切换、
 * 示例模型列表。纯展示组件，状态与回调全部由 AssetWorkbench 传入。
 */
import {
  LOCAL_MODEL_PRESETS,
  MODEL_FORMAT_BUTTONS,
} from "./asset-workbench-scene-factory.js";
import BatchModelLoadPanel from "./BatchModelLoadPanel.jsx";

function WorkbenchFileImport({
  busy,
  modelAccept,
  selectedModelId,
  activeModel,
  batchLayout,
  batchQueue,
  modelInputRef,
  batchModelInputRef,
  onModelFile,
  onBatchModelFiles,
  onOpenPicker,
  onChangeBatchLayout,
  onClearBatchQueue,
  onLoadLocalModel,
  onResetModel,
}) {
  return (
    <section>
      <h3>文件预处理与加载</h3>
      <p className="asset-workbench-hint">当前加载目标：{activeModel?.label || "未选择模型槽位"}。先按格式选择入口，再检查网格、材质、动画和可预览性。</p>
      <input
        ref={modelInputRef}
        type="file"
        accept={modelAccept}
        hidden
        onChange={(event) => {
          onModelFile(event.target.files?.[0]);
          event.target.value = "";
        }}
      />
      <input
        ref={batchModelInputRef}
        type="file"
        accept=".glb,.gltf"
        multiple
        hidden
        onChange={(event) => {
          onBatchModelFiles(event.target.files);
          event.target.value = "";
        }}
      />
      <div className="asset-format-list">
        {MODEL_FORMAT_BUTTONS.map((item) => (
          <button
            key={item.id}
            className={item.id === "all" ? "is-wide" : ""}
            onClick={() => {
              onOpenPicker(selectedModelId, item.accept);
            }}
            disabled={busy}
          >
            {item.id === "all" && busy ? "正在检查…" : item.label}
          </button>
        ))}
      </div>
      <div className="asset-file-load-primary">
        <button
          type="button"
          className="asset-primary-button"
          disabled={busy || !selectedModelId}
          onClick={() => onOpenPicker(selectedModelId, ".glb,.gltf")}
        >
          选择本地 GLB / GLTF
        </button>
        <span>当前目标：{activeModel?.label || "未选择模型槽位"}</span>
      </div>
      <div className="asset-batch-layout-toggle" role="group" aria-label="批量加载布局">
        <button
          type="button"
          className={batchLayout === "assemble" ? "is-active" : ""}
          disabled={busy}
          title="各模型 identity + 关闭逐件落地，按 GLB 内嵌世界坐标拼装"
          onClick={() => onChangeBatchLayout("assemble")}
        >
          按原坐标装配
        </button>
        <button
          type="button"
          className={batchLayout === "sideBySide" ? "is-active" : ""}
          disabled={busy}
          title="沿 X 轴并排展开，适合无关模型对比"
          onClick={() => onChangeBatchLayout("sideBySide")}
        >
          并排对比
        </button>
      </div>
      <button
        type="button"
        className="asset-secondary-button"
        disabled={busy}
        onClick={() => batchModelInputRef.current?.click()}
      >
        批量选择 GLB / GLTF
      </button>
      <p className="asset-workbench-hint">
        {batchLayout === "assemble"
          ? "多选默认按原坐标自动装配（不偏移、不逐件落地）。"
          : "并排对比会沿 X 轴展开各模型，会破坏同坐标系装配。"}
      </p>
      <div className="asset-local-model-list">
        {LOCAL_MODEL_PRESETS.map((preset) => (
          <button key={preset.id} className="asset-local-model-button" disabled={busy} onClick={() => onLoadLocalModel(preset)}>
            <strong>{preset.label}</strong>
            <small>{preset.description}</small>
          </button>
        ))}
      </div>
      <BatchModelLoadPanel
        items={batchQueue}
        busy={busy}
        onClear={onClearBatchQueue}
      />
      <button className="asset-secondary-button" disabled={busy} onClick={onResetModel}>
        恢复示例模型
      </button>
    </section>
  );
}

export { WorkbenchFileImport };
