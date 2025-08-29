package webui

import (
	"context"
	"embed"
	"encoding/json"
	"fmt"
	"io/fs"
	"log/slog"
	"net/http"
	"strings"
	"sync"
	"time"

	"github.com/gorilla/websocket"
	"github.com/charmbracelet/crush/internal/app"
	"github.com/charmbracelet/crush/internal/message"
	"github.com/charmbracelet/crush/internal/pubsub"
	"github.com/charmbracelet/crush/internal/session"
)

//go:embed dist/*
var staticFiles embed.FS

type Server struct {
	app           *app.App
	upgrader      websocket.Upgrader
	clients       map[*websocket.Conn]string // conn -> sessionID
	clientsMu     sync.RWMutex               // protects clients map
	maxClients    int                        // maximum concurrent connections
	activeClients int                        // current active connections
}

type WSMessage struct {
	Type      string      `json:"type"`
	SessionID string      `json:"sessionId,omitempty"`
	Data      interface{} `json:"data,omitempty"`
}

type ChatMessage struct {
	ID        string    `json:"id"`
	Role      string    `json:"role"`
	Content   string    `json:"content"`
	Timestamp time.Time `json:"timestamp"`
}

type SessionInfo struct {
	ID          string `json:"id"`
	Title       string `json:"title"`
	CreatedAt   int64  `json:"createdAt"`
	UpdatedAt   int64  `json:"updatedAt"`
	MessageCount int   `json:"messageCount"`
}

func NewServer(app *app.App) *Server {
	return &Server{
		app: app,
		upgrader: websocket.Upgrader{
			CheckOrigin: func(r *http.Request) bool {
				return true // Allow all origins for development
			},
			ReadBufferSize:   1024,
			WriteBufferSize:  1024,
			HandshakeTimeout: 10 * time.Second,
		},
		clients:    make(map[*websocket.Conn]string),
		maxClients: 50, // Increased connection limit
	}
}

func (s *Server) Start(ctx context.Context, port int) error {
	mux := http.NewServeMux()
	
	// API routes
	mux.HandleFunc("/api/sessions", s.handleSessions)
	mux.HandleFunc("/api/sessions/", s.handleSession)
	mux.HandleFunc("/api/messages/", s.handleMessages)
	mux.HandleFunc("/ws", s.handleWebSocket)
	
	// Static files
	staticFS, err := fs.Sub(staticFiles, "dist")
	if err != nil {
		return fmt.Errorf("failed to create static file system: %w", err)
	}
	
	fileServer := http.FileServer(http.FS(staticFS))
	mux.Handle("/", fileServer)

	server := &http.Server{
		Addr:    fmt.Sprintf(":%d", port),
		Handler: mux,
	}

	// Start WebSocket message broadcaster
	go s.broadcastMessages(ctx)

	slog.Info("Starting WebUI server", "port", port)
	
	go func() {
		<-ctx.Done()
		shutdownCtx, cancel := context.WithTimeout(context.Background(), 5*time.Second)
		defer cancel()
		server.Shutdown(shutdownCtx)
	}()

	return server.ListenAndServe()
}

func (s *Server) handleSessions(w http.ResponseWriter, r *http.Request) {
	switch r.Method {
	case http.MethodGet:
		sessions, err := s.app.Sessions.List(r.Context())
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}

		var sessionInfos []SessionInfo
		for _, sess := range sessions {
			messageCount, _ := s.app.Messages.CountBySession(r.Context(), sess.ID)
			sessionInfos = append(sessionInfos, SessionInfo{
				ID:           sess.ID,
				Title:        sess.Title,
				CreatedAt:    sess.CreatedAt,
				UpdatedAt:    sess.UpdatedAt,
				MessageCount: messageCount,
			})
		}

		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(sessionInfos)

	case http.MethodPost:
		var req struct {
			Title string `json:"title"`
		}
		if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
			http.Error(w, "Invalid request body", http.StatusBadRequest)
			return
		}

		sess, err := s.app.Sessions.Create(r.Context(), req.Title)
		if err != nil {
			http.Error(w, err.Error(), http.StatusInternalServerError)
			return
		}

		sessionInfo := SessionInfo{
			ID:        sess.ID,
			Title:     sess.Title,
			CreatedAt: sess.CreatedAt,
			UpdatedAt: sess.UpdatedAt,
		}

		w.Header().Set("Content-Type", "application/json")
		json.NewEncoder(w).Encode(sessionInfo)
	}
}

