FROM node:22-bookworm-slim

WORKDIR /app
COPY package*.json ./
RUN apt-get update \
  && apt-get install -y --no-install-recommends python3 make g++ \
  && rm -rf /var/lib/apt/lists/* \
  && npm ci \
  && npm cache clean --force
COPY tsconfig.json ./
COPY src ./src

ENV NODE_ENV=production
ENV PORT=5000
EXPOSE 5000
CMD ["npm", "run", "start"]
