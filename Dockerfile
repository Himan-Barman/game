FROM node:24-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci

FROM deps AS build
COPY . .
ARG NEXT_PUBLIC_GAME_SERVER_URL=ws://localhost:2567
ENV NEXT_PUBLIC_GAME_SERVER_URL=$NEXT_PUBLIC_GAME_SERVER_URL
ARG GAME_API_URL=http://game:2567
ENV GAME_API_URL=$GAME_API_URL
RUN npm run build

FROM node:24-alpine AS web
WORKDIR /app
ENV NODE_ENV=production
COPY --from=build /app/.next/standalone ./
COPY --from=build /app/.next/static ./.next/static
COPY --from=build /app/public ./public
EXPOSE 3000
CMD ["node","server.js"]

FROM deps AS game
COPY lib ./lib
COPY games ./games
COPY server ./server
ENV GAME_SERVER_PORT=2567
EXPOSE 2567
CMD ["./node_modules/.bin/tsx","server/index.ts"]
