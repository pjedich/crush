# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

## Common Development Commands

### Build and Development
- `task build` - Build the application (generates `crush` binary)
- `task dev` - Run with profiling enabled (sets CRUSH_PROFILE=true)
- `task install` - Install the application via `go install`
- `go run .` - Run the application directly

### Testing
- `task test` - Run all tests
- `task test -- -v` - Run tests with verbose output
- `task test -- ./internal/specific/package` - Run tests for specific package

### Code Quality
- `task lint` - Run golangci-lint with timeout=5m
- `task lint-fix` - Run golangci-lint and auto-fix issues
- `task fmt` - Format code with gofumpt

### Schema Generation
- `task schema` - Generate JSON schema for configuration (outputs to schema.json)

### WebUI Development  
- `task web:install` - Install web dependencies
- `task web:dev` - Start web development server (http://localhost:3000)
- `task web:build` - Build web interface for production
- `task web:lint` - Lint web code
- `task web:lint:fix` - Fix web linting issues
- `task build:all` - Build both Go application and web interface

### Profiling (when CRUSH_PROFILE=true)
- `task profile:cpu` - 10s CPU profile on :6061
- `task profile:heap` - Heap profile on :6061
- `task profile:allocs` - Allocations profile on :6061

## Project Architecture

Crush is a Go-based terminal LLM coding assistant built with a TUI using Bubble Tea. The codebase follows a modular architecture:

### Core Structure
- `main.go` - Entry point
- `internal/` - All internal packages organized by domain
  - `app/` - Main application logic and LSP integration
  - `cmd/` - CLI commands (logs, run, schema)
  - `config/` - Configuration loading, merging, and provider management
  - `tui/` - Terminal user interface components using Bubble Tea v2

### Key Components

#### TUI Architecture (`internal/tui/`)
- **Pages**: Main application screens (`page/chat/`)  
- **Components**: Reusable UI components organized by function:
  - `chat/` - Chat interface with editor, messages, sidebar, splash
  - `dialogs/` - Modal dialogs (commands, filepicker, permissions, etc.)
  - `completions/` - Auto-completion interface
  - `files/` - File browser
  - `core/` - Core layout and status components
- **Experimental**: `exp/` contains experimental components like `diffview/` and `list/`

#### LLM Integration (`internal/llm/`)
- `provider/` - Multi-provider support (Anthropic, OpenAI, Azure, Bedrock, Gemini, VertexAI)
- `agent/` - Agent system with tool support and MCP integration
- `tools/` - Built-in tools (bash, edit, file operations, grep, etc.)
- `prompt/` - Prompt templates and management

#### Data Layer (`internal/db/`)
- SQLite database with migrations
- Session and message management
- File tracking and history

#### Other Key Areas
- `internal/lsp/` - Language Server Protocol client implementation
- `internal/shell/` - Shell command execution and persistent shell support
- `internal/permission/` - Tool permission system
- `internal/config/` - Configuration system with provider resolution

### Configuration System
The application uses a hierarchical configuration system:
1. `.crush.json` (project-local)
2. `crush.json` (project root)  
3. `$HOME/.config/crush/crush.json` (global)

Configuration supports:
- Multi-provider LLM setup
- LSP server configuration
- MCP (Model Context Protocol) server integration
- Tool permissions and allowlists
- Custom model definitions

### Build Environment
- Go 1.25.0 with CGO_ENABLED=0
- Uses GOEXPERIMENT=greenteagc for builds
- Task runner (Taskfile.dev) for common operations
- golangci-lint for code quality
- SQLC for database code generation (`sqlc.yaml`)

### Testing
- Standard Go testing with `testify`
- Golden file testing in TUI components
- Extensive test coverage for core logic
- Test data in `testdata/` directories

### WebUI Architecture
The web interface (`web/`) provides a browser-based alternative to the terminal UI:

**Technology Stack:**
- React 18 with TypeScript
- Vite for build tooling
- Tailwind CSS for styling
- TanStack Query for state management
- React Router for navigation
- WebSockets for real-time communication

**Key Components:**
- `Layout` - Main application shell with sidebar
- `Sidebar` - Session management and navigation
- `ChatInterface` - Real-time chat with message streaming
- `useWebSocket` - Custom hook for WebSocket connection management
- `apiService` - HTTP API client for REST operations

**WebUI Commands:**
- `crush web` - Start web interface (default port 8080)
- `crush web --port 3000` - Start on custom port

The WebUI server serves both the API endpoints and static files, with WebSocket support for real-time message streaming. The React frontend is built into `internal/webui/dist/` and embedded in the Go binary.