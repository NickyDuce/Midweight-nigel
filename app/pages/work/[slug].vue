<script setup lang="ts">
import {computed} from 'vue'

const route = useRoute()
const slug = computed(() => String(route.params.slug))
</script>

<template>
  <!-- Keyed on the slug so moving between projects loads the new project from its top. -->
  <ProjectCollection :key="slug" :slug="slug" />
</template>
