FROM node:24-alpine
WORKDIR /app
RUN apk add --no-cache ffmpeg
COPY server.js emision.js ./
COPY public ./public
ENV PORT=3000
CMD ["node", "server.js"]
