# --- Stage 1: The Builder ---
FROM golang:1.21-alpine AS builder
WORKDIR /app
COPY go.mod go.sum ./
RUN go mod download
COPY . .
# Compile into a static binary optimized for production
RUN CGO_ENABLED=0 GOOS=linux go build -o main .

# --- Stage 2: The Production Runtime ---
FROM alpine:latest
RUN apk --no-cache add ca-certificates
WORKDIR /root/
# Copy ONLY the compiled binary from the builder stage
COPY --from=builder /app/main .

EXPOSE 8000
CMD ["./main"]