/*
 * @Author: FMC
 * @Date: 2024-06-22 22:12:35
 * @LastEditors: FMC
 * @LastEditTime: 2024-07-15 21:25:38
 * @FilePath: \fmc-personal-blog\vite.config.js
 * @Description: 
 */
import { defineConfig } from 'vite'
import glsl from "vite-plugin-glsl";
import react from '@vitejs/plugin-react';
import path from 'path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'url';

// 将 import.meta.url 转换为文件路径
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

/**
 * 构建时自动扫描 public/ 生成重资产清单（管理中枢 04 分区读取）。
 * 失败不阻断构建（清单属于便利信息，可手动 node scripts/scan-heavy-assets.mjs 补）。
 */
function scanHeavyAssetsPlugin() {
  return {
    name: 'scan-heavy-assets',
    buildStart() {
      try {
        execFileSync(process.execPath, ['scripts/scan-heavy-assets.mjs'], { stdio: 'inherit' });
      } catch (error) {
        console.warn('[heavy-assets] 扫描失败，管理页将退回手写清单:', String(error).slice(0, 120));
      }
    },
  };
}

// https://vitejs.dev/config/
export default defineConfig({
  publicDir: "./public/",
  plugins: [react(), glsl(), scanHeavyAssetsPlugin()],
  build:
  {
      outDir: '../dist',
      emptyOutDir: true,
      // hidden：产物不含 sourceMappingURL 注释，出错时仍可用 map 文件排查
      sourcemap: 'hidden',
      rollupOptions: {
        output: {
          // three 生态单独分包：业务迭代不影响 three chunk 的浏览器缓存
          manualChunks: {
            'three-vendor': ['three', '@react-three/fiber', '@react-three/drei', '@react-three/postprocessing', '@react-three/rapier', 'postprocessing'],
            'vendor-react': ['react', 'react-dom', 'react-router-dom'],
          },
        },
      },
  },
  // less 4 默认 math:"always" 会把 CSS 原生 min()/max()/clamp() 当 less 数学
  // 函数求值：min(1180px, calc(100% - 44px)) 被编译成固定 1180px，
  // min(100% - 28px, 560px) 被算成 min(72%, 560px)，响应式全部失效。
  // parens-division 模式下这些原样透传给浏览器。
  css: {
    preprocessorOptions: {
      less: {
        math: 'parens-division',
      },
    },
  },
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src')
    }
  },
})
