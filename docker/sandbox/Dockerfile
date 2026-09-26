# Build: docker build -t aist-sandbox:latest docker/sandbox
# Used by the MCP server's docker runtime (sandbox_create runtime: "docker").
FROM node:22-bookworm-slim

RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates curl git python3 build-essential \
    && rm -rf /var/lib/apt/lists/*

RUN useradd -ms /bin/bash sandbox && mkdir -p /workspace && chown sandbox:sandbox /workspace
USER sandbox
WORKDIR /workspace

ENV PNPM_HOME=/home/sandbox/.pnpm
ENV PATH=$PNPM_HOME:$PATH
RUN corepack enable && corepack prepare pnpm@9.0.0 --activate

# Playwright browsers are installed on demand by tests to keep the image small.

CMD ["/bin/bash"]
