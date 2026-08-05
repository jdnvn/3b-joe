FROM 3b/base

RUN \
  --mount=type=cache,target=firefox \
  FF_VERSION=$([ "$(uname -m)" = "aarch64" ] && echo "136.0.4" || echo "135.0.1") && \
  FF_ARCH=$([ "$(uname -m)" = "aarch64" ] && echo "linux-aarch64" || echo "linux-x86_64") && \
  curl --proto '=https' --tlsv1.2 -fsSL -o /tmp/firefox.tar.xz \
    "https://archive.mozilla.org/pub/firefox/releases/${FF_VERSION}/${FF_ARCH}/en-US/firefox-${FF_VERSION}.tar.xz" && \
  tar -xf /tmp/firefox.tar.xz -C . && \
  rm /tmp/firefox.tar.xz

RUN \
  --mount=type=cache,target=bun \
  case $(uname -m) in x86_64) ARCH=linux-x64;; *) ARCH=linux-aarch64;; esac && \
  curl --proto '=https' --tlsv1.2 -fsSL "https://github.com/oven-sh/bun/releases/download/bun-v1.3.5/bun-${ARCH}.zip" -o /tmp/bun.zip && \
  unzip -qoj /tmp/bun.zip -d . "bun-${ARCH}/bun" && \
  chmod +x ./bun

COPY package.json .
RUN \
  --mount=type=cache,target=node_modules \
  ./bun install

COPY . .
CMD ./bun ./script.ts
VOLUME ["workflow-storage"]
