FROM node:22-alpine
WORKDIR /app

COPY package*.json ./
RUN npm ci

COPY . .
RUN npm run build

ENV NODE_ENV=production
ENV PORT=8080
ENV HOST=0.0.0.0
ENV SERVE_STATIC=true
ENV DATABASE_PATH=/data/mednexus.db

VOLUME ["/data"]
EXPOSE 8080

CMD ["node", "dist-server/index.js"]
