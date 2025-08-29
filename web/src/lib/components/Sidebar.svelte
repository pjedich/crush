<script lang="ts">
  import { onMount } from 'svelte'
  import { Plus, MessageSquare, Trash2, Settings } from 'lucide-svelte'
  import { sessionStore, sessions, isLoading, currentSessionId } from '../stores/sessions'
  import clsx from 'clsx'

  let isCreating = false

  onMount(() => {
    sessionStore.loadSessions()
  })

  async function handleNewChat() {
    if (isCreating) return
    
    isCreating = true
    try {
      const title = `New Chat ${new Date().toLocaleTimeString()}`
      console.log('Creating new session with title:', title)
      const newSession = await sessionStore.createSession(title)
      currentSessionId.set(newSession.id)
      // Navigate to new session
      window.history.pushState({}, '', `/chat/${newSession.id}`)
    } catch (error) {
      console.error('Failed to create session:', error)
    } finally {
      isCreating = false
    }
  }

  async function handleDeleteSession(e: Event, id: string) {
    e.stopPropagation()
    if (confirm('Are you sure you want to delete this chat?')) {
      try {
        await sessionStore.deleteSession(id)
        if ($currentSessionId === id) {
          currentSessionId.set(null)
          window.history.pushState({}, '', '/')
        }
      } catch (error) {
        console.error('Failed to delete session:', error)
      }
    }
  }

  function navigateToSession(sessionId: string) {
    currentSessionId.set(sessionId)
    window.history.pushState({}, '', `/chat/${sessionId}`)
  }
</script>

<div class="w-64 bg-white border-r border-gray-200 flex flex-col">
  <!-- Header -->
  <div class="p-4 border-b border-gray-200">
    <div class="flex items-center gap-2 mb-4">
      <div class="w-8 h-8 bg-primary-600 rounded-lg flex items-center justify-center">
        <span class="text-white font-bold text-sm">C</span>
      </div>
      <h1 class="font-semibold text-gray-900">Crush</h1>
    </div>
    
    <button
      on:click={handleNewChat}
      disabled={isCreating}
      class="w-full flex items-center gap-2 px-3 py-2 bg-primary-600 text-white rounded-lg hover:bg-primary-700 disabled:opacity-50 disabled:cursor-not-allowed"
    >
      <Plus size={16} />
      {isCreating ? 'Creating...' : 'New Chat'}
    </button>
  </div>

  <!-- Sessions List -->
  <div class="flex-1 overflow-y-auto scrollbar-thin">
    {#if $isLoading}
      <div class="p-4">
        <div class="animate-pulse space-y-2">
          {#each Array(3) as _, i}
            <div class="h-12 bg-gray-200 rounded"></div>
          {/each}
        </div>
      </div>
    {:else if $sessions.length === 0}
      <div class="p-4 text-center text-gray-500">
        <MessageSquare size={24} class="mx-auto mb-2 opacity-50" />
        <p class="text-sm">No chats yet</p>
      </div>
    {:else}
      <div class="p-2">
        {#each $sessions as session (session.id)}
          <div
            class={clsx(
              'group flex items-center gap-3 p-3 mb-2 rounded-lg cursor-pointer hover:bg-gray-50 transition-colors',
              $currentSessionId === session.id && 'bg-primary-50 border border-primary-200'
            )}
            on:click={() => navigateToSession(session.id)}
            role="button"
            tabindex="0"
            on:keydown={(e) => e.key === 'Enter' && navigateToSession(session.id)}
          >
            <MessageSquare 
              size={16} 
              class={clsx(
                'flex-shrink-0',
                $currentSessionId === session.id ? 'text-primary-600' : 'text-gray-400'
              )}
            />
            <div class="flex-1 min-w-0">
              <p class={clsx(
                'text-sm font-medium truncate',
                $currentSessionId === session.id ? 'text-primary-900' : 'text-gray-900'
              )}>
                {session.title}
              </p>
              <p class="text-xs text-gray-500">
                {session.messageCount} messages
              </p>
            </div>
            <button
              on:click={(e) => handleDeleteSession(e, session.id)}
              class="opacity-0 group-hover:opacity-100 p-1 text-gray-400 hover:text-red-600 transition-all"
            >
              <Trash2 size={14} />
            </button>
          </div>
        {/each}
      </div>
    {/if}
  </div>

  <!-- Footer -->
  <div class="p-4 border-t border-gray-200">
    <button class="flex items-center gap-2 w-full p-2 text-sm text-gray-600 hover:text-gray-900 hover:bg-gray-50 rounded-lg transition-colors">
      <Settings size={16} />
      Settings
    </button>
  </div>
</div>