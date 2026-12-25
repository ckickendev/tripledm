# The computer inside which the agent works. It sees no files of yours.
FROM node:26-bookworm-slim
RUN apt-get update && apt-get install -y --no-install-recommends chromium git ca-certificates fonts-liberation procps && rm -rf /var/lib/apt/lists/*
RUN npm install -g @anthropic-ai/claude-code@2.1.357 pnpm

# The Visualize skill (MIT, by its authors), pinned to one reviewed commit.
ARG VISUALIZE_COMMIT=8d0da06
RUN git clone https://github.com/Aaryan1524/Visualize.git /opt/visualize \
 && cd /opt/visualize && git checkout --detach "$VISUALIZE_COMMIT" && pnpm install --frozen-lockfile

# Chromium's own sandbox does not start in a container. The container is the sandbox here.
RUN printf '#!/bin/sh\nexec /usr/bin/chromium --no-sandbox --disable-dev-shm-usage "$@"\n' > /usr/local/bin/chrome && chmod +x /usr/local/bin/chrome
ENV CHROME_PATH=/usr/local/bin/chrome DISABLE_AUTOUPDATER=1 CI=1

COPY shared/model.ts /opt/tripledm/shared/model.ts
COPY runner/check.ts /opt/tripledm/runner/check.ts
RUN echo '{"type":"module"}' > /opt/tripledm/package.json \
 && mkdir -p /home/node/.claude/skills /job/work /job/out \
 && ln -s /opt/visualize /home/node/.claude/skills/visualize \
 && chown -R node:node /opt/visualize /home/node /job
USER node
WORKDIR /job/work
