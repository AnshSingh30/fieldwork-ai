FROM node:24-alpine AS dependencies
WORKDIR /srv
COPY package*.json ./
RUN npm ci --omit=dev --ignore-scripts --no-audit --no-fund

FROM node:24-alpine
WORKDIR /srv
ENV NODE_ENV=production HOST=0.0.0.0 PORT=4317
COPY --from=dependencies /srv/node_modules ./node_modules
COPY package.json server.js ./
COPY public public
COPY projects projects
USER node
EXPOSE 4317
HEALTHCHECK --interval=30s --timeout=5s --start-period=5s CMD node -e "fetch('http://127.0.0.1:'+process.env.PORT+'/healthz').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
CMD ["node","server.js"]
