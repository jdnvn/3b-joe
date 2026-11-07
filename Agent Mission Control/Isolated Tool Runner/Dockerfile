FROM oven/bun:1.4.4

WORKDIR /app
# Toolchain available to agent commands: git for workspaces and patch handoff,
# python3, node/npm and bun for running code, util-linux for prlimit/unshare probes.
RUN apt-get update && apt-get install -y --no-install-recommends ca-certificates curl jq git python3 python3-venv python3-pip nodejs npm util-linux procps xz-utils && \
    rm -rf /var/lib/apt/lists/* /var/log/apt /var/log/dpkg.log /var/cache/ldconfig/aux-cache
COPY --link . .

CMD ["bun", "./script.ts"]
