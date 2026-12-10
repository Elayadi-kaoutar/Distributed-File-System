FROM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build

FROM node:22-alpine
WORKDIR /app
COPY --from=build /app/package.json .
COPY --from=build /app/server server
COPY --from=build /app/dist dist
EXPOSE 9000
CMD ["node", "server/index.mjs"]
