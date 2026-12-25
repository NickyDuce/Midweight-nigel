<script setup lang="ts">
import type {fallback} from '../data/fallback'
import {useConnectLinks} from '../composables/useConnectLinks'
import {DESKTOP_GEOMETRY, type DockGeometry} from '../scripts/dock-goo'

// Lets Connect: Instagram, Email (copies the address) and Connect (the contact page), down from the toggle. The desktop shell and the
// mobile shell both render it, each with its own media query and geometry.
const props = withDefaults(
  defineProps<{
    settings: Pick<typeof fallback.settings, 'email' | 'instagramHandle'>
    media: string
    geometry?: DockGeometry
    bridge?: boolean
  }>(),
  {geometry: () => DESKTOP_GEOMETRY, bridge: true},
)

const {instagramUrl, copied, copyEmail} = useConnectLinks(() => props.settings)

// The three items, top to bottom. Their widths come from their content, as the core bar's pills do.
const items = [{}, {}, {}]
</script>

<template>
  <DockMenu name="connect" label="Lets Connect" direction="down" :items="items" follow :media="media" :geometry="geometry" :bridge="bridge">
    <template #item="{index}">
      <a v-if="index === 0" class="dock__link" :href="instagramUrl" target="_blank" rel="noopener">Instagram</a>
      <button v-else-if="index === 1" type="button" class="dock__link" @click="copyEmail">
        <!-- Both words share one cell, so the pill keeps the width of the longer one. -->
        <span class="dock__stack">
          <span :class="{'is-hidden': copied}">Email</span>
          <span :class="{'is-hidden': !copied}">Copied</span>
        </span>
      </button>
      <NuxtLink v-else class="dock__link" to="/contact">Connect</NuxtLink>
    </template>
  </DockMenu>
</template>
