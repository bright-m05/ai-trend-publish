# This overlay and the fork are based on TrendPublish 4.0.0-beta.6.
FROM ghcr.io/liyown/ai-trend-publish:v4.0.0-beta.6@sha256:1695fb4d9ed619699b18b33a41506801d2df029ba79448bbd38f90fdaf3c6549
COPY --chown=node:node apps/server/src/connectors/builtins/index.ts \
     apps/server/src/connectors/builtins/local-ai-connection.ts \
     /app/apps/server/src/connectors/builtins/
