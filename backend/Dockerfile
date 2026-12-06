FROM alpine:3.22@sha256:49340b346798875b5592e5d420241f2f9cfba5f47e62ebb1446a1b34734e898f AS build
WORKDIR /app
RUN apk upgrade --no-cache \
    && apk add --no-cache nodejs=22.23.5-r0 npm openssl ca-certificates curl
RUN curl --fail --silent --show-error --location --proto '=https' --tlsv1.2 \
      --output /tmp/ap-south-1-bundle.pem \
      https://truststore.pki.rds.amazonaws.com/ap-south-1/ap-south-1-bundle.pem \
    && echo "ca4a9dc14e06c3f84274eff3ffed0e5d4d3463141593e1159eb4a0904df6cd74  /tmp/ap-south-1-bundle.pem" \
      | sha256sum -c -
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
COPY --from=build /tmp/ap-south-1-bundle.pem /tmp/ap-south-1-bundle.pem
RUN awk '/-----BEGIN CERTIFICATE-----/ { n++; out = sprintf("/usr/local/share/ca-certificates/aws-rds-ap-south-1-%d.crt", n) } n { print > out } END { if (!n) exit 1 }' /tmp/ap-south-1-bundle.pem \
    && chmod 0644 /usr/local/share/ca-certificates/aws-rds-ap-south-1-*.crt \
    && rm /tmp/ap-south-1-bundle.pem \
    && update-ca-certificates
COPY --from=build --chown=node:node /app/node_modules ./node_modules
COPY --from=build --chown=node:node /app/dist ./dist
COPY --from=build --chown=node:node /app/package.json ./package.json
USER node
EXPOSE 3000
CMD ["node", "dist/main.js"]
