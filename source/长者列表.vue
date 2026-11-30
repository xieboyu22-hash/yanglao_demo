<!--
  ============================================================
  📋 页面名称：相册管理 — 长者列表页（L1）
  📦 对应组件：ListPage（@/components/框架容器/ListPage.vue）+ DsFilter
  🎯 业务依据：相册管理PRD V1.3 §4.2.2 长者列表页
     - 跨长者索引与待办总览（筛选 + 待分拣角标 + 快捷入口）
     - 排序：待分拣数倒序 → 最近上传时间倒序
     - 行内【每日相册】【退租精选】入口常驻（不按在住状态显隐）
     - 点击行进 L2 默认照片池 Tab；快捷入口直达对应 Tab
  ============================================================
-->
<template>
  <div class="album-list-page">
    <ListPage
      :config="listConfig"
      :raw-data="filteredData"
      :loading="loading"
      @search="handleSearch"
      @reset="handleReset"
      @row-click="handleRowClick"
    >
      <template #filter>
        <DsFilter
          :items="filterItems"
          v-model:filters="filters"
          :items-per-row="4"
          @search="handleSearch"
          @reset="handleReset"
        >
          <!-- DsFilter #actions 插槽会替换默认按钮，需自带查询/重置 -->
          <template #actions>
            <el-checkbox v-model="onlyPending" @change="handleSearch">仅看待分拣</el-checkbox>
            <el-button type="primary" @click="handleSearch">查询</el-button>
            <el-button @click="handleReset">重置</el-button>
          </template>
        </DsFilter>
      </template>
    </ListPage>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, h } from 'vue'
import { useRouter } from 'vue-router'
import ListPage from '@/components/框架容器/ListPage.vue'
import DsFilter from '@/components/通用组件/DsFilter.vue'
import StatusTag from '@/components/通用组件/StatusTag.vue'
import type { ListPageConfig, ColumnConfig, ActionConfig } from '@/components/框架容器/ListPage.vue'
import type { DsFilterItem } from '@/components/通用组件/DsFilter.vue'
import { elders, photoStore, DAILY_VISIBLE_LIMIT, type ElderInfo } from './mock'

const router = useRouter()
const loading = ref(false)

// ==================== 行数据（基础信息 + 照片统计派生） ====================
interface ElderRow extends ElderInfo {
  pendingCount: number
  visibleCount: number
  lastUploadTime: string
}

/** 从 photoStore 派生长者相册统计（L2 操作后响应式刷新） */
const getElderStats = (elderId: number) => {
  const photos = (photoStore[elderId] || []).filter(p => !p.deleted)
  return {
    pendingCount: photos.filter(p => !p.cVisible && !p.featured).length,
    visibleCount: photos.filter(p => p.cVisible).length,
    lastUploadTime: photos.map(p => p.uploadTime).sort().pop() || '',
  }
}

const elderRows = computed<ElderRow[]>(() =>
  elders.map(e => ({ ...e, ...getElderStats(e.id) }))
)

// ==================== 筛选 ====================
const filterItems: DsFilterItem[] = [
  {
    key: 'building', label: '楼栋/区域', component: 'select', placeholder: '全部',
    options: [
      { label: '1栋', value: '1栋' },
      { label: '2栋', value: '2栋' },
      { label: '3栋', value: '3栋' },
    ],
  },
  { key: 'keyword', label: '关键词', component: 'input', placeholder: '长者姓名 / 房间号' },
]

const filters = ref<Record<string, any>>({})
const onlyPending = ref(true)   // PRD §4.2.2：仅看待分拣 默认勾选

const filteredData = computed<ElderRow[]>(() => {
  const keyword = String(filters.value.keyword || '').trim()
  const building = filters.value.building
  return elderRows.value
    .filter(row => !building || row.building === building)
    .filter(row => !keyword || row.name.includes(keyword) || row.roomNo.includes(keyword))
    .filter(row => !onlyPending.value || row.pendingCount > 0)
    // 默认排序：待分拣数倒序 → 最近上传时间倒序（PRD §4.2.2 排序规则）
    .sort((a, b) => b.pendingCount - a.pendingCount || b.lastUploadTime.localeCompare(a.lastUploadTime))
})

