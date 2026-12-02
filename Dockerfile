# Bay Area Together — one container serves the app and the real-time API on the same URL.
FROM node:24-alpine
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# The front end talks to the API on the same origin.
ARG VITE_API_URL=/
ENV VITE_API_URL=$VITE_API_URL
RUN npm run build && npm prune --omit=dev
ENV NODE_ENV=production PORT=8787 SERVE_DIST=true
EXPOSE 8787
CMD ["node", "server/index.js"]
