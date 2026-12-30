<script setup lang="ts">
const paths = {
  integrations:'M8 3v5m8-5v5M5 8h14v3a7 7 0 0 1-14 0zM12 18v4',
  back:'M20 12H4m7-7-7 7 7 7',
  orders:'M3 4h18v16H3z M9 4v16 M15 4v16',
  calendar:'M4 5h16v16H4z M8 3v4 M16 3v4 M4 10h16 M8 14h2 M14 14h2 M8 17h2',
  inbox:'M5 10a7 7 0 0 1 14 0v5l2 3H3l2-3z M10 21h4',
  stock:'M3 7l9-5 9 5v10l-9 5-9-5z M3 7l9 5 9-5 M12 12v10 M8 4l9 5',
  finance:'M3 6h17v14H3V6l14-4v4 M21 11h-7v5h7z',
  reports:'M4 3v17h17 M9 15v-5 M14 15V4 M19 15V8',
  team:'M11 8a3 3 0 1 1-6 0 3 3 0 1 1 6 0 M2 20v-2a6 5 0 0 1 12 0v2 M16 5a3 3 0 0 1 0 6 M17 14q5 0 5 6',
  dashboard:'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18 M12 7v5l4 2',
  bookings:'M8 5H5v16h14V5h-3 M8 3h8v4H8z M8 14l3 3 5-6',
  clients:'M4 3h16v18H4z M2 8h4 M2 16h4 M15 9a2 2 0 1 1-4 0 2 2 0 1 1 4 0 M9 17a4 4 0 0 1 8 0',
  services:'M3 3h9l10 10-9 9L3 12z M8 7a1 1 0 1 0 0 2 1 1 0 1 0 0-2',
  slots:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0 M15 15l6 6 M7 10h6 M10 7v6',
  schedule:'M4 5h16v15H4z M4 10h16 M9 10v10 M13 14h4 M13 17h2',
  bot:'M3 11l18-8-4 18-6-5-3 3v-6z M8 13l9-6-6 9',
  cms:'M3 4h18v16H3z M3 9h18 M9 9v11',
  settings:'M3 6h5m4 0h9M3 12h11m4 0h3M3 18h3m4 0h11 M8 4h4v4H8z M14 10h4v4h-4z M6 16h4v4H6z',
  sun:'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0 M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
  moon:'M20 15a9 9 0 0 1-11-11 9 9 0 1 0 11 11z',
  open:'M6 18 18 6 M7 6h11v11',
  edit:'M4 16L17 3l4 4L8 20l-5 1z M14 6l4 4',
  trash:'M3 6h18 M9 6V3h6v3 M6 6l1 15h10l1-15 M10 10v7m4-7v7',
  success:'M4 12l5 5L20 6',
  warning:'M12 3l10 18H2z M12 10v4m0 3v.2',
  info:'M12 3a9 9 0 1 0 0 18 9 9 0 1 0 0-18 M12 11v5m0-9v.5',
  error:'M6 6l12 12 M6 18 18 6',
  logout:'M10 4H4v16h6 M9 12h12m-5-5 5 5-5 5'
}
defineProps<{name:keyof typeof paths}>()
</script>

<template>
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor"
       stroke-width="1.75" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
    <path :d="paths[name]" />
  </svg>
</template>

<style scoped>
svg { flex:none; vertical-align:middle; }
</style>
