FROM node:24-alpine AS build
WORKDIR /app
COPY package*.json ./
ENV ELECTRON_SKIP_BINARY_DOWNLOAD=1
RUN npm ci
COPY server.ts ./
RUN ./node_modules/.bin/esbuild server.ts --platform=node --bundle --outfile=server.cjs
FROM node:24-alpine
COPY --from=build /app/server.cjs /app/server.cjs
RUN mkdir /data && chown node /data
ENV GEBI_DB=/data/gebi.db
USER node
EXPOSE 8787
CMD ["node","/app/server.cjs"]
