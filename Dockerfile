FROM node:24-alpine
WORKDIR /app
COPY server.js ./
COPY public ./public
ENV PORT=3000
CMD ["node", "server.js"]
