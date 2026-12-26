.PHONY: all clean build build-frontend install build-freebsd build-linux help test test-coverage test-frontend test-e2e test-all site
.PHONY: build-openbsd build-openbsd-amd64 build-openbsd-arm64

# Binary names
ALPS_BINARY ?= build/alps
ALPS_FREEBSD_BINARY ?= build/alps-freebsd-amd64
ALPS_LINUX_BINARY ?= build/alps-linux-amd64
ALPS_OPENBSD_AMD64_BINARY ?= build/alps-openbsd-amd64
ALPS_OPENBSD_ARM64_BINARY ?= build/alps-openbsd-arm64

# Version information
VERSION ?= $(shell git describe --tags --always --dirty --match='v*' 2>/dev/null || echo "dev")
COMMIT ?= $(shell git rev-parse --short HEAD 2>/dev/null || echo "unknown")
DATE ?= $(shell date -u +"%Y-%m-%dT%H:%M:%SZ")

# Go linker flags
LDFLAGS_VARS = -X 'main.version=${VERSION}' -X 'main.commit=${COMMIT}' -X 'main.date=${DATE}'
LDFLAGS = -ldflags="${LDFLAGS_VARS}"

# Default target
all: build

# Build the frontend
build-frontend:
	cd frontend && npm install && npm run build

# Build the alps binary
build:
	go build $(LDFLAGS) -o $(ALPS_BINARY) ./cmd/alps

# Install to GOPATH/bin
install:
	go install $(LDFLAGS) ./cmd/alps

# Cross-compile for FreeBSD
build-freebsd:
	CGO_ENABLED=0 GOARCH=amd64 GOOS=freebsd go build $(LDFLAGS) -o $(ALPS_FREEBSD_BINARY) ./cmd/alps

# Cross-compile for Linux
build-linux:
	CGO_ENABLED=0 GOARCH=amd64 GOOS=linux go build $(LDFLAGS) -o $(ALPS_LINUX_BINARY) ./cmd/alps

# Cross-compile for OpenBSD
build-openbsd: build-openbsd-amd64 build-openbsd-arm64

build-openbsd-amd64:
	CGO_ENABLED=0 GOARCH=amd64 GOOS=openbsd go build $(LDFLAGS) -o $(ALPS_OPENBSD_AMD64_BINARY) ./cmd/alps

build-openbsd-arm64:
	CGO_ENABLED=0 GOARCH=arm64 GOOS=openbsd go build $(LDFLAGS) -o $(ALPS_OPENBSD_ARM64_BINARY) ./cmd/alps

# Clean build artifacts
clean:
	rm -rf build/

# Run tests
test:
	go test -v ./...

# Install the frontend's dependencies from the lockfile, when they are missing
frontend/node_modules:
	cd frontend && npm ci

# Run the frontend unit tests: typecheck the tests, then Vitest (see docs/E2E.md)
test-frontend: frontend/node_modules
	cd frontend && npm test

# Run the browser tests against a local mail stack (see docs/E2E.md).
# E2E_ARGS goes to Playwright, e.g. make test-e2e E2E_ARGS=e2e/reading.spec.ts
test-e2e: frontend/node_modules
	scripts/e2e.sh $(E2E_ARGS)

# Run all three suites: Go, frontend unit and browser tests
test-all: test test-frontend test-e2e

# Assemble the project website in _site/: the page in site/, the favicon, and the funders'
# logos from docs/assets. .github/workflows/pages.yml publishes it to GitHub Pages.
site:
	rm -rf _site
	mkdir -p _site/assets
	cp -R site/. _site/
	cp frontend/public/favicon.svg frontend/public/apple-touch-icon.png _site/
	cp docs/assets/nlnet.svg docs/assets/nlnet-dark.svg _site/assets/
	cp docs/assets/ngi-zero-commons-fund.svg docs/assets/ngi-zero-commons-fund-dark.svg _site/assets/

# Help
help:
	@echo "Available targets:"
	@echo "  all            - Build alps (default)"
	@echo "  build-frontend - Build frontend assets"
	@echo "  build          - Build alps binary"
	@echo "  install        - Install to GOPATH/bin"
	@echo "  build-freebsd  - Cross-compile for FreeBSD amd64"
	@echo "  build-linux    - Cross-compile for Linux amd64"
	@echo "  build-openbsd  - Cross-compile for OpenBSD amd64 and arm64"
	@echo "                   Use build-openbsd-amd64 or build-openbsd-arm64 for just one"
	@echo "  clean          - Remove build artifacts"
	@echo "  test           - Run the Go tests"
	@echo "  test-frontend  - Run the frontend unit tests (typecheck, then Vitest)"
	@echo "  test-e2e       - Run the browser tests (needs a sora checkout and PostgreSQL)"
	@echo "  test-all       - Run the Go, frontend unit and browser tests"
	@echo "  site           - Assemble the project website in _site/"
	@echo "  test-coverage  - Run tests and show coverage in HTML"

# Run tests and show coverage
test-coverage:
	go test -coverprofile=coverage.out ./...
	go tool cover -html=coverage.out
