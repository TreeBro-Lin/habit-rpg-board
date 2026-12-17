# 习惯勇者 · Habit RPG Board

## [🎮 在线试玩 / Live Demo](https://treebro-lin.github.io/habit-rpg-board/)

把每日习惯变成像素 RPG 任务。完成一项习惯就能获得经验和 5 枚金币，每积累 100 XP 升一级。用金币买光剑、法师帽或护盾，给勇者换装。

Turn daily habits into pixel RPG quests. Each check-in earns XP and 5 coins. Level up every 100 XP and spend coins on a light sword, wizard hat, or shield.

![桌面端 · Level 2 hero with a light sword, daily quests, equipment shop and 30-day heatmap](docs/desktop.png)

## 玩法 · How to play

从运动、阅读、专注工作和早睡开始，也可以点「新增习惯」自定义任务和经验值。任务在本地时间午夜重置。30 天热力图中的示例可关闭，示例不计入奖励或连续天数。

Start with exercise, reading, focused work, and sleep. Select **新增习惯** to add a custom quest and set its XP. Quests reset at local midnight. Toggle **显示示例** to hide sample days on the 30-day heatmap. Samples never affect rewards or streaks.

<p align="center">
  <img src="docs/mobile.png" width="300" alt="手机端 · Mobile dashboard with a Level 2 hero wearing a wizard hat">
</p>

## 本地运行 · Run locally

项目使用原生 HTML、CSS 和 JavaScript，无需安装依赖或构建。在项目根目录运行以下命令。

The app uses plain HTML, CSS, and JavaScript. No build or package installation is needed. From the project root, run the following command with Python 3.

```sh
python3 -m http.server 8765 --bind 127.0.0.1
```

打开 / Open [http://127.0.0.1:8765/](http://127.0.0.1:8765/).

界面为简体中文。进度保存在当前浏览器的 `localStorage` 中。不同网址各有独立存档，清除站点数据会删除存档。

The interface is in Simplified Chinese. Progress stays in your browser’s `localStorage`. Each origin has a separate save. Clearing site data erases that save.

## 开发与许可 · Credits & License

本项目由 OpenAI Codex（GPT-6.2 Sol + GPT-6.3 Astra Persistent Mode）实战构建，勇者、装备和夜景由 `$imagegen` 生成。

Built with OpenAI Codex (GPT-6.2 Sol + GPT-6.3 Astra Persistent Mode). The hero, equipment, and night landscape were created with `$imagegen`.

[MIT License](LICENSE) © 2026 TreeBro-Lin
