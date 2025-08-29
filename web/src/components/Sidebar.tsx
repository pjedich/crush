import React, { useState } from 'react'
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useParams } from 'react-router-dom'
import { Plus, MessageSquare, Trash2, Settings } from 'lucide-react'
import { apiService } from '../services/api'
import { SessionInfo } from '../types'
import clsx from 'clsx'

export function Sidebar() {
  const navigate = useNavigate()
  const { sessionId } = useParams()
  const queryClient = useQueryClient()
  const [isCreating, setIsCreating] = useState(false)

  const { data: sessions = [], isLoading } = useQuery({
    queryKey: ['sessions'],
    queryFn: apiService.getSessions,
  })

  const createSessionMutation = useMutation({
    mutationFn: apiService.createSession,
    onSuccess: (newSession) => {
      queryClient.setQueryData(['sessions'], (old: SessionInfo[] = []) => [
        newSession,
        ...old,
      ])
      navigate(`/chat/${newSession.id}`)
      setIsCreating(false)
    },
    onError: (error) => {
      console.error('Failed to create session:', error)
      setIsCreating(false)
    },
  })

  const deleteSessionMutation = useMutation({
    mutationFn: apiService.deleteSession,
    onSuccess: (_, deletedSessionId) => {
      queryClient.setQueryData(['sessions'], (old: SessionInfo[] = []) =>
        old.filter((s) => s.id !== deletedSessionId)
      )
      if (sessionId === deletedSessionId) {
        navigate('/')
      }
    },
  })

  const handleNewChat = () => {
    const title = `New Chat ${new Date().toLocaleTimeString()}`
    console.log('Creating new session with title:', title)
    createSessionMutation.mutate({ title })
    setIsCreating(true)
  }

  const handleDeleteSession = (e: React.MouseEvent, id: string) => {
    e.stopPropagation()
    if (confirm('Are you sure you want to delete this chat?')) {
      deleteSessionMutation.mutate(id)
    }
  }

  return (
    <div className="w-64 bg-white border-r border-gray-200 flex flex-col">
      {/* Header */}
      <div className="p-4 border-b border-gray-200">
        <div className="flex items-center gap-2 mb-4">
          <div className="w-8 h-8 bg-primary-600 rounded-lg flex items-center justify-center">
            <span className="text-white font-bold text-sm">C</span>
          </div>
          <h1 className="font-semibold text-gray-900">Crush</h1>
        </div>
        
        <button
          onClick={handleNewChat}
          disabled={isCreating || createSessionMutation.isPending}
          className="w-full flex items-center gap-2 px-3 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          <Plus size={16} />
          {isCreating ? 'Creating...' : 'New Chat'}
        </button>
      </div>

      {/* Sessions List */}
      <div className="flex-1 overflow-y-auto scrollbar-thin">
        {isLoading ? (
          <div className="p-4">
            <div className="animate-pulse space-y-2">
              {[...Array(3)].map((_, i) => (
                <div key={i} className="h-12 bg-gray-200 rounded"></div>
              ))}
            </div>
          </div>
        ) : sessions.length === 0 ? (
          <div className="p-4 text-center text-gray-500">
            <MessageSquare size={24} className="mx-auto mb-2 opacity-50" />
            <p className="text-sm">No chats yet</p>
          </div>
        ) : (
          <div className="p-2">
            {sessions.map((session) => (
              <div
                key={session.id}
                onClick={() => navigate(`/chat/${session.id}`)}
                className={clsx(
                  'group flex items-center gap-3 p-3 mb-2 rounded-lg cursor-pointer hover:bg-gray-50 transition-colors',
                  sessionId === session.id && 'bg-primary-50 border border-primary-200'
                )}
              >
                <MessageSquare 
                  size={16} 
                  className={clsx(
                    'flex-shrink-0',
                    sessionId === session.id ? 'text-primary-600' : 'text-gray-400'
                  )}
                />
                <div className="flex-1 min-w-0">
                  <p className={clsx(
                    'text-sm font-medium truncate',
                    sessionId === session.id ? 'text-primary-900' : 'text-gray-900'
                  )}>
                    {session.title}
                  </p>
                  <p className="text-xs text-gray-500">
                    {session.messageCount} messages
                  </p>
                </div>
                <button
                  onClick={(e) => handleDeleteSession(e, session.id)}
                  className="opacity-0 group-hover:opacity-100 p-1 text-gray-400 hover:text-red-600 transition-all"
                  disabled={deleteSessionMutation.isPending}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Footer */}
      <div className="p-4 border-t border-gray-200">
        <button className="flex items-center gap-2 w-full p-2 text-sm text-gray-600 hover:text-gray-900 hover:bg-gray-50 rounded-lg transition-colors">
          <Settings size={16} />
          Settings
        </button>
      </div>
    </div>
  )
}