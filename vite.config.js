import { cpSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { defineConfig } from "vite";

/**
 * 角色资源暂放在根目录 Model/ 下，构建时原样复制到 dist/Model。
 * 这样 .atlas 中引用的贴图路径保持不变，后续可由游戏代码按静态资源加载。
 */
function copyModelAssets() {
  return {
    name: "copy-model-assets",
    apply: "build",
    closeBundle() {
      const source = resolve(import.meta.dirname, "Model");
      const destination = resolve(import.meta.dirname, "dist/Model");

      if (existsSync(source)) {
        cpSync(source, destination, { recursive: true });
      }
    },
  };
}

export default defineConfig({
  // 相对基础路径，方便部署到 GitHub Pages 等子目录。
  base: "./",
  plugins: [copyModelAssets()],
  server: {
    host: "127.0.0.1",
    port: 5173,
  },
  preview: {
    host: "127.0.0.1",
    port: 4173,
  },
});
