<script lang="ts">
  import { onMount } from 'svelte'
  import Layout from './lib/components/Layout.svelte'
  import { currentSessionId } from './lib/stores/sessions'

  onMount(() => {
    // Handle initial routing
    const path = window.location.pathname
    const chatMatch = path.match(/^\/chat\/(.+)$/)
    
    if (chatMatch) {
      currentSessionId.set(chatMatch[1])
    }

    // Handle browser navigation
    window.addEventListener('popstate', () => {
      const path = window.location.pathname
      const chatMatch = path.match(/^\/chat\/(.+)$/)
      
      if (chatMatch) {
        currentSessionId.set(chatMatch[1])
      } else {
        currentSessionId.set(null)
      }
    })
  })
</script>

<main>
  <Layout />
</main>

<style>
  :global(html, body) {
    height: 100%;
    margin: 0;
    padding: 0;
  }
  
  main {
    height: 100vh;
  }
</style>