/*
 * 资产工作台「模型资产管理」区：槽位选择/加载替换/显隐/移除/新增。
 * 纯展示组件，状态与回调全部由 AssetWorkbench 传入。
 */
function WorkbenchModelSlots({
  models,
  selectedModelId,
  busy,
  onSelectSlot,
  onOpenPicker,
  onToggleVisibility,
  onRemoveSlot,
  onAddSlot,
}) {
  return (
    <section className="asset-model-slots">
      <h3>模型资产管理</h3>
      <p className="asset-workbench-hint">先选择模型槽位，再加载或替换文件；支持单模型、多模型和不同格式混合。</p>
      <div className="asset-model-slot-list">
        {models.map((model) => {
          const format = model.assetFormat || model.url?.split(".").pop() || "";
          const hasModel = Boolean(model.url);
          const isSelected = model.id === selectedModelId;
          return (
            <div key={model.id} className={`asset-model-slot ${isSelected ? "is-selected" : ""}`}>
              <button
                type="button"
                className="asset-model-slot-select"
                onClick={() => onSelectSlot(model.id)}
              >
                <strong>{model.label || model.id}</strong>
                <small>{hasModel ? format.toUpperCase() : "未加载"} · {model.visible === false ? "已隐藏" : "可见"}{isSelected ? " · 当前" : ""}</small>
              </button>
              <div className="asset-model-slot-actions">
                <button
                  type="button"
                  className="asset-model-slot-load"
                  disabled={busy}
                  onClick={() => onOpenPicker(model.id, ".glb,.gltf")}
                >
                  {hasModel ? "替换" : "加载"}
                </button>
                <button
                  type="button"
                  title={model.visible === false ? "显示模型" : "隐藏模型"}
                  aria-label={`${model.visible === false ? "显示" : "隐藏"}${model.label || model.id}`}
                  onClick={() => onToggleVisibility(model.id)}
                >
                  {model.visible === false ? "显示" : "隐藏"}
                </button>
                <button
                  type="button"
                  title="移除模型槽位"
                  aria-label={`移除${model.label || model.id}`}
                  disabled={models.length <= 1}
                  onClick={() => onRemoveSlot(model.id)}                >
                  移除
                </button>
              </div>
            </div>
          );
        })}
      </div>
      <button type="button" className="asset-secondary-button" onClick={onAddSlot} disabled={busy}>
        ＋ 新增模型槽位
      </button>
    </section>
  );
}

export { WorkbenchModelSlots };
