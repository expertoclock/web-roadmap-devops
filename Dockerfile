# syntax=docker/dockerfile:1

# --- STAGE 1: Builder ---
FROM alpine:3.21 AS builder

# 1. Install dependencies
#    libc6-compat is required for the official Zig binary to run on Alpine
RUN apk add --no-cache curl xz git libc6-compat

# 2. Manually Install Zig 0.13.0
WORKDIR /usr/local/bin
RUN curl -L https://ziglang.org/download/0.13.0/zig-linux-x86_64-0.13.0.tar.xz -o zig.tar.xz && \
    tar -xf zig.tar.xz && \
    mv zig-linux-x86_64-0.13.0 /usr/local/zig && \
    rm zig.tar.xz

ENV PATH="/usr/local/zig:$PATH"

# 3. Setup Project
WORKDIR /build
RUN adduser -D -g '' appuser

# 4. Cache Dependencies
COPY build.zig build.zig.zon* ./
RUN zig build --fetch || true

# 5. Build the Static Binary
COPY src/ ./src/

# FIXED LINE: Removed '-Dstrip=true'.
# 'ReleaseSmall' combined with 'x86_64-linux-musl' produces a tiny, static binary.
RUN zig build -Doptimize=ReleaseSmall -Dtarget=x86_64-linux-musl

# --- STAGE 2: Final (Scratch) ---
FROM scratch

COPY --from=builder /etc/passwd /etc/passwd
USER appuser

COPY --from=builder /build/zig-out/bin/my_server /server
COPY public/index.html public/style.css public/app.js public/data.json /public/

EXPOSE 80
WORKDIR /public

ENTRYPOINT ["/server"]
