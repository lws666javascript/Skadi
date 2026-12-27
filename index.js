import SpinePlayer from "spine-web-player";

const player = new SpinePlayer(document.querySelector("#container"), {
    type: "auto", // 自动选择 webgl 或 canvas2d
});

await player.loadSpine({
    loop: true,
    autoPlay: true,
    assets: {
        skel: "./Model/Model/Skadi/263_skadi/build_char_263_skadi.skel", // 或 .json
        atlas: "Model/Skadi/263_skadi/build_char_263_skadi.atlas",
    },
});

// 控制动画
player.play("run");