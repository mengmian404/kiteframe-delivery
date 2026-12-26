# 来源、授权与依赖

《琥珀擂台》为本题新制作的游戏。项目不包含其他客户或用户的游戏、私有工程、真人素材、商标图案、账户、生产数据、网络凭证、音乐或录音。

|对象|来源与权利范围|
|---|---|
|BRIEF.md、starter/、文档、server.mjs、reference/、test/|在本次任务内由 Codex 编写，需求是虚构的模拟委托。未导入其他题目的代码和素材。|
|两只甲虫、林木、树桩、光点、月亮与控件|在 reference/scene.mjs 中用几何体、材质、着色器及程序运动绘制，标题图案是页面内自制 SVG。文字调用设备系统字体，不含字体文件。|
|evidence/ 中的 PNG 和测试输出|本项目本地运行时实测得到。仅截取游戏页面，不包含浏览器地址栏或桌面信息。|
|Three.js 0.180.0|[npm 包](https://www.npmjs.com/package/three/v/0.180.0) 与 [源代码](https://github.com/mrdoob/three.js/tree/r180)，MIT，见 licenses/THREE.txt。仅在安装时由 npm 获取。|
|playwright-core 1.62.1|[npm 包](https://www.npmjs.com/package/playwright-core/v/1.62.1)，浏览器测试用开发依赖，Apache-2.0。见 licenses/PLAYWRIGHT-CORE.txt 和 licenses/PLAYWRIGHT-NOTICE.txt。其内部依赖的第三方声明可在安装后的 node_modules/playwright-core/ThirdPartyNotices.txt 查阅。|
|Node.js、npm、Git、Microsoft Edge / Chrome|在外部运行，未分发程序或二进制文件，各自许可仍适用。|

本次修订用于评测 AI 编程能力，支持为复现、运行、测试和评分所需的复制和改写。本修订未新增模型训练、微调或训练数据集再分发授权。既有版本的权利按原交易约定处理。第三方依赖仍遵循原许可，交付方不对外部引擎、工具或字体主张专有权。发布时请保留依赖所需许可和声明。Git 仅追踪项目源文件、锁文件、许可、说明和验收证据，未打包 node_modules。
