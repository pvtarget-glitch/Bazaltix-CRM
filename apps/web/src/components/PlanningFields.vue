<script setup lang="ts">
import {useI18n} from 'vue-i18n'
const {t}=useI18n()
const start=defineModel<string>('start',{required:true})
const duration=defineModel<number>('duration',{required:true})
</script>
<template>
  <div class="time-fields">
    <label>{{t('crm.start')}}<input type="datetime-local" v-model="start"></label>
    <template v-if="start">
      <label>{{t('crm.minutes')}}<input type="number" min="15" max="480" required v-model.number="duration"></label>
      <button type="button" @click="start=''">{{t('crm.clearTime')}}</button>
    </template>
  </div>
</template>
<style scoped>
.time-fields{margin:14px 0;display:grid;gap:12px;grid-template-columns:minmax(0,1fr);font-size:14px;color-scheme:dark}
input{margin-top:6px;display:block;width:100%;min-width:0;padding:10px;font:inherit;color:inherit;background:var(--bg);border:1px solid #383849;border-radius:9px}
button{color:#c4b5fd;background:none;border:0;text-align:left;cursor:pointer;font:inherit}
</style>
