import assert from "node:assert/strict";
import { createWarehouseScene, WAREHOUSE_ZONES } from "../src/scenes/presets/warehouse-preset.js";

const procedural = createWarehouseScene();
assert.equal(procedural.id, "farm-machinery-warehouse");
assert.equal(procedural.kind, "warehouse");
assert.equal(procedural.warehouse.structureSource, "procedural");
assert.equal(procedural.models.length, 0);
assert.equal(procedural.hotspots.length, WAREHOUSE_ZONES.length);
assert.ok(procedural.extensions.some((extension) => extension.type === "warehouse-shell"));
assert.deepEqual(
  procedural.tour.shotIds,
  procedural.shots.map((shot) => shot.id),
);

const withAssets = createWarehouseScene({
  structureUrl: "/model/farm-warehouse.glb",
  machineModels: [
    {
      id: "harvester-demo",
      url: "blob:demo-harvester",
      label: "收获机",
      warehouseZoneId: "display",
      warehouseRole: "machine",
      loadPriority: 4,
    },
  ],
});
assert.equal(withAssets.warehouse.structureSource, "model");
assert.equal(withAssets.models.length, 2);
assert.equal(withAssets.models[0].warehouseRole, "structure");
assert.equal(withAssets.models[1].warehouseZoneId, "display");
assert.equal(withAssets.models[1].loadPriority, 4);

console.log("warehouse_scene: ok");
