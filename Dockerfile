# ---- Build Stage ----
FROM node:22-alpine AS builder

WORKDIR /app

# Descargar el binario pre-compilado de gogcli y gh para Linux amd64
RUN apk add --no-cache curl tar ffmpeg chromium nss freetype harfbuzz ca-certificates ttf-freefont && \
    curl -L https://github.com/steipete/gogcli/releases/download/v0.12.0/gogcli_0.12.0_linux_amd64.tar.gz | tar -xz && \
    mv gog /usr/local/bin/gog && \
    curl -L https://github.com/cli/cli/releases/download/v2.42.1/gh_2.42.1_linux_amd64.tar.gz | tar -xz && \
    mv gh_2.42.1_linux_amd64/bin/gh /usr/local/bin/gh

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

# Instalar ffmpeg y chromium también en la etapa de ejecución
RUN apk add --no-cache ffmpeg chromium nss freetype harfbuzz ca-certificates ttf-freefont

# Copiar el binario de gog y gh desde la etapa builder
COPY --from=builder /usr/local/bin/gog /usr/local/bin/gog
COPY --from=builder /usr/local/bin/gh /usr/local/bin/gh

COPY package*.json ./
RUN npm install --omit=dev

# Copiar fuentes TypeScript (tsx las ejecuta directamente, sin compilar)
COPY --from=builder /app/src ./src
COPY tsconfig.json ./

# Copiar credenciales de Firebase (se añaden en el deploy o via Secret Manager)
# COPY service-account.json ./service-account.json

EXPOSE 8080

CMD ["npx", "tsx", "src/index.ts"]
