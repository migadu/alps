# syntax=docker/dockerfile:1

FROM node:24-alpine AS frontend
WORKDIR /src/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
COPY plugins/ /src/plugins/
RUN npm run build

FROM golang:1.26-alpine AS backend
WORKDIR /src
RUN apk add --no-cache git
COPY go.mod go.sum ./
RUN go mod download
COPY . .
# Always embed the frontend built above, rather than the checked-in dist.
COPY --from=frontend /src/frontend/dist/ ./frontend/dist/
ARG VERSION=dev
ARG COMMIT=unknown
ARG BUILD_DATE=unknown
RUN CGO_ENABLED=0 go build -trimpath \
    -ldflags="-s -w -X main.version=${VERSION} -X main.commit=${COMMIT} -X main.date=${BUILD_DATE}" \
    -o /out/alps ./cmd/alps

FROM alpine:3.23 AS runtime
RUN apk add --no-cache ca-certificates tzdata \
    && addgroup -g 10001 alps \
    && adduser -D -H -u 10001 -G alps alps \
    && mkdir -p /etc/alps \
    && chown alps:alps /etc/alps
COPY --from=backend /out/alps /usr/local/bin/alps
USER 10001:10001
WORKDIR /
EXPOSE 1323
STOPSIGNAL SIGTERM
ENTRYPOINT ["/usr/local/bin/alps"]
CMD ["-config", "/etc/alps/config.toml"]
