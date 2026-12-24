<template>
  <el-button v-if="url && filename" tag="a" :href="url" :download="filename">
    <slot></slot>
  </el-button>
  <el-button v-else disabled><slot></slot></el-button>
</template>

<script setup lang="ts">
import { useObjectUrl } from '@vueuse/core'

const props = defineProps<{ data?: object; filename?: string }>()

// 保留链接直到结果变更或组件卸载，避免浏览器接管下载前就回收 URL。
const url = useObjectUrl(() =>
  props.data
    ? new Blob([JSON.stringify(props.data, null, 2)], { type: 'application/json' })
    : undefined
)
</script>
