export const nodeDefaultdockerfile = `FROM node:20-slim 
WORKDIR /app
# This line stops the "npm notice" from appearing in your logs
ENV NPM_CONFIG_UPDATE_NOTIFIER=false
ENV NODE_ENV=production
COPY package*.json ./
# Use install instead of ci if you want to support repos without lockfiles
RUN npm install
COPY . .
EXPOSE 3000
CMD ["node", "index.js"]
`;