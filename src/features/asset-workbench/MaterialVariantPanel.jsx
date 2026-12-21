function NumberField({ label, value, min = 0, max = 1, step = 0.05, onChange }) {
  return (
    <label className="asset-camera-number">
      <span>{label}</span>
      <input
        type="number"
        min={min}
        max={max}
        step={step}
        value={Number.isFinite(value) ? value : 0}
        onChange={(event) => onChange(Number(event.target.value))}
      />
    </label>
  );
}

const DEFAULT_DRAFT = {
  id: "",
  label: "新漆面",
  color: "#4d7654",
  metalness: 0.6,
  roughness: 0.3,
  clearcoat: 0.3,
  clearcoatRoughness: 0.16,
  description: "",
};

let variantSeq = 0;

export default function MaterialVariantPanel({
  variants = [],
  defaultVariant,
  selectedVariantId,
  onSelect,
  onUpdate,
  onAdd,
  onRemove,
  onSetDefault,
}) {
  const selected = variants.find((v) => v.id === selectedVariantId) || variants[0];
  if (!selected) return null;
  const isOriginal = Boolean(selected.useOriginal);
  const isDefault = selected.id === (defaultVariant || variants[0]?.id);

  return (
    <section className="asset-material-variants" aria-label="材质变体编辑器">
      <div className="asset-capability-heading">
        <h3>漆面方案编辑</h3>
        <span className="asset-capability-state is-ready">{variants.length} 变体</span>
      </div>
      <p className="asset-workbench-hint">
        调整车漆颜色与质感，实时预览并保存进展厅方案。「原始材质」保留模型自带贴图，不可改参数。
      </p>
      <div className="asset-theme-list">
        {variants.map((variant) => (
          <button
            type="button"
            key={variant.id}
            className={`asset-theme-option ${variant.id === selected.id ? "is-active" : ""}`}
            onClick={() => onSelect?.(variant.id)}
            title={variant.description || variant.label}
          >
            <span
              className="asset-variant-swatch"
              style={{ "--swatch": variant.swatch || variant.color || "#8a97a3" }}
            />
            <span>{variant.label}{variant.id === (defaultVariant || variants[0]?.id) ? " · 默认" : ""}</span>
          </button>
        ))}
      </div>
      {isOriginal ? (
        <p className="asset-workbench-hint">原始材质只保留预览切换，无参数可编辑。</p>
      ) : (
        <>
          <label className="asset-select-label">
            名称
            <input
              type="text"
              value={selected.label || ""}
              onChange={(event) => onUpdate?.(selected.id, { label: event.target.value })}
            />
          </label>
          <label className="asset-select-label">
            颜色
            <input
              type="color"
              value={selected.color || "#4d7654"}
              onChange={(event) => onUpdate?.(selected.id, { color: event.target.value, swatch: event.target.value })}
            />
          </label>
          <div className="asset-camera-number-grid">
            <NumberField
              label="金属度"
              value={selected.metalness}
              onChange={(next) => onUpdate?.(selected.id, { metalness: next })}
            />
            <NumberField
              label="粗糙度"
              value={selected.roughness}
              onChange={(next) => onUpdate?.(selected.id, { roughness: next })}
            />
            <NumberField
              label="清漆"
              value={selected.clearcoat}
              onChange={(next) => onUpdate?.(selected.id, { clearcoat: next })}
            />
            <NumberField
              label="清漆粗糙"
              value={selected.clearcoatRoughness}
              onChange={(next) => onUpdate?.(selected.id, { clearcoatRoughness: next })}
            />
          </div>
          <label className="asset-select-label">
            描述
            <input
              type="text"
              value={selected.description || ""}
              onChange={(event) => onUpdate?.(selected.id, { description: event.target.value })}
            />
          </label>
        </>
      )}
      <div className="asset-camera-toolbar">
        <button
          type="button"
          disabled={isDefault}
          onClick={() => onSetDefault?.(selected.id)}
        >
          {isDefault ? "当前默认" : "设为默认"}
        </button>
        <button
          type="button"
          onClick={() => {
            variantSeq += 1;
            const base = selected.useOriginal ? DEFAULT_DRAFT : { ...DEFAULT_DRAFT, ...selected };
            onAdd?.({
              ...base,
              id: `custom-variant-${Date.now().toString(36)}-${variantSeq}`,
              label: `${selected.label || "新漆面"} 副本`,
              useOriginal: undefined,
            });
          }}
        >
          复制新增
        </button>
        <button
          type="button"
          disabled={isOriginal || variants.length <= 1}
          onClick={() => onRemove?.(selected.id)}
        >
          删除
        </button>
      </div>
    </section>
  );
}
