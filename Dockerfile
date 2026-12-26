FROM node:22-alpine
WORKDIR /app
COPY server.js plays.mjs package.json ./
COPY tools/human.mjs tools/solver.mjs tools/reasons.mjs ./tools/
COPY public ./public
ENV PORT=3000 DATA_DIR=/data
RUN mkdir -p /data && chown node:node /data
VOLUME /data
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --start-period=5s CMD wget -qO- http://127.0.0.1:3000/health || exit 1
CMD ["node","server.js"]
