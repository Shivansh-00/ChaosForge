FROM node:18-alpine

WORKDIR /app

COPY app/backend/package.json app/backend/package-lock.json* ./

RUN npm install --production

COPY app/backend/ .

EXPOSE 3000

USER node

CMD ["node", "server.js"]
