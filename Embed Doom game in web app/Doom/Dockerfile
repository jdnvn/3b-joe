FROM 3b/base
RUN \
  --mount=type=cache,target=bun \
  <<'SCRIPT'
[ -f ./bun ] || (ARCH=$(uname -m)
BUN_ARCH=$([ "$ARCH" = "x86_64" ] && echo "linux-x64" || echo "linux-aarch64")
mkdir -p ./tmp
curl -fsSL "https://github.com/oven-sh/bun/releases/download/bun-v1.3.5/bun-$BUN_ARCH.zip" -o ./tmp/bun.zip
unzip -q ./tmp/bun.zip -d ./tmp
mv "./tmp/bun-$BUN_ARCH/bun" ./bun
chmod +x ./bun
rm -rf ./tmp/bun.zip "./tmp/bun-$BUN_ARCH")


SCRIPT

COPY package.json .
RUN \
  --mount=type=cache,target=node_modules \
  --mount=type=cache,target=bun.lock \
  <<'SCRIPT'
if [ -f package.json ]; then ./bun install; fi


SCRIPT

COPY . .
RUN <<'SCRIPT'
./bun ./_build/prebuild.ts

SCRIPT

CMD ./bun ./_build/assemble.ts
