import "./style.css";
import { HOME_COPY, MASCOT_ASSET } from "./content.js";
import { HomePage } from "./home/HomePage.js";

/**
 * 入口只负责搭建最小的页面骨架：
 * 一张 Canvas 承载全部可视内容，另留一个隐藏的语义层供键盘和读屏使用。
 */
const app = document.querySelector("#app");
if (!app) throw new Error("找不到页面挂载节点 #app。");

app.innerHTML = `
  <main class="home-page">
    <canvas class="home-canvas" aria-hidden="true"></canvas>
    <div class="home-a11y">
      <h1>${HOME_COPY.title}</h1>
      <nav aria-label="核心功能">
        <button type="button" data-ui-action="start">${HOME_COPY.start}</button>
        <button type="button" data-ui-action="levels">${HOME_COPY.levels}</button>
      </nav>
      <button type="button" data-ui-action="settings">${HOME_COPY.settings}</button>
    </div>
  </main>
`;

const root = app.querySelector(".home-page");
const canvas = app.querySelector(".home-canvas");
const home = new HomePage({ root, canvas });

// DOM 控件在视觉上隐藏，但保留正常的焦点顺序、读屏名称与键盘激活能力。
for (const control of app.querySelectorAll("[data-ui-action]")) {
  const id = control.dataset.uiAction;
  control.addEventListener("focus", () => home.focusControl(id));
  control.addEventListener("blur", () => home.focusControl(null));
  control.addEventListener("click", (event) => {
    event.preventDefault();
    home.activateControl(id);
  });
}

home.start();

// 与页面入口保持同样的相对路径规则，方便部署在任意子目录。
const mascotBaseUrl = new URL(MASCOT_ASSET.directory, document.baseURI).href;
home.loadMascot(mascotBaseUrl);
