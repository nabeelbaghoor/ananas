FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
COPY packages/core/package.json packages/core/
COPY packages/cli/package.json packages/cli/
COPY packages/server/package.json packages/server/
COPY apps/web/package.json apps/web/
RUN npm ci
COPY . .
ENV VITE_SERVER=same
RUN npm run build && npx esbuild packages/server/src/main.ts --bundle --platform=node --format=esm --external:@huggingface/transformers --outfile=server.mjs

FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production ANANAS_SITE=/app/site PORT=8099
COPY --from=build /app/apps/web/dist ./site
COPY --from=build /app/server.mjs ./
USER node
EXPOSE 8099
HEALTHCHECK CMD wget -qO- http://127.0.0.1:8099/api/health || exit 1
CMD ["node", "server.mjs"]
