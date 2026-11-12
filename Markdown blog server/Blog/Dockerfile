FROM oven/bun:1.4.4

WORKDIR /app
COPY package.json bun.lock* ./
RUN --mount=type=cache,target=/root/.bun/install/cache --mount=type=tmpfs,target=/tmp bun install
COPY --link . .
RUN bun run --bun tailwindcss -i ./globals.css -o ./output.css --minify
VOLUME ["blog-site:ro"]

ENV NODE_ENV=production
CMD ["bun", "./render.ts"]
