import { writable } from 'svelte/store'
import type { ChatMessage } from '../types'
import { apiService } from '../services/api'

export const messages = writable<ChatMessage[]>([])
export const isLoadingMessages = writable(false)

export const messageStore = {
  subscribe: messages.subscribe,
  
  async loadMessages(sessionId: string) {
    isLoadingMessages.set(true)
    try {
      const messageList = await apiService.getMessages(sessionId)
      messages.set(messageList)
    } catch (error) {
      console.error('Failed to load messages:', error)
    } finally {
      isLoadingMessages.set(false)
    }
  },

  async sendMessage(sessionId: string, content: string) {
    try {
      await apiService.sendMessage(sessionId, { content })
    } catch (error) {
      console.error('Failed to send message:', error)
      throw error
    }
  },

  addMessage(message: ChatMessage) {
    messages.update(list => [...list, message])
  },

  clear() {
    messages.set([])
  }
}