FROM node:24-alpine
WORKDIR /app
RUN mkdir /data && chown node:node /data
COPY --chown=node:node server.mjs package.json ./
COPY --chown=node:node public/ public/
COPY --chown=node:node licenses/ licenses/
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000 CONTACT_DIR=/data
USER node
VOLUME /data
EXPOSE 3000
CMD ["node","server.mjs"]