const handleSearch = () => { /* DsFilter v-model 响应式驱动 computed，无需额外动作 */ }
const handleReset = () => {
  filters.value = {}
  onlyPending.value = false
}

// ==================== 跳转 ====================
const goAlbum = (row: ElderRow, tab: 'daily' | 'featured') => {
  router.push({ path: `/album/detail/${row.id}`, query: { tab } })
}
const handleRowClick = (row: ElderRow) => {
  router.push(`/album/detail/${row.id}`)   // 默认照片池 Tab
}

// ==================== 列定义 ====================
const columns: ColumnConfig<ElderRow>[] = [
  {
    prop: 'name', label: '长者信息', minWidth: 180, type: 'custom',
    render: (row) => h('div', { class: 'album-elder-cell' }, [
      h('span', { class: 'album-elder-cell__avatar' }, row.name.charAt(0)),
      h('div', { class: 'album-elder-cell__info' }, [
        h('div', { class: 'album-elder-cell__name' }, row.name),
        h('div', { class: 'album-elder-cell__room' }, `${row.building}-${row.roomNo}`),
      ]),
    ]),
  },
  {
    prop: 'livingStatus', label: '在住状态', minWidth: 100, type: 'custom',
    render: (row) => h(StatusTag, {
      status: row.livingStatus === 'living' ? 'approved' : 'revoked',
      variant: 'dot',
      text: row.livingStatus === 'living' ? '在住' : '已退租',
    }),
  },
  {
    prop: 'pendingCount', label: '待分拣照片', minWidth: 110, type: 'custom', sortable: 'custom',
    render: (row) => row.pendingCount > 0
      ? h('span', { class: 'album-pending-badge' }, row.pendingCount > 99 ? '99+' : String(row.pendingCount))
      : h('span', { class: 'album-cell-empty' }, '-'),
  },
  {
    prop: 'visibleCount', label: '今日C端可见', minWidth: 110,
    formatter: (row) => row.livingStatus === 'living' ? `${row.visibleCount}/${DAILY_VISIBLE_LIMIT}` : '-',
  },
  {
    prop: 'lastUploadTime', label: '最近上传', minWidth: 150, className: 'tabular-num',
    formatter: (row) => row.lastUploadTime || '-',
  },
]

const actions: ActionConfig<ElderRow>[] = [
  { key: 'daily', label: '每日相册', handler: (row) => goAlbum(row, 'daily') },
  { key: 'featured', label: '退租精选', handler: (row) => goAlbum(row, 'featured') },
]

const listConfig: ListPageConfig = {
  title: '长者列表',
  rowKey: 'id',
  columns,
  actions,
  actionMinWidth: 150,
}
</script>

<!-- 表格单元格自定义渲染类（VNode 不携带 scoped data-v，需非 scoped 样式，类名加页面前缀防污染） -->
<style lang="scss">
@use '@/assets/css/variables.scss' as *;

.album-list-page {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;
}

/* 长者信息单元格：头像 + 姓名 + 房间号 */
.album-elder-cell {
  display: flex;
  align-items: center;
  gap: $maia-gap-xs;

  &__avatar {
    width: 32px;
    height: 32px;
    border-radius: 50%;
    background: $maia-color-brand;
    color: $maia-color-bg-card;
    font-size: $maia-font-size-base;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }

  &__name {
    font-size: $maia-font-size-base;
    color: $maia-color-text-primary;
    line-height: 20px;
  }

  &__room {
    font-size: $maia-font-size-xs;
    color: $maia-color-text-label;
    line-height: 16px;
  }
}

/* 待分拣角标（PRD：>99 显示 99+，为 0 不显示） */
.album-pending-badge {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  min-width: 20px;
  height: 20px;
  padding: 0 6px;
  border-radius: 10px;
  background: $maia-color-warning;
  color: $maia-color-bg-card;
  font-size: $maia-font-size-xs;
  font-family: $maia-font-family-amount;
}

.album-cell-empty {
  color: $maia-color-text-disabled;
}
</style>
