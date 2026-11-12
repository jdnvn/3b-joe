FROM oven/bun:1.4.4

WORKDIR /app
COPY package.json* bun.lock* ./
RUN --mount=type=cache,target=/root/.bun/install/cache --mount=type=tmpfs,target=/tmp \
  if [ -f package.json ]; then bun install; fi
COPY --link . .
VOLUME ["blog-site"]

CMD ["bun", "./script.ts"]
