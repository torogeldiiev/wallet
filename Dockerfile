FROM node:20-alpine

WORKDIR /app

RUN apk add --no-cache bash postgresql-client

COPY package*.json ./

RUN npm ci

COPY . .

RUN npm run build

EXPOSE 3000

# Default command (can be overridden in docker-compose)
CMD ["npm", "run", "start:prod"]
