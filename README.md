# 琥珀擂台 · Amber Ring

一题完整的中等难度 Three.js 横版格斗开发任务。翡翠锹甲与赤铜独角仙在苔木林的树桩上抢先拿下两局，正式对战由电脑控制对手。练习搭档静止待打。战斗仅沿水平轴与竖直轴判定，角色、舞台和挥动的角均为立体模型。

![本机实测的待机画面](evidence/ready.png)

## 在干净目录运行

使用 Node.js 22 以上与 npm，桌面浏览器需支持 WebGL2 和 ES 模块。安装阶段需要能访问 npm 或已有对应缓存。Windows 的实测环境为 Node.js 26.0.0、npm 11.12.1、Edge 159.0.4402.78。

```sh
npm ci --ignore-scripts
npm start
```

- 打开 [成品](http://127.0.0.1:4178/) 开始游戏；打开 [起始工程](http://127.0.0.1:4178/starter/) 查看两个占位物和树桩。两者由同一本机服务提供，不能直接用 file 协议启动。
- 服务器仅监听 127.0.0.1，端口被占用时可设置环境变量 PORT 后重启。Ctrl+C 关闭。安装后运行期间可以断开外网。
- 若仅运行游戏，可用 npm ci --ignore-scripts --omit=dev。完整验收保留开发依赖。Three.js 0.180.0 和 playwright-core 1.62.1 版本及包完整性信息见 package-lock.json。
- 另开终端执行下列命令。浏览器测试自启临时端口并自动退出，无须手动启动服务器。默认使用本机安装的 Microsoft Edge。若改用本机 Google Chrome，请把环境变量 CHANNEL 设为 chrome。已实测 Edge。

```sh
npm test
npm run test:browser
```

## 如何打完一场

回车开始、继续、进入下局或再赛。A/D 向左或向右，W 跳起，S 按住格挡，J 轻击、K 重击。攻击会击退对手，贴近后再打。收招前再次按攻击不会立即出招。按住攻击能在收招后再次出招。按 P 或 Esc 暂停，页面失焦也会暂停。点击顶部“对战”或“练习”会清空比分并切换到相应的待机画面。

对手下压独角并出现叹号时即将重击。尽早按住 S 会承受 6 点损伤，最后 0.1 秒再格挡能让它眩晕。练习时先向右靠近，单击 J，等对手停稳后再次靠近并单击 K。对方应从 100 血降到 88，再降到 62。每局 45 秒，先获得两枚金色胜场菱形即胜。

## 交付目录和验收入口

|路径|内容|
|---|---|
|BRIEF.md、starter/|可独立发出的委托和起点。剥离参考答案的方法见题面末尾。|
|reference/combat.mjs|60 Hz 逻辑状态、碰撞、格挡、击退、AI、定时和结算。|
|reference/scene.mjs|Three.js 场景、甲虫部件与运动、星点、攻击特效和相机。|
|reference/index.html、style.css、play.mjs|入口、HUD 及输入转换。|
|test/combat.test.mjs、test/browser.cjs|规则断言与真实浏览器输入测试。|
|ACCEPTANCE.md、evidence/|按 R1–R6 对齐的 Agent 试玩量规、测试输出和三张实机截图。|
|DEVELOPMENT.md|开发阶段、可复核的修改与自动试玩反馈。|
|PROVENANCE.md、licenses/|制作来源、权利和第三方许可。|

面向单人桌面键盘。没有联网对战、移动触控、音频或账号服务。
