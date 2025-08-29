# Crush WebUI

This is the web interface for Crush, providing a browser-based chat experience with your AI assistant.

## Development

### Prerequisites

- Node.js 18+ 
- npm 9+

### Setup

```bash
# Install dependencies
npm install

# Start development server
npm run dev
```

The development server will start on `http://localhost:3000` and proxy API requests to the Go backend on port 8080.

### Build for Production

```bash
npm run build
```

This builds the app for production and outputs files to `../internal/webui/dist/` where the Go server can serve them.

## Features

- Real-time chat interface
- Session management (create, list, delete sessions)
- WebSocket connection for live message updates
- Responsive design
- TypeScript with React 18
- Tailwind CSS for styling
- React Query for state management

## Architecture

- **Frontend**: React 18 with TypeScript
- **Styling**: Tailwind CSS
- **State Management**: TanStack Query (React Query)
- **Routing**: React Router v6
- **Real-time Communication**: WebSockets
- **Build Tool**: Vite

## API Integration

The web interface communicates with the Go backend through:

- REST API for session and message management
- WebSocket connection for real-time message streaming

### API Endpoints

- `GET /api/sessions` - List all sessions
- `POST /api/sessions` - Create new session
- `DELETE /api/sessions/:id` - Delete session
- `GET /api/messages/:sessionId` - Get messages for session
- `POST /api/sessions/:sessionId/messages` - Send message
- `WS /ws?sessionId=:id` - WebSocket connection