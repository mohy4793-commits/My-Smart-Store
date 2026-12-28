FROM node:24-slim

WORKDIR /app
COPY package*.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

EXPOSE 3456
VOLUME ["/app/data"]
CMD ["node", "server/index.mjs"]