func (s *Server) handleSession(w http.ResponseWriter, r *http.Request) {
	path := strings.TrimPrefix(r.URL.Path, "/api/sessions/")
	parts := strings.Split(path, "/")
	
	if len(parts) == 0 || parts[0] == "" {
		http.Error(w, "Session ID required", http.StatusBadRequest)
		return
	}
	
	sessionID := parts[0]
	
	if len(parts) == 1 {
		// Handle session operations
		switch r.Method {
		case http.MethodDelete:
			if err := s.app.Sessions.Delete(r.Context(), sessionID); err != nil {
				http.Error(w, err.Error(), http.StatusInternalServerError)
				return
			}
			w.WriteHeader(http.StatusNoContent)
		}
		return
	}
	
	if len(parts) == 2 && parts[1] == "messages" {
		// Handle sending messages
		if r.Method == http.MethodPost {
			var req struct {
				Content string `json:"content"`
			}
			if err := json.NewDecoder(r.Body).Decode(&req); err != nil {
				http.Error(w, "Invalid request body", http.StatusBadRequest)
				return
			}

			// Send message through the agent
			done, err := s.app.CoderAgent.Run(r.Context(), sessionID, req.Content)
			if err != nil {
				http.Error(w, err.Error(), http.StatusInternalServerError)
				return
			}

			// Start processing in background
			go func() {
				select {
				case result := <-done:
					if result.Error != nil {
						slog.Error("Agent processing failed", "error", result.Error)
					}
				case <-r.Context().Done():
					return
				}
			}()

			w.WriteHeader(http.StatusAccepted)
		}
	}
}

func (s *Server) handleMessages(w http.ResponseWriter, r *http.Request) {
	path := strings.TrimPrefix(r.URL.Path, "/api/messages/")
	sessionID := path

	if sessionID == "" {
		http.Error(w, "Session ID required", http.StatusBadRequest)
		return
	}

	messages, err := s.app.Messages.GetBySession(r.Context(), sessionID)
	if err != nil {
		http.Error(w, err.Error(), http.StatusInternalServerError)
		return
	}

	var chatMessages []ChatMessage
	for _, msg := range messages {
		chatMessages = append(chatMessages, ChatMessage{
			ID:        msg.ID,
			Role:      string(msg.Role),
			Content:   msg.Content().String(),
			Timestamp: time.Unix(msg.CreatedAt, 0),
		})
	}

	w.Header().Set("Content-Type", "application/json")
	json.NewEncoder(w).Encode(chatMessages)
}

func (s *Server) handleWebSocket(w http.ResponseWriter, r *http.Request) {
	// Check connection limit before upgrading
	s.clientsMu.RLock()
	currentClients := s.activeClients
	s.clientsMu.RUnlock()
	
	if currentClients >= s.maxClients {
		slog.Warn("WebSocket connection rejected: too many active connections", "active", currentClients, "max", s.maxClients)
		http.Error(w, "Too many active connections", http.StatusServiceUnavailable)
		return
	}

	conn, err := s.upgrader.Upgrade(w, r, nil)
	if err != nil {
		slog.Error("WebSocket upgrade failed", "error", err)
		return
	}
	
	// Increment active clients after successful upgrade
	s.clientsMu.Lock()
	s.activeClients++
	currentActive := s.activeClients
	s.clientsMu.Unlock()
	
	slog.Info("WebSocket connection established", "active_connections", currentActive)
	
	// Set connection limits and timeouts with more generous settings
	conn.SetReadLimit(1024) // Increased from 512
	conn.SetReadDeadline(time.Now().Add(120 * time.Second)) // Increased to 2 minutes
	conn.SetWriteDeadline(time.Now().Add(10 * time.Second)) // Add write deadline
	conn.SetPongHandler(func(string) error {
		conn.SetReadDeadline(time.Now().Add(120 * time.Second))
		return nil
	})

	sessionID := r.URL.Query().Get("sessionId")
	s.clientsMu.Lock()
	s.clients[conn] = sessionID
	s.clientsMu.Unlock()

	defer func() {
		conn.Close()
		s.clientsMu.Lock()
		delete(s.clients, conn)
		s.activeClients--
		s.clientsMu.Unlock()
		slog.Debug("WebSocket connection closed", "active_connections", s.activeClients)
	}()

	// Handle incoming WebSocket messages
	for {
		var wsMsg WSMessage
		if err := conn.ReadJSON(&wsMsg); err != nil {
			if websocket.IsUnexpectedCloseError(err, websocket.CloseGoingAway, websocket.CloseAbnormalClosure) {
				slog.Error("WebSocket error", "error", err)
			}
			break
		}

		// Handle different message types
		switch wsMsg.Type {
		case "ping":
			conn.WriteJSON(WSMessage{Type: "pong"})
		case "join_session":
			if wsMsg.SessionID != "" {
				s.clientsMu.Lock()
				s.clients[conn] = wsMsg.SessionID
				s.clientsMu.Unlock()
			}
		}
	}
}

func (s *Server) broadcastMessages(ctx context.Context) {
	messageEvents := s.app.Messages.Subscribe(ctx)
	sessionEvents := s.app.Sessions.Subscribe(ctx)

	for {
		select {
		case <-ctx.Done():
			return
		case event := <-messageEvents:
			s.broadcastMessageEvent(pubsub.Event[*message.Message]{
				Type:    event.Type,
				Payload: &event.Payload,
			})
		case event := <-sessionEvents:
			s.broadcastSessionEvent(pubsub.Event[*session.Session]{
				Type:    event.Type,
				Payload: &event.Payload,
			})
		}
	}
}

func (s *Server) broadcastMessageEvent(event pubsub.Event[*message.Message]) {
	msg := event.Payload
	
	chatMsg := ChatMessage{
		ID:        msg.ID,
		Role:      string(msg.Role),
		Content:   msg.Content().String(),
		Timestamp: time.Unix(msg.CreatedAt, 0),
	}

	wsMsg := WSMessage{
		Type:      "message",
		SessionID: msg.SessionID,
		Data:      chatMsg,
	}

	s.broadcastToSession(msg.SessionID, wsMsg)
}

func (s *Server) broadcastSessionEvent(event pubsub.Event[*session.Session]) {
	sess := event.Payload
	
	sessionInfo := SessionInfo{
		ID:        sess.ID,
		Title:     sess.Title,
		CreatedAt: sess.CreatedAt,
		UpdatedAt: sess.UpdatedAt,
	}

	wsMsg := WSMessage{
		Type: "session",
		Data: sessionInfo,
	}

	s.broadcastToAll(wsMsg)
}

func (s *Server) broadcastToSession(sessionID string, wsMsg WSMessage) {
	s.clientsMu.RLock()
	defer s.clientsMu.RUnlock()
	
	for conn, connSessionID := range s.clients {
		if connSessionID == sessionID {
			if err := conn.WriteJSON(wsMsg); err != nil {
				slog.Error("Failed to send WebSocket message", "error", err)
				conn.Close()
				// We can't delete while holding RLock, so we'll skip cleanup
				// The defer func in handleWebSocket will clean up on disconnect
			}
		}
	}
}

func (s *Server) broadcastToAll(wsMsg WSMessage) {
	s.clientsMu.RLock()
	defer s.clientsMu.RUnlock()
	
	for conn := range s.clients {
		if err := conn.WriteJSON(wsMsg); err != nil {
			slog.Error("Failed to send WebSocket message", "error", err)
			conn.Close()
			// We can't delete while holding RLock, so we'll skip cleanup
			// The defer func in handleWebSocket will clean up on disconnect
		}
	}
}