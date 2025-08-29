import { writable } from 'svelte/store'
import type { WSMessage } from '../types'
import { messageStore } from './messages'

export const isConnected = writable(false)
export const connectionStatus = writable<'connecting' | 'connected' | 'disconnected'>('disconnected')

class WebSocketService {
  private ws: WebSocket | null = null
  private reconnectAttempts = 0
  private maxReconnectAttempts = 5
  private reconnectDelay = 1000

  connect(sessionId?: string) {
    if (this.ws?.readyState === WebSocket.OPEN) return

    connectionStatus.set('connecting')
    
    const wsUrl = `ws://${window.location.host}/ws${sessionId ? `?sessionId=${sessionId}` : ''}`
    this.ws = new WebSocket(wsUrl)

    this.ws.onopen = () => {
      console.log('WebSocket connected')
      connectionStatus.set('connected')
      isConnected.set(true)
      this.reconnectAttempts = 0

      if (sessionId) {
        this.send({
          type: 'join_session',
          sessionId
        })
      }
    }

    this.ws.onmessage = (event) => {
      try {
        const message: WSMessage = JSON.parse(event.data)
        this.handleMessage(message)
      } catch (error) {
        console.error('Failed to parse WebSocket message:', error)
      }
    }

    this.ws.onclose = () => {
      console.log('WebSocket disconnected')
      connectionStatus.set('disconnected')
      isConnected.set(false)
      this.ws = null
      this.attemptReconnect()
    }

    this.ws.onerror = (error) => {
      console.error('WebSocket error:', error)
    }
  }

  disconnect() {
    if (this.ws) {
      this.ws.close()
      this.ws = null
    }
    connectionStatus.set('disconnected')
    isConnected.set(false)
  }

  send(message: WSMessage) {
    if (this.ws?.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify(message))
    }
  }

  private handleMessage(message: WSMessage) {
    switch (message.type) {
      case 'message':
        if (message.data) {
          messageStore.addMessage(message.data)
        }
        break
      case 'session':
        // Handle session updates
        break
      case 'pong':
        // Handle pong response
        break
    }
  }

  private attemptReconnect() {
    if (this.reconnectAttempts < this.maxReconnectAttempts) {
      setTimeout(() => {
        this.reconnectAttempts++
        console.log(`Attempting to reconnect (${this.reconnectAttempts}/${this.maxReconnectAttempts})`)
        this.connect()
      }, this.reconnectDelay * this.reconnectAttempts)
    }
  }
}

export const websocketService = new WebSocketService()