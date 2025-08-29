import { useEffect, useRef, useState, useCallback } from 'react'
import { WSMessage } from '../types'

interface UseWebSocketReturn {
  isConnected: boolean
  sendMessage: (message: WSMessage) => void
  lastMessage: WSMessage | null
  connectionState: number
}

export function useWebSocket(
  url: string,
  sessionId?: string,
  onMessage?: (message: WSMessage) => void
): UseWebSocketReturn {
  const [isConnected, setIsConnected] = useState(false)
  const [lastMessage, setLastMessage] = useState<WSMessage | null>(null)
  const [connectionState, setConnectionState] = useState(WebSocket.CLOSED)
  const wsRef = useRef<WebSocket | null>(null)
  const reconnectTimeoutRef = useRef<NodeJS.Timeout>()
  const reconnectAttemptsRef = useRef(0)
  const maxReconnectAttempts = 5 // Allow more attempts with better spacing
  const connectingRef = useRef(false) // Prevent multiple concurrent connection attempts
  const connectionRetryCount = useRef(0) // Track immediate retry attempts

  const connect = useCallback(() => {
    if (wsRef.current?.readyState === WebSocket.OPEN || connectingRef.current) {
      return
    }

    // Clean up any existing connection first
    if (wsRef.current) {
      if (wsRef.current.readyState === WebSocket.CONNECTING) {
        // Don't interrupt a connection attempt
        return
      }
      if (wsRef.current.readyState !== WebSocket.CLOSED) {
        wsRef.current.close()
      }
      wsRef.current = null
    }

    connectingRef.current = true
    console.log('Attempting WebSocket connection...')
    
    try {
      const wsUrl = sessionId ? `${url}?sessionId=${sessionId}` : url
      const ws = new WebSocket(wsUrl)
      wsRef.current = ws

      // Add connection timeout
      const connectionTimeout = setTimeout(() => {
        if (ws.readyState === WebSocket.CONNECTING) {
          console.warn('WebSocket connection timeout')
          ws.close()
        }
      }, 5000) // 5 second timeout

      ws.onopen = () => {
        clearTimeout(connectionTimeout)
        console.log('WebSocket connected successfully')
        setIsConnected(true)
        setConnectionState(WebSocket.OPEN)
        reconnectAttemptsRef.current = 0
        connectionRetryCount.current = 0
        connectingRef.current = false

        // Join session if provided
        if (sessionId) {
          ws.send(JSON.stringify({ type: 'join_session', sessionId }))
        }
      }

      ws.onmessage = (event) => {
        try {
          const message: WSMessage = JSON.parse(event.data)
          setLastMessage(message)
          onMessage?.(message)
        } catch (error) {
          console.error('Failed to parse WebSocket message:', error)
        }
      }

      ws.onclose = (event) => {
        clearTimeout(connectionTimeout)
        console.log('WebSocket disconnected:', event.code, event.reason)
        setIsConnected(false)
        setConnectionState(WebSocket.CLOSED)
        wsRef.current = null
        connectingRef.current = false

        // Handle immediate connection failures (code 1006) specially
        if (event.code === 1006 && connectionRetryCount.current < 3) {
          connectionRetryCount.current += 1
          const immediateRetryDelay = 1000 * connectionRetryCount.current // 1s, 2s, 3s
          console.log(`Connection failed immediately, retrying in ${immediateRetryDelay}ms (attempt ${connectionRetryCount.current}/3)`)
          
          reconnectTimeoutRef.current = setTimeout(() => {
            connect()
          }, immediateRetryDelay)
          return
        }

        // Standard reconnection logic
        const shouldReconnect = event.code !== 1000 && // Not normal closure
                               event.code !== 1001 && // Not going away
                               reconnectAttemptsRef.current < maxReconnectAttempts &&
                               !(event.code === 1006 && connectionRetryCount.current >= 3) // Don't retry 1006 after immediate retries

        if (shouldReconnect) {
          const delay = Math.min(3000 * Math.pow(1.5, reconnectAttemptsRef.current), 30000) // Progressive backoff
          console.log(`Attempting to reconnect in ${delay}ms... (attempt ${reconnectAttemptsRef.current + 1}/${maxReconnectAttempts})`)
          
          reconnectTimeoutRef.current = setTimeout(() => {
            reconnectAttemptsRef.current += 1
            connect()
          }, delay)
        } else {
          console.warn('WebSocket connection stopped - no more reconnection attempts', { 
            code: event.code, 
            reason: event.reason,
            reconnectAttempts: reconnectAttemptsRef.current,
            immediateRetries: connectionRetryCount.current
          })
        }
      }

      ws.onerror = (error) => {
        clearTimeout(connectionTimeout)
        console.error('WebSocket error:', error)
        setConnectionState(WebSocket.CLOSED)
        connectingRef.current = false
      }

      setConnectionState(WebSocket.CONNECTING)
    } catch (error) {
      console.error('Failed to create WebSocket connection:', error)
      setConnectionState(WebSocket.CLOSED)
      connectingRef.current = false
    }
  }, [url, sessionId, onMessage])

  const sendMessage = useCallback((message: WSMessage) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(message))
    } else {
      console.warn('WebSocket is not connected')
    }
  }, [])

  const disconnect = useCallback(() => {
    if (reconnectTimeoutRef.current) {
      clearTimeout(reconnectTimeoutRef.current)
    }
    
    if (wsRef.current) {
      wsRef.current.close(1000, 'Component unmounting')
      wsRef.current = null
    }
    
    setIsConnected(false)
    setConnectionState(WebSocket.CLOSED)
  }, [])

  useEffect(() => {
    // Small delay before initial connection to let components stabilize
    const initialConnectionTimer = setTimeout(() => {
      connect()
    }, 100)
    
    return () => {
      clearTimeout(initialConnectionTimer)
      disconnect()
    }
  }, [connect, disconnect])

  // Ping to keep connection alive
  useEffect(() => {
    if (!isConnected) return

    const interval = setInterval(() => {
      if (wsRef.current?.readyState === WebSocket.OPEN) {
        sendMessage({ type: 'ping' })
      }
    }, 60000) // Ping every 60 seconds (before 120s timeout)

    return () => clearInterval(interval)
  }, [isConnected, sendMessage])

  return {
    isConnected,
    sendMessage,
    lastMessage,
    connectionState,
  }
}