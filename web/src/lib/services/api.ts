import type { ChatMessage, SessionInfo, CreateSessionRequest, SendMessageRequest } from '../types'

class ApiService {
  private baseUrl: string

  constructor(baseUrl: string = '') {
    this.baseUrl = baseUrl
  }

  private async request<T>(
    endpoint: string,
    options: RequestInit = {}
  ): Promise<T> {
    const url = `${this.baseUrl}${endpoint}`
    const response = await fetch(url, {
      headers: {
        'Content-Type': 'application/json',
        ...options.headers,
      },
      ...options,
    })

    if (!response.ok) {
      const errorText = await response.text()
      throw new Error(`API Error ${response.status}: ${errorText}`)
    }

    // Handle empty responses
    if (response.status === 204 || response.status === 202) {
      return {} as T
    }

    return response.json()
  }

  // Session management
  async getSessions(): Promise<SessionInfo[]> {
    return this.request<SessionInfo[]>('/api/sessions')
  }

  async createSession(data: CreateSessionRequest): Promise<SessionInfo> {
    return this.request<SessionInfo>('/api/sessions', {
      method: 'POST',
      body: JSON.stringify(data),
    })
  }

  async deleteSession(sessionId: string): Promise<void> {
    return this.request<void>(`/api/sessions/${sessionId}`, {
      method: 'DELETE',
    })
  }

  // Message management
  async getMessages(sessionId: string): Promise<ChatMessage[]> {
    return this.request<ChatMessage[]>(`/api/messages/${sessionId}`)
  }

  async sendMessage(sessionId: string, data: SendMessageRequest): Promise<void> {
    return this.request<void>(`/api/sessions/${sessionId}/messages`, {
      method: 'POST',
      body: JSON.stringify(data),
    })
  }
}

export const apiService = new ApiService()