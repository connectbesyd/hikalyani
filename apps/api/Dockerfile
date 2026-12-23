# The API as a container: runs on Google Cloud Run, Render, Fly.io, or any server with Docker.
# Build from the apps/api folder:  docker build -t hellokalyani-api .

FROM node:24-bookworm-slim AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY tsconfig.json tsconfig.build.json nest-cli.json ./
COPY src ./src
RUN npm run build

FROM node:24-bookworm-slim
ENV NODE_ENV=production
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force
COPY --from=build /app/dist ./dist
# Database migrations and the fonts used by the printable card are read at runtime.
COPY drizzle ./drizzle
COPY assets ./assets
USER node
EXPOSE 8080
# Cloud Run sets PORT itself; elsewhere it falls back to 8080.
ENV PORT=8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=40s CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/api/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node", "dist/main"]
