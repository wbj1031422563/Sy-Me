import assert from "node:assert/strict";
import { applyHarvesterMeshDetail, createHarvesterAssemblyScene } from "../src/scenes/presets/harvester-preset.js";
import { isModelGroupSettled, planModelLoadGroups } from "../src/viewer/progressive-model-load.js";

const parent = { id: "parent", url: "/parent.glb", loadPriority: 2 };
const child = { id: "child", url: "/child.glb", parentId: "parent" };
const container = { id: "container", loadPriority: 1 };
const independent = { id: "independent", url: "/independent.glb" };

assert.deepEqual(
  planModelLoadGroups([independent, child, parent, container]).map((group) => group.map(({ id }) => id)),
  [["container"], ["parent", "child"], ["independent"]]
);
assert.equal(isModelGroupSettled([container], {}, {}), true);
assert.equal(isModelGroupSettled([parent, child], { parent: { loadedUrl: parent.url } }, {}), false);
assert.equal(isModelGroupSettled([parent, child], { parent: { loadedUrl: "/old.glb" } }, {}), false);
assert.equal(isModelGroupSettled([parent, child], {}, { parent: "解析失败" }), true);
assert.equal(isModelGroupSettled([parent, child], { parent: { loadedUrl: parent.url } }, { child: "解析失败" }), true);

const assembly = createHarvesterAssemblyScene({ partsBase: "/standard", partsL2Base: "/light" });
const groups = planModelLoadGroups(assembly.models);
assert.deepEqual(groups.slice(0, 2).map(([model]) => model.id), ["part-021-covers", "part-018-wheels"]);
assert.ok(groups.findIndex(([model]) => model.id === "part-001-header") >= 6);
assert.equal(assembly.renderer.adaptiveModelLod, false);
const lightweight = applyHarvesterMeshDetail(assembly, "light");
assert.equal(lightweight.shots, assembly.shots);
assert.equal(lightweight.hotspots, assembly.hotspots);
assert.ok(lightweight.models.some((model) => model.url.startsWith("/light/")));
assert.ok(lightweight.models.some((model) => model.url.startsWith("/standard/")));
assert.deepEqual(applyHarvesterMeshDetail(lightweight, "standard").models, assembly.models);

console.log("progressive_model_load: ok");
