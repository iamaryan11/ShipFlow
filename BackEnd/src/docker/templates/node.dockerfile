FROM node:20-slim

WORKDIR /app

# Optimize layer caching by copying package files first
COPY package*.json ./

# Edge Case: Install only production dependencies to save disk space
RUN npm ci --only=production || npm install --production

COPY . .

# Edge Case: Non-root user security. Prevents container breakout vulnerabilities.
USER node

EXPOSE 8000

# Edge case: Fallback if they didn't define a start script
CMD ["node", "index.js"]