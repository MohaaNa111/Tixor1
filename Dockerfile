FROM node:22-slim

WORKDIR /app

# Install dependencies cleanly
COPY package.json package-lock.json* ./
RUN npm ci

# Copy application source
COPY . .

# Build frontend SPA into /app/dist
RUN npm run build

# Ensure persistent data directory exists and is writable by non-root user
RUN mkdir -p /app/data && chown -R node:node /app/data

ENV NODE_ENV=production
ENV PORT=3000

EXPOSE 3000

USER node

# Node 22 runs server.ts natively with lower RAM usage than npx tsx
CMD ["node", "server.ts"]
