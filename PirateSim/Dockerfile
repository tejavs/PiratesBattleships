# PirateSim room server (rooms only - the game itself is on itch.io).
#   fly deploy            (see fly.toml)   or any Docker host: docker build -t piratesim . && docker run -p 8080:8080 piratesim
FROM node:22-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --omit=dev --ignore-scripts && npm cache clean --force
COPY server ./server
ENV NODE_ENV=production PORT=8080
EXPOSE 8080
USER node
CMD ["node", "server/index.js"]
