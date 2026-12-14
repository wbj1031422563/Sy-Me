/**
 * my-showroom 模块冒烟测试：localStorage 环境下的读写、清洗与切换。
 * 运行：node scripts/my-showroom-smoke.mjs
 */

// 最小 localStorage 桩
const store = new Map();
globalThis.localStorage = {
  getItem: (key) => store.get(key) ?? null,
  setItem: (key, value) => store.set(key, String(value)),
  removeItem: (key) => store.delete(key),
};

const mod = await import("../src/navigation/my-showroom.js");

function assert(name, condition) {
  if (!condition) {
    console.error(`my_showroom FAIL: ${name}`);
    process.exit(1);
  }
  console.log(`my_showroom: ${name} ok`);
}

// 初始为空
assert("empty read", mod.readMyShowroom() === null);

// 记录我的模型
mod.rememberMyModels([
  { name: "拖拉机.glb", size: 12 * 1048576 },
  { name: "割台.glb", size: 3 * 1048576 },
]);
const saved = mod.readMyShowroom();
assert("mode mine", saved?.mode === "mine");
assert("model name", saved?.modelName === "拖拉机.glb 等 2 件");
assert("model count", saved?.modelCount === 2);
assert("total mb", saved?.totalMB === 15);

// 切到产品展台，模型元信息保留
mod.preferProductShowroom();
const switched = mod.readMyShowroom();
assert("mode showcase", switched?.mode === "showcase");
assert("name kept", switched?.modelName === "拖拉机.glb 等 2 件");

// 非法值被清洗
mod.writeMyShowroom({ modelName: "x".repeat(500), modelCount: 9999, mode: "bogus" });
const sanitized = mod.readMyShowroom();
assert("long name dropped", !sanitized.modelName || sanitized.modelName.length <= 120);
assert("bad count dropped", sanitized.modelCount === 2 || sanitized.modelCount === undefined);
assert("bad mode ignored", sanitized.mode === "showcase");

// 清理
mod.clearMyShowroom();
assert("cleared", mod.readMyShowroom() === null);

console.log("my_showroom: all ok");
