FROM 3b/base
RUN echo rebuild
RUN true

RUN \
  --mount=type=cache,target=bun \
  case $(uname -m) in x86_64) ARCH=linux-x64;; *) ARCH=linux-aarch64;; esac && \
  curl --proto '=https' --tlsv1.2 -fsSL "https://github.com/oven-sh/bun/releases/download/bun-v1.3.5/bun-${ARCH}.zip" -o /tmp/bun.zip && \
  unzip -qoj /tmp/bun.zip -d . "bun-${ARCH}/bun" && \
  chmod +x ./bun

COPY package.json .
RUN \
  --mount=type=cache,target=node_modules \
  if [ -f package.json ]; then ./bun install; fi

CMD ./bun ./script.ts
