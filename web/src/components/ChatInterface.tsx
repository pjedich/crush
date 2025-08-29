import React, { useState, useEffect, useRef } from 'react'
import { useParams } from 'react-router-dom'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { Send, Bot, User, Loader2 } from 'lucide-react'
import { apiService } from '../services/api'
import { useWebSocket } from '../hooks/useWebSocket'
import { ChatMessage, WSMessage } from '../types'
import clsx from 'clsx'

export function ChatInterface() {
  const { sessionId } = useParams<{ sessionId: string }>()
  const [input, setInput] = useState('')
  const [isTyping, setIsTyping] = useState(false)
  const messagesEndRef = useRef<HTMLDivElement>(null)
  const queryClient = useQueryClient()

  // Fetch messages for the current session
  const { data: messages = [], isLoading } = useQuery({
    queryKey: ['messages', sessionId],
    queryFn: () => sessionId ? apiService.getMessages(sessionId) : Promise.resolve([]),
    enabled: !!sessionId,
  })

  // WebSocket connection for real-time updates
  const { isConnected, lastMessage, connectionState } = useWebSocket(
    `ws://localhost:8080/ws`,
    sessionId,
    (message: WSMessage) => {
      if (message.type === 'message' && message.sessionId === sessionId) {
        queryClient.setQueryData(['messages', sessionId], (old: ChatMessage[] = []) => {
          const existing = old.find(m => m.id === message.data.id)
          if (existing) {
            // Update existing message (for streaming updates)
            return old.map(m => m.id === message.data.id ? message.data : m)
          } else {
            // Add new message
            return [...old, message.data]
          }
        })
        setIsTyping(false)
      }
    }
  )

  // Send message mutation
  const sendMessageMutation = useMutation({
    mutationFn: (content: string) => {
      if (!sessionId) throw new Error('No session selected')
      return apiService.sendMessage(sessionId, { content })
    },
    onMutate: async (content) => {
      // Optimistically add user message
      const userMessage: ChatMessage = {
        id: `temp-${Date.now()}`,
        role: 'user',
        content,
        timestamp: new Date().toISOString(),
      }
      
      queryClient.setQueryData(['messages', sessionId], (old: ChatMessage[] = []) => [
        ...old,
        userMessage,
      ])
      
      setIsTyping(true)
      return { userMessage }
    },
    onSuccess: () => {
      setInput('')
    },
    onError: (error, content, context) => {
      // Remove optimistic user message on error
      if (context?.userMessage) {
        queryClient.setQueryData(['messages', sessionId], (old: ChatMessage[] = []) =>
          old.filter(m => m.id !== context.userMessage.id)
        )
      }
      setIsTyping(false)
      console.error('Failed to send message:', error)
    },
  })

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault()
    if (input.trim() && !sendMessageMutation.isPending && sessionId) {
      sendMessageMutation.mutate(input.trim())
    }
  }

  // Auto-scroll to bottom when new messages arrive
  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' })
  }, [messages])

  // Don't render if no session is selected
  if (!sessionId) {
    return (
      <div className="flex-1 flex items-center justify-center">
        <div className="text-center">
          <Bot size={64} className="mx-auto mb-4 text-gray-300" />
          <h2 className="text-xl font-semibold text-gray-600 mb-2">Welcome to Crush</h2>
          <p className="text-gray-500">Select a chat or create a new one to get started</p>
        </div>
      </div>
    )
  }

  return (
    <div className="flex-1 flex flex-col h-full">
      {/* Header */}
      <div className="bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
        <h2 className="font-semibold text-gray-900">Chat</h2>
        <div className="flex items-center gap-2">
          <div className={clsx(
            'w-2 h-2 rounded-full',
            isConnected ? 'bg-green-500' : 
            connectionState === WebSocket.CONNECTING ? 'bg-yellow-500' : 'bg-red-500'
          )} />
          <span className="text-sm text-gray-500">
            {isConnected ? 'Connected' : 
             connectionState === WebSocket.CONNECTING ? 'Connecting...' : 'Disconnected'}
          </span>
        </div>
      </div>

      {/* Messages */}
      <div className="flex-1 overflow-y-auto scrollbar-thin bg-gray-50">
        {isLoading ? (
          <div className="flex items-center justify-center h-full">
            <Loader2 className="animate-spin" size={32} />
          </div>
        ) : messages.length === 0 ? (
          <div className="flex items-center justify-center h-full">
            <div className="text-center">
              <Bot size={48} className="mx-auto mb-4 text-gray-300" />
              <p className="text-gray-500">No messages yet. Start a conversation!</p>
            </div>
          </div>
        ) : (
          <div className="p-6 space-y-6">
            {messages.map((message) => (
              <div
                key={message.id}
                className={clsx(
                  'flex gap-4',
                  message.role === 'user' ? 'justify-end' : 'justify-start'
                )}
              >
                {message.role === 'assistant' && (
                  <div className="flex-shrink-0 w-8 h-8 bg-primary-600 rounded-full flex items-center justify-center">
                    <Bot size={16} className="text-white" />
                  </div>
                )}
                
                <div
                  className={clsx(
                    'max-w-2xl px-4 py-3 rounded-lg',
                    message.role === 'user'
                      ? 'bg-primary-600 text-white ml-12'
                      : 'bg-white border border-gray-200 mr-12'
                  )}
                >
                  <div className="whitespace-pre-wrap break-words">
                    {message.content}
                  </div>
                  <div className={clsx(
                    'text-xs mt-2',
                    message.role === 'user' ? 'text-primary-100' : 'text-gray-500'
                  )}>
                    {new Date(message.timestamp).toLocaleTimeString()}
                  </div>
                </div>
                
                {message.role === 'user' && (
                  <div className="flex-shrink-0 w-8 h-8 bg-gray-600 rounded-full flex items-center justify-center">
                    <User size={16} className="text-white" />
                  </div>
                )}
              </div>
            ))}
            
            {isTyping && (
              <div className="flex gap-4 justify-start">
                <div className="flex-shrink-0 w-8 h-8 bg-primary-600 rounded-full flex items-center justify-center">
                  <Bot size={16} className="text-white" />
                </div>
                <div className="max-w-2xl px-4 py-3 rounded-lg bg-white border border-gray-200 mr-12">
                  <div className="flex gap-1">
                    <div className="w-2 h-2 bg-gray-400 rounded-full animate-pulse"></div>
                    <div className="w-2 h-2 bg-gray-400 rounded-full animate-pulse" style={{ animationDelay: '0.2s' }}></div>
                    <div className="w-2 h-2 bg-gray-400 rounded-full animate-pulse" style={{ animationDelay: '0.4s' }}></div>
                  </div>
                </div>
              </div>
            )}
            
            <div ref={messagesEndRef} />
          </div>
        )}
      </div>

      {/* Input */}
      <div className="bg-white border-t border-gray-200 p-4">
        <form onSubmit={handleSubmit} className="flex gap-3">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder="Type your message..."
            className="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
            disabled={sendMessageMutation.isPending || !isConnected}
          />
          <button
            type="submit"
            disabled={!input.trim() || sendMessageMutation.isPending || !isConnected}
            className="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
          >
            {sendMessageMutation.isPending ? (
              <Loader2 size={16} className="animate-spin" />
            ) : (
              <Send size={16} />
            )}
          </button>
        </form>
      </div>
    </div>
  )
}