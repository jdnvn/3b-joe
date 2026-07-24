FROM 3b/base

RUN \
  --mount=type=cache,target=uv \
  --mount=type=cache,target=uvx \
  curl -fsSL "https://github.com/astral-sh/uv/releases/download/0.6.14/uv-$(uname -m)-unknown-linux-gnu.tar.gz" \
    | tar -xzf - --strip-components=1 && \
  chmod +x ./uv ./uvx

RUN \
  --mount=type=cache,target=python \
  UV_NATIVE_TLS=true UV_PYTHON_INSTALL_DIR=./python ./uv python install 3.13.3 && \
  cd python && ln -sf cpython-*/bin/python3 python3 && ln -sf cpython-*/lib lib

COPY requirements.txt .
RUN \
  --mount=type=cache,target=site-packages \
  if [ -f requirements.txt ]; then \
    PYTHON_BIN=$(echo ./python/cpython-*/bin/python3); \
    LD_LIBRARY_PATH=./python/lib UV_NATIVE_TLS=true \
    ./uv pip install --python "$PYTHON_BIN" --target site-packages -r requirements.txt; \
  fi

COPY script.py .
CMD PYTHON_BIN=$(echo ./python/cpython-*/bin/python3); \
    LD_LIBRARY_PATH=./python/lib PYTHONPATH=./site-packages \
    "$PYTHON_BIN" -S script.py
