/**
 * 重资产清单扫描：构建时（vite build / dev 启动）扫 public/，
 * 生成 public/heavy-assets.manifest.json 供管理中枢 04 分区读取。
 *
 * 用法：node scripts/scan-heavy-assets.mjs
 * 或经 vite.config.js 的构建钩子自动执行（见 applyScanHeavyAssets）。
 */
import { readdirSync, statSync, realpathSync, writeFileSync, existsSync } from "node:fs";
import { join, relative, sep } from "node:path";

const PUBLIC_DIR = join(process.cwd(), "public");
const OUT_FILE = join(PUBLIC_DIR, "heavy-assets.manifest.json");
/** 小于 500KB 的文件不计入 */
const MIN_FILE_BYTES = 500 * 1024;

function dirSize(dir) {
  let total = 0;
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch {
    return 0;
  }
  for (const item of entries) {
    const full = join(dir, item.name);
    // Windows 目录 junction 在 dirent 上是 symlink 类型，需解析真实路径再判断
    let isDir = item.isDirectory();
    let isFile = item.isFile();
    let real = null;
    if (item.isSymbolicLink()) {
      try {
        real = realpathSync(full);
        const realStat = statSync(real);
        isDir = realStat.isDirectory();
        isFile = realStat.isFile();
      } catch {
        continue; // 悬空 junction
      }
    }
    if (isDir) total += dirSize(real || full);
    else if (isFile) {
      try { total += statSync(real || full).size; } catch { /* 读取中被删等，忽略 */ }
    }
  }
  return total;
}

function formatSize(bytes) {
  if (bytes >= 1024 ** 3) return `${(bytes / 1024 ** 3).toFixed(1)} GB`;
  if (bytes >= 1024 ** 2) return `${(bytes / 1024 ** 2).toFixed(bytes >= 100 * 1024 ** 2 ? 0 : 1)} MB`;
  return `${Math.round(bytes / 1024)} KB`;
}

function scan() {
  if (!existsSync(PUBLIC_DIR)) return [];
  const results = [];
  for (const name of readdirSync(PUBLIC_DIR)) {
    const full = join(PUBLIC_DIR, name);
    let st;
    try {
      st = statSync(full);
    } catch {
      continue;
    }
    // junction/symlink 先解析真实路径再递归求和（Windows 目录 junction 不被 statSync follow 到目标内容）
    let size = 0;
    let resolvedNote = "";
    try {
      const real = realpathSync(full);
      if (real.toLowerCase() !== full.toLowerCase()) {
        const realStat = statSync(real);
        if (realStat.isDirectory()) {
          size = dirSize(real);
          resolvedNote = `junction → ${relative(process.cwd(), real) || real}`;
        } else if (realStat.isFile()) {
          size = realStat.size;
          resolvedNote = `junction → ${relative(process.cwd(), real) || real}`;
        }
        if (size >= MIN_FILE_BYTES) results.push({ path: `/${name}`, bytes: size, size: formatSize(size), note: resolvedNote });
        continue;
      }
    } catch {
      continue;
    }
    if (st.isDirectory()) {
      size = dirSize(full);
      // 目录内含 junction 时标注构成，供管理页展示体量来源
      const links = [];
      let entries;
      try {
        entries = readdirSync(full, { withFileTypes: true });
      } catch {
        entries = [];
      }
      for (const sub of entries) {
        if (!sub.isSymbolicLink()) continue;
        try {
          const subReal = realpathSync(join(full, sub.name));
          links.push(`${sub.name} → ${relative(process.cwd(), subReal) || subReal}`);
        } catch { /* 悬空 junction 不列 */ }
      }
      if (size >= MIN_FILE_BYTES) {
        results.push({ path: `/${name}`, bytes: size, size: formatSize(size), note: links.join("；") });
      }
    } else if (st.isFile() && st.size >= MIN_FILE_BYTES) {
      results.push({ path: `/${name}`, bytes: st.size, size: formatSize(st.size), note: "" });
    }
  }
  return results.sort((a, b) => b.bytes - a.bytes);
}

const assets = scan();
writeFileSync(OUT_FILE, `${JSON.stringify({ generatedAt: new Date().toISOString(), assets }, null, 2)}\n`);
console.log(`[heavy-assets] ${assets.length} entries → ${relative(process.cwd(), OUT_FILE).split(sep).join("/")}`);
