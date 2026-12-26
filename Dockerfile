FROM node:22-alpine

WORKDIR /app

# 先拷贝依赖清单以充分利用构建缓存
COPY package.json package-lock.json ./
RUN npm ci

# 拷贝源码并构建前端静态资源
COPY . .
RUN npm run build

# Hugging Face Spaces 默认使用 7860 端口；Render/Zeabur/Railway 运行时会自动注入 PORT 覆盖
ENV PORT=7860
ENV HOST=0.0.0.0
EXPOSE 7860

CMD ["npm", "start"]
