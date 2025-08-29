import { writable } from 'svelte/store'
import type { SessionInfo } from '../types'
import { apiService } from '../services/api'

export const sessions = writable<SessionInfo[]>([])
export const currentSessionId = writable<string | null>(null)
export const isLoading = writable(false)

export const sessionStore = {
  subscribe: sessions.subscribe,
  
  async loadSessions() {
    isLoading.set(true)
    try {
      const sessionList = await apiService.getSessions()
      sessions.set(sessionList)
    } catch (error) {
      console.error('Failed to load sessions:', error)
    } finally {
      isLoading.set(false)
    }
  },

  async createSession(title: string) {
    try {
      const newSession = await apiService.createSession({ title })
      sessions.update(list => [newSession, ...list])
      return newSession
    } catch (error) {
      console.error('Failed to create session:', error)
      throw error
    }
  },

  async deleteSession(sessionId: string) {
    try {
      await apiService.deleteSession(sessionId)
      sessions.update(list => list.filter(s => s.id !== sessionId))
    } catch (error) {
      console.error('Failed to delete session:', error)
      throw error
    }
  }
}