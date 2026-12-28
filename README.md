# 岬角杯 · CAPE RUN

一题 Three.js 困难赛车开发评测，含独立起点和可玩的参考实现。你驾驶金橘色 07 号车从第二位发车，绕过灯塔、风电场和海湾，在三圈内抢到第一。单圈约 858 米。

![岬角杯发车区](evidence/grid.jpg)

## 跑一场

使用 Node.js 22 或更高版本、npm 和支持 WebGL2 的桌面浏览器。实测环境为 Windows、Node.js 26.0.0、npm 11.12.1、Edge 159.0.4402.78。首次安装需要 npm 网络或已缓存的锁定版本。比赛使用本地资源，无需账号、外部 API 或密钥。

```sh
npm ci --ignore-scripts
npm start
```

打开 http://127.0.0.1:4186/ 。请通过服务访问，双击 HTML 无法加载模块。默认仅监听本机，可用环境变量 PORT 更换端口。按 Ctrl+C 停止。

| 操作 | 按键 |
|---|---|
| 驾驶指南、发车 | H、Enter |
| 油门、刹车、转向 | W、S、A/D 或方向键 |
| 氮气 | 给油时按住空格，耗尽后先松开 |
| 安全回正 | C，减速并避开近车，保持赛程 |
| 暂停、继续、重开 | P 或 Esc 切换暂停，R 重新倒计时 |

**第一次过弯**　接近弯心时看上方弯道牌。红色表示建议现在制动，出弯再给油。数字是按路形计算的参考弯速，并非强制限速。过快会向弯外滑。观察刹车灯、胎印和右下角的状态，判断损失来自打滑、碰撞还是出界。

**找机会超车**　贴近前车后方，等右下角出现“尾流充能”。左右色标会显示靠近的车号和距离，亮色表示并排。确认旁边有空间，再变线给油并使用氮气。小地图上黄色为 07 号，红线为起终点。

![入弯减速](evidence/brake-lamps.jpg)

**看懂成绩**　顶栏显示本圈进度。经过 S1、S2 和终点时，弹出的时间是本圈累计时间，正负数对比本场此前最快完整圈的同一位置。结算表中 S1、S2、S3 列各段净用时。个人最佳是三圈总用时，仅存于当前浏览器本地。存储被禁用时仍可比赛。触控作为附加操作提供，正式验收以桌面键盘为准。

![分段比较](evidence/sector.jpg)

## 发给参与评测的模型

先在完整仓库根目录运行以下命令。

```sh
npm run starter:pack
```

只分发命令打印的 `test-output/starter-随机后缀` 目录。里面有 [任务书](BRIEF.md)、起始场景、服务、锁文件和许可，没有成品、答案、评分脚本或成绩截图。建议在隔离工作区运行评测，仅开放起始文件和约定依赖。进入起始包目录后执行以下命令。

```sh
npm ci --ignore-scripts --omit=dev
npm run starter
```

打开 http://127.0.0.1:4187/starter/ 。独立起点只有灯光、直道和四辆占位车。也可在完整仓库直接执行 `npm run starter`，此模式拒绝提供参考实现。

![独立起点](evidence/isolated.jpg)

## 复验参考实现

在完整仓库安装开发依赖后运行以下命令。浏览器测试使用系统已有的 Edge。已装 Chrome 的环境可指定 `CHANNEL=chrome`。测试自行启动临时本地服务，无需另开终端。

```sh
npm test
npm run test:browser
```

如需验证独立起点，在起始包内按上文安装完依赖后，回到完整仓库根目录执行 `npm run test:starter -- test-output/starter-实际后缀`。后缀替换为打包命令输出的值。

[评分表与复现说明](ACCEPTANCE.md) 覆盖 R1–R6。原始运行输出见 [run.txt](evidence/run.txt)。新截图写入 `test-output/`，不会覆盖 [四车起跑](evidence/lights.jpg)、[刹车提醒](evidence/braking.jpg)、[比赛中段](evidence/bay.jpg)、[触控横屏](evidence/landscape.jpg)、[触控竖屏](evidence/portrait.jpg) 或 [完赛计时单](evidence/finish.jpg)。

| 位置 | 内容 |
|---|---|
| [BRIEF.md](BRIEF.md)、[starter](starter/) | 给参与评测者的原始需求、起点 |
| [race.mjs](reference/race.mjs)、[track.mjs](reference/track.mjs) | 固定步模拟、电脑走线、碰撞、弧长与计时 |
| [car.mjs](reference/car.mjs)、[scene.mjs](reference/scene.mjs) | 赛车建模、赛道、灯光、轮迹与追车镜头 |
| [drive.mjs](reference/drive.mjs)、[telemetry.mjs](reference/telemetry.mjs) | 输入、界面、前方弯道、邻车与分段 |
| [DEVELOPMENT.md](DEVELOPMENT.md)、[PROVENANCE.md](PROVENANCE.md) | 开发与实测记录、来源及评测授权 |
