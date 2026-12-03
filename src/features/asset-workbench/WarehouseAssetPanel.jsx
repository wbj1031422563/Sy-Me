import { WAREHOUSE_ZONE_TYPES, WAREHOUSE_ZONES } from "../../scenes/presets/warehouse-preset.js";

const ROLE_OPTIONS = [
  { id: "structure", label: "仓库结构" },
  { id: "machine", label: "整机设备" },
  { id: "service", label: "维修设备" },
  { id: "parts", label: "配件 / 小道具" },
  { id: "inbound", label: "入库设施" },
  { id: "outbound", label: "出库设施" },
];

function readShell(scene) {
  return scene?.extensions?.find((extension) => extension.type === "warehouse-shell") || null;
}

export default function WarehouseAssetPanel({
  scene,
  model,
  onUpdateModel,
  onToggleShell,
  onFocusZone,
  onLoadTemplate,
}) {
  if (!scene?.warehouse || !model) return null;

  const shell = readShell(scene);
  const role = model.warehouseRole || "machine";
  const zoneId = model.warehouseZoneId || "";
  const selectedZone = WAREHOUSE_ZONES.find((zone) => zone.id === zoneId);

  return (
    <section className="asset-warehouse-panel" aria-label="仓库资产配置">
      <div className="asset-capability-heading">
        <div>
          <h3>仓库资产配置</h3>
          <p>为当前模型设置空间角色和所属分区，导出场景时会一起保存。</p>
        </div>
        <span className="asset-capability-state is-ready">仓库场景</span>
      </div>
      <div className="asset-warehouse-summary">
        <strong>{scene.warehouse.label || "农机仓库"}</strong>
        <small>{scene.warehouse.structureSource === "model" ? "真实结构模型" : "程序化结构"} · 当前：{model.label || model.id}</small>
      </div>
      <label className="asset-select-label">
        <span>资产角色</span>
        <select
          value={role}
          aria-label="仓库资产角色"
          onChange={(event) => onUpdateModel({ warehouseRole: event.target.value })}
        >
          {ROLE_OPTIONS.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
        </select>
      </label>
      <label className="asset-select-label">
        <span>所属分区</span>
        <select
          value={zoneId}
          aria-label="仓库所属分区"
          onChange={(event) => onUpdateModel({ warehouseZoneId: event.target.value || null })}
        >
          <option value="">不指定分区</option>
          {WAREHOUSE_ZONES.map((zone) => <option key={zone.id} value={zone.id}>{zone.label}</option>)}
        </select>
      </label>
      <div className="asset-warehouse-zone-actions">
        {selectedZone && (
          <button type="button" className="asset-secondary-button" onClick={() => onFocusZone?.(selectedZone)}>
            查看当前分区
          </button>
        )}
        <button
          type="button"
          className="asset-secondary-button"
          onClick={() => onUpdateModel({ position: selectedZone?.position ? [selectedZone.position[0], 0, selectedZone.position[2]] : [0, 0, 0], autoFrame: false })}
          disabled={!selectedZone}
        >
          放到分区中心
        </button>
      </div>
      <div className="asset-warehouse-shell-control">
        <div>
          <strong>程序化仓库结构</strong>
          <small>{shell ? "当前显示，可用于没有建筑 GLB 时的预览" : "当前已隐藏，优先显示真实结构模型"}</small>
        </div>
        <button type="button" className="asset-secondary-button" onClick={() => onToggleShell?.(!shell)}>
          {shell ? "隐藏结构" : "显示结构"}
        </button>
      </div>
      <button type="button" className="asset-secondary-button asset-warehouse-template-button" onClick={onLoadTemplate}>
        重新载入仓库模板
      </button>
      <small className="asset-workbench-hint">
        结构模型建议使用“仓库结构”角色；设备模型建议使用整机、维修或配件角色。
        {role === "structure" && zoneId === WAREHOUSE_ZONE_TYPES.DISPLAY && " 结构模型通常不需要绑定设备分区。"}
      </small>
    </section>
  );
}
