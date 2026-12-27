import "./style.css";
import { GameApp } from "./app/GameApp.js";

const root = document.querySelector("#app");
if (!root) throw new Error("找不到页面挂载节点 #app。");

const app = new GameApp(root);
app.start();
