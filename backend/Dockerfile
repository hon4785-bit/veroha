FROM alpine:3.22@sha256:49340b346798875b5592e5d420241f2f9cfba5f47e62ebb1446a1b34734e898f AS build
WORKDIR /app
RUN apk upgrade --no-cache \
    && apk add --no-cache nodejs=22.23.5-r0 npm openssl ca-certificates
COPY package*.json ./
RUN npm ci
COPY prisma ./prisma
RUN npm run prisma:generate
COPY tsconfig*.json nest-cli.json ./
COPY src ./src
RUN npm run build && npm prune --omit=dev

FROM alpine:3.22@sha256:49340b346798875b5592e5d420241f2f9cfba5f47e62ebb1446a1b34734e898f AS runtime
ENV NODE_ENV=production
WORKDIR /app
RUN apk upgrade --no-cache \
    && apk add --no-cache nodejs=22.23.5-r0 openssl ca-certificates \
    && addgroup -g 1000 -S node \
    && adduser -u 1000 -S -G node node
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /app/package.json ./package.json
USER node
EXPOSE 3000
CMD ["node", "dist/main.js"]
