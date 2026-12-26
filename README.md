# 忍界决斗场 · 2.5D 确定性联机格斗架构

2.5D 横版格斗引擎（支持手机横竖屏触控、即开即玩与好友跨网房间联机）。

## 免费云端一键部署

### 方式 A：Render 免费部署（推荐，免绑卡）
1. 将本项目上传到你的 GitHub 仓库。
2. 登录 [render.com](https://render.com) → **New → Blueprint**（或 **Web Service**），关联该仓库（仓库内 `render.yaml` 会自动填好免费套餐、构建与启动命令）。
3. 等待 1~2 分钟构建完成，获得永久网址 `https://你的项目.onrender.com`。

### 方式 B：Hugging Face Spaces 免费 Docker 部署（2 核 16G，48 小时才休眠）
1. 在 [huggingface.co/spaces](https://huggingface.co/spaces) 新建 Space，SDK 选择 **Docker (Blank)**。
2. 将本项目全部文件（含 `Dockerfile`）上传到该 Space 即可自动构建上线，自动开放 7860 端口与 WebSocket 联机。

## 好友怎么连？（最省事的 1 步操作）
1. 你自己先点开部署好的网址，点顶部 **「好友联机」→「一键建房并复制邀请链接」**。
2. 把带 `?room=XXXXXX` 的链接发到微信 / QQ。
3. 朋友手机点开链接，**无需下载、无需注册、无需输房间码，自动进房直接开打**。
