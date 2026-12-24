<script setup lang="ts">
// The footer on every page: the copyright on the left, the name in the serif face and the year on the right. On Contact
// the email link takes the name's place, as in the Figma frames.
defineProps<{copyright: string; name: string; email?: string}>()
</script>

<template>
  <footer class="shell-footer">
    <p class="shell-footer__copy">{{ copyright }}</p>
    <p v-if="email" class="shell-footer__email">
      <span>Email</span>
      <a :href="`mailto:${email}`">{{ email }}</a>
    </p>
    <div v-else class="shell-footer__brand">
      <p class="shell-footer__name">{{ name }}</p>
      <p class="shell-footer__year">©2026</p>
    </div>
  </footer>
</template>
