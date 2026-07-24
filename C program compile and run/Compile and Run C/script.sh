#!/bin/bash
set -e

# Download musl gcc toolchain at runtime
echo "Downloading GCC toolchain..." >&2
curl --proto '=https' --tlsv1.2 -fsSL "https://musl.cc/x86_64-linux-musl-native.tgz" -o /tmp/gcc.tgz
echo "Extracting..." >&2
tar -xzf /tmp/gcc.tgz -C /tmp
rm /tmp/gcc.tgz

GCC=/tmp/x86_64-linux-musl-native/bin/x86_64-linux-musl-gcc

# Compile
echo "Compiling hello.c..." >&2
$GCC -static -o /tmp/hello ./hello.c
echo "Compilation successful!" >&2

# Run
echo "--- Program Output ---" >&2
/tmp/hello
