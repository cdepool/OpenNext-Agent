# ---- Build Stage ----
FROM node:22-alpine AS builder

WORKDIR /app

# Herramientas necesarias
RUN apk add --no-cache curl tar ffmpeg chromium nss freetype harfbuzz ca-certificates ttf-freefont && \
    curl -L https://github.com/steipete/gogcli/releases/download/v0.12.0/gogcli_0.12.0_linux_amd64.tar.gz | tar -xz && \
    mv gog /usr/local/bin/gog && \
    curl -L https://github.com/cli/cli/releases/download/v2.42.1/gh_2.42.1_linux_amd64.tar.gz | tar -xz && \
    mv gh_2.42.1_linux_amd64/bin/gh /usr/local/bin/gh

# Instalar TODAS las dependencias (incluyendo devDeps para tsx y better-sqlite3)
COPY package*.json ./
RUN npm install

COPY tsconfig.json ./
COPY src ./src

# ---- Production Stage ----
FROM node:22-alpine AS runner

WORKDIR /app

ENV NODE_ENV=production
ENV TZ=America/Caracas
ENV PLAYWRIGHT_BROWSERS_PATH=0
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
ENV CHROME_BIN=/usr/bin/chromium-browser

# Runtime deps
RUN apk add --no-cache ffmpeg chromium nss freetype harfbuzz ca-certificates ttf-freefont

# Copiar binarios de herramientas
COPY --from=builder /usr/local/bin/gog /usr/local/bin/gog
COPY --from=builder /usr/local/bin/gh /usr/local/bin/gh

# Copiar node_modules completo desde builder (incluye tsx, grammy, better-sqlite3)
COPY --from=builder /app/node_modules ./node_modules
COPY --from=builder /app/package.json ./package.json

# Copiar fuentes TypeScript
COPY --from=builder /app/src ./src
COPY --from=builder /app/tsconfig.json ./tsconfig.json

# Copiar base de datos SQLite inicial
COPY memory.db ./memory.db

EXPOSE 8080

CMD ["node_modules/.bin/tsx", "src/index.ts"]
