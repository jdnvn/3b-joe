FROM oven/bun:1.4.4

WORKDIR /app
COPY --link . .

VOLUME ["amc:ro"]
CMD ["bun", "./script.ts"]
