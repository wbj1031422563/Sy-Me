/**
 * 压缩 public/model 下的单个 GLB：只压缩贴图（PNG/JPG → WebP），
 * 不减面、不改节点树 —— 用于示例展台模型的外观保真瘦身。
 *
 * 用法：
 *   node scripts/compress-demo-glb.mjs public/model/汽车.glb
 *   node scripts/compress-demo-glb.mjs public/model/汽车.glb --out public/model-opt
 *   node scripts/compress-demo-glb.mjs public/model/汽车.glb --texture-size 1024
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { NodeIO } from "@gltf-transform/core";
import { ALL_EXTENSIONS } from "@gltf-transform/extensions";
import { textureCompress } from "@gltf-transform/functions";
import { MeshoptDecoder, MeshoptEncoder } from "meshoptimizer";
import sharp from "sharp";
import draco3d from "draco3d";

const rootDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);

function argValue(flag) {
  const index = args.indexOf(flag);
  return index >= 0 ? args[index + 1] : null;
}

const INPUT = path.resolve(rootDir, args[0]);
if (!INPUT || !fs.existsSync(INPUT)) {
  console.error("用法: node scripts/compress-demo-glb.mjs <public/model/xxx.glb> [--out <目录>] [--texture-size <px>]");
  process.exit(1);
}
const OUT_DIR = path.resolve(rootDir, argValue("--out") || path.dirname(INPUT));
const TEXTURE_SIZE = Number(argValue("--texture-size")) || 2048;

const baseName = path.basename(INPUT, ".glb");
const OUT_PATH = path.join(OUT_DIR, `${baseName}.glb`);

const io = new NodeIO()
  .registerExtensions(ALL_EXTENSIONS)
  .registerDependencies({
    "meshopt.decoder": MeshoptDecoder,
    "meshopt.encoder": MeshoptEncoder,
    "draco3d.decoder": await draco3d.createDecoderModule(),
    "draco3d.encoder": await draco3d.createEncoderModule(),
  });

console.log(`读取 ${INPUT} ...`);
const doc = await io.read(INPUT);

const before = fs.statSync(INPUT).size;
console.log(
  `贴图压缩: ≤${TEXTURE_SIZE}px, PNG/JPG → WebP（不减面，几何原样）...`
);

await doc.transform(
  textureCompress({
    encoder: sharp,
    targetFormat: "webp",
    resize: [TEXTURE_SIZE, TEXTURE_SIZE],
  })
);

fs.mkdirSync(OUT_DIR, { recursive: true });
await io.write(OUT_PATH, doc);
const after = fs.statSync(OUT_PATH).size;

console.log(`完成: ${(before / 1048576).toFixed(1)}MB → ${(after / 1048576).toFixed(1)}MB (${Math.round((after / before) * 100)}%)`);
console.log(`输出: ${OUT_PATH}`);
