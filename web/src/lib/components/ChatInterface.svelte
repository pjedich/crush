<script lang="ts">
  import { onMount, afterUpdate } from 'svelte'
  import { Send, Bot, User, Loader2 } from 'lucide-svelte'
  import { messageStore, messages, isLoadingMessages } from '../stores/messages'
  import { websocketService, isConnected, connectionStatus } from '../stores/websocket'
  import { currentSessionId } from '../stores/sessions'
  import type { ChatMessage } from '../types'
  import clsx from 'clsx'

  export let sessionId: string | null = null

  let input = ''
  let isTyping = false
  let isSending = false
  let messagesContainer: HTMLDivElement

  $: if (sessionId && sessionId !== $currentSessionId) {
    currentSessionId.set(sessionId)
    loadMessages()
    connectWebSocket()
  }

  onMount(() => {
    if (sessionId) {
      loadMessages()
      connectWebSocket()
    }
  })

  afterUpdate(() => {
    scrollToBottom()
  })

  async function loadMessages() {
    if (!sessionId) return
    await messageStore.loadMessages(sessionId)
  }

  function connectWebSocket() {
    websocketService.connect(sessionId || undefined)
  }

  async function handleSubmit(e: Event) {
    e.preventDefault()
    if (!input.trim() || isSending || !sessionId || !$isConnected) return

    const content = input.trim()
    input = ''
    isSending = true
    isTyping = true

    // Optimistically add user message
    const userMessage: ChatMessage = {
      id: `temp-${Date.now()}`,
      role: 'user',
      content,
      timestamp: new Date().toISOString(),
    }
    
    messageStore.addMessage(userMessage)

    try {
      await messageStore.sendMessage(sessionId, content)
    } catch (error) {
      console.error('Failed to send message:', error)
      // Remove optimistic message on error
      messages.update(msgs => msgs.filter(m => m.id !== userMessage.id))
      isTyping = false
    } finally {
      isSending = false
    }
  }

  function scrollToBottom() {
    if (messagesContainer) {
      messagesContainer.scrollTop = messagesContainer.scrollHeight
    }
  }

  function getConnectionStatusColor(status: string) {
    switch (status) {
      case 'connected': return 'bg-green-500'
      case 'connecting': return 'bg-yellow-500'
      default: return 'bg-red-500'
    }
  }

  function getConnectionStatusText(status: string) {
    switch (status) {
      case 'connected': return 'Connected'
      case 'connecting': return 'Connecting...'
      default: return 'Disconnected'
    }
  }
</script>

{#if !sessionId}
  <div class="flex-1 flex items-center justify-center">
    <div class="text-center">
      <Bot size={64} class="mx-auto mb-4 text-gray-300" />
      <h2 class="text-xl font-semibold text-gray-600 mb-2">Welcome to Crush</h2>
      <p class="text-gray-500">Select a chat or create a new one to get started</p>
    </div>
  </div>
{:else}
  <div class="flex-1 flex flex-col h-full">
    <!-- Header -->
    <div class="bg-white border-b border-gray-200 px-6 py-4 flex items-center justify-between">
      <h2 class="font-semibold text-gray-900">Chat</h2>
      <div class="flex items-center gap-2">
        <div class={clsx('w-2 h-2 rounded-full', getConnectionStatusColor($connectionStatus))} />
        <span class="text-sm text-gray-500">
          {getConnectionStatusText($connectionStatus)}
        </span>
      </div>
    </div>

    <!-- Messages -->
    <div bind:this={messagesContainer} class="flex-1 overflow-y-auto scrollbar-thin bg-gray-50">
      {#if $isLoadingMessages}
        <div class="flex items-center justify-center h-full">
          <Loader2 class="animate-spin" size={32} />
        </div>
      {:else if $messages.length === 0}
        <div class="flex items-center justify-center h-full">
          <div class="text-center">
            <Bot size={48} class="mx-auto mb-4 text-gray-300" />
            <p class="text-gray-500">No messages yet. Start a conversation!</p>
          </div>
        </div>
      {:else}
        <div class="p-6 space-y-6">
          {#each $messages as message (message.id)}
            <div class={clsx('flex gap-4', message.role === 'user' ? 'justify-end' : 'justify-start')}>
              {#if message.role === 'assistant'}
                <div class="flex-shrink-0 w-8 h-8 bg-primary-600 rounded-full flex items-center justify-center">
                  <Bot size={16} class="text-white" />
                </div>
              {/if}
              
              <div class={clsx(
                'max-w-2xl px-4 py-3 rounded-lg',
                message.role === 'user'
                  ? 'bg-primary-600 text-white ml-12'
                  : 'bg-white border border-gray-200 mr-12'
              )}>
                <div class="whitespace-pre-wrap break-words">
                  {message.content}
                </div>
                <div class={clsx(
                  'text-xs mt-2',
                  message.role === 'user' ? 'text-primary-100' : 'text-gray-500'
                )}>
                  {new Date(message.timestamp).toLocaleTimeString()}
                </div>
              </div>
              
              {#if message.role === 'user'}
                <div class="flex-shrink-0 w-8 h-8 bg-gray-600 rounded-full flex items-center justify-center">
                  <User size={16} class="text-white" />
                </div>
              {/if}
            </div>
          {/each}
          
          {#if isTyping}
            <div class="flex gap-4 justify-start">
              <div class="flex-shrink-0 w-8 h-8 bg-primary-600 rounded-full flex items-center justify-center">
                <Bot size={16} class="text-white" />
              </div>
              <div class="max-w-2xl px-4 py-3 rounded-lg bg-white border border-gray-200 mr-12">
                <div class="flex gap-1">
                  <div class="w-2 h-2 bg-gray-400 rounded-full animate-pulse"></div>
                  <div class="w-2 h-2 bg-gray-400 rounded-full animate-pulse" style="animation-delay: 0.2s"></div>
                  <div class="w-2 h-2 bg-gray-400 rounded-full animate-pulse" style="animation-delay: 0.4s"></div>
                </div>
              </div>
            </div>
          {/if}
        </div>
      {/if}
    </div>

    <!-- Input -->
    <div class="bg-white border-t border-gray-200 p-4">
      <form on:submit={handleSubmit} class="flex gap-3">
        <input
          type="text"
          bind:value={input}
          placeholder="Type your message..."
          class="flex-1 px-4 py-2 border border-gray-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500 focus:border-transparent"
          disabled={isSending || !$isConnected}
        />
        <button
          type="submit"
          disabled={!input.trim() || isSending || !$isConnected}
          class="px-4 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed flex items-center gap-2"
        >
          {#if isSending}
            <Loader2 size={16} class="animate-spin" />
          {:else}
            <Send size={16} />
          {/if}
        </button>
      </form>
    </div>
  </div>
{/if}