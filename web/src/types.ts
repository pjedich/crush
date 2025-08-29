export interface ChatMessage {
  id: string
  role: 'user' | 'assistant'
  content: string
  timestamp: string
}

export interface SessionInfo {
  id: string
  title: string
  createdAt: string
  updatedAt: string
  messageCount: number
}

export interface WSMessage {
  type: string
  sessionId?: string
  data?: any
}

export interface CreateSessionRequest {
  title: string
}

export interface SendMessageRequest {
  content: string
}