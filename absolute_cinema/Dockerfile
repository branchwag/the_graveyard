# Stage 1: Build Rust WASM Package
FROM rust:1.80-slim as wasm-builder
RUN apt-get update && apt-get install -y curl pkg-config libssl-dev build-essential
RUN curl https://rustwasm.github.io/wasm-pack/installer/init.sh -sSf | sh

WORKDIR /app
COPY crates/cinema_engine ./crates/cinema_engine
RUN cd crates/cinema_engine && wasm-pack build --target web --out-dir ../../src/wasm_pkg

# Stage 2: Build Node.js Server & Client Assets
FROM node:22-alpine as node-builder
WORKDIR /app

COPY package*.json tsconfig*.json vite.config.ts ./
RUN npm ci

# Copy compiled WASM package from stage 1
COPY --from=wasm-builder /app/src/wasm_pkg ./src/wasm_pkg

COPY src ./src
COPY server ./server
COPY index.html ./

RUN npm run build:client
RUN npm run build:server

# Stage 3: Production Minimal Container for Google Cloud Run
FROM node:22-alpine as runner
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=8080

COPY package*.json ./
RUN npm ci --only=production

COPY --from=node-builder /app/dist ./dist
COPY --from=node-builder /app/src/wasm_pkg ./src/wasm_pkg

EXPOSE 8080

CMD ["node", "dist/server/index.js"]
