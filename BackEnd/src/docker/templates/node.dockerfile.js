export const nodeDefaultdockerfile=`FROM node:20-slim 
WORKDIR /app
ENV NODE_ENV=production
COPY package*.json ./
RUN npm ci
COPY . .
EXPOSE 3000
CMD ["node", "index.js"]
`;
// you know why we are using slim aryan...