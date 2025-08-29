<script lang="ts">
  import Sidebar from './Sidebar.svelte'
  import ChatInterface from './ChatInterface.svelte'
  import { currentSessionId } from '../stores/sessions'
</script>

<div class="flex h-screen bg-gray-100">
  <Sidebar />
  <ChatInterface sessionId={$currentSessionId} />
</div>