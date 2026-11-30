<!--
  ============================================================
  📋 页面名称：相册管理 — 长者相册页（L2）
  📦 对应组件：PageCard + PanelTabs(line) + DsFilter + MaiaNotice + useMaiaConfirm
  🎯 业务依据：相册管理PRD V1.3 §4.2.3 ~ §4.2.10
     - 三 Tab：照片池(默认) / 每日相册 / 退租精选
     - 分拣：标记 C 端可见(20张上限 FIFO 替换确认) / 标记精选(可叠加)
     - 删除：二次确认，逻辑删除不可恢复
     - 每日相册：达上限提示条；退租精选：在住期间未退租提示
  ============================================================
-->
<template>
  <div class="elder-album-page">
    <PageCard scroll-mode="inner" :body-padding="false">
      <!-- ============ 顶部信息区（PRD §4.2.3） ============ -->
      <template #header>
        <div class="album-header">
          <div class="album-header__back" @click="goBack">
            <el-icon :size="14"><ArrowLeft /></el-icon>
            <span>返回列表</span>
          </div>
          <div class="album-header__main">
            <span class="album-header__avatar">{{ elder?.name.charAt(0) }}</span>
            <div class="album-header__info">
              <div class="album-header__name-row">
                <span class="album-header__name">{{ elder?.name }}</span>
                <StatusTag
                  :status="elder?.livingStatus === 'living' ? 'approved' : 'revoked'"
                  :text="elder?.livingStatus === 'living' ? '在住' : '已退租'"
                />
              </div>
              <div class="album-header__sub">{{ elder?.building }}-{{ elder?.roomNo }}</div>
            </div>
            <div class="album-header__stats">
              <div class="stat-item">
                <span class="stat-item__num">{{ poolCount }}</span>
                <span class="stat-item__label">照片池</span>
              </div>
              <div class="stat-item">
                <span class="stat-item__num">
                  {{ visibleCount }}<span class="stat-item__limit">/{{ DAILY_VISIBLE_LIMIT }}</span>
                </span>
                <span class="stat-item__label">今日C端可见</span>
              </div>
              <div class="stat-item">
                <span class="stat-item__num">{{ featuredCount }}</span>
                <span class="stat-item__label">退租精选</span>
              </div>
            </div>
          </div>
        </div>
      </template>

      <!-- ============ 三 Tab 工作区 ============ -->
      <PanelTabs v-model="activeTab" :tabs="tabs" type="line">

        <!-- ===== 照片池 Tab（默认首屏，PRD §4.2.4 / §4.3） ===== -->
        <div v-show="activeTab === 'pool'" class="album-tab">
          <DsFilter
            :items="poolFilterItems"
            v-model:filters="poolFilters"
            :items-per-row="4"
            @search="noop"
            @reset="noop"
            class="album-tab__filter"
          />
          <div class="album-tab__toolbar">
            <span class="album-tab__count">共 {{ poolPhotos.length }} 张照片</span>
            <el-button type="primary" :icon="Upload" @click="uploadVisible = true">上传照片</el-button>
          </div>

          <div v-if="poolPhotos.length" class="photo-grid">
            <div
              v-for="p in poolPhotos" :key="p.id"
              class="photo-card" :class="{ 'is-selected': isSelected(p.id) }"
            >
              <div class="photo-card__thumb" @click="openPreview(p)">
                <img :src="p.url" alt="照片" loading="lazy" />
                <el-checkbox
                  class="photo-card__check"
                  :model-value="isSelected(p.id)"
                  @change="toggleSelect(p.id)"
                  @click.stop
                />
              </div>
              <div class="photo-card__meta">
                <div class="photo-card__tags">
                  <span class="source-tag" :class="`source-tag--${p.source}`">
                    {{ p.source === 'upload' ? '运营上传' : '工单拍照' }}
                  </span>
                  <StatusTag v-if="p.cVisible" status="processing" variant="dot" text="C端可见" />
                  <StatusTag v-if="p.featured" status="approved" variant="dot" text="精选" />
                  <StatusTag v-if="!p.cVisible && !p.featured" status="pending" variant="dot" text="未分拣" />
                </div>
                <div class="photo-card__time">{{ fmt(p.uploadTime) }}</div>
              </div>
            </div>
          </div>
          <el-empty v-else description="暂无照片" :image-size="120">
            <el-button type="primary" :icon="Upload" @click="uploadVisible = true">上传照片</el-button>
          </el-empty>

          <!-- 批量操作栏（勾选后浮现，PRD §4.2.1） -->
          <div v-if="selectedIds.length" class="batch-bar">
            <span class="batch-bar__count">已选 {{ selectedIds.length }} 张</span>
            <div class="batch-bar__actions">
              <el-button type="primary" @click="handleMarkVisible">标记 C 端可见</el-button>
              <el-button @click="handleMarkFeatured">标记精选</el-button>
              <el-button type="danger" plain @click="deletePhotos([...selectedIds])">删除</el-button>
            </div>
          </div>
        </div>

        <!-- ===== 每日相册 Tab（PRD §4.2.5） ===== -->
        <div v-show="activeTab === 'daily'" class="album-tab">
          <MaiaNotice
            v-if="visibleCount >= DAILY_VISIBLE_LIMIT"
            :closable="false"
            class="album-tab__notice"
          >
            已达到 C 端展示上限（{{ visibleCount }}/{{ DAILY_VISIBLE_LIMIT }}），新标记将顶掉最早的照片
          </MaiaNotice>

          <div v-if="dailyPhotos.length" class="photo-grid">
            <div
              v-for="p in dailyPhotos" :key="p.id"
              class="photo-card" :class="{ 'is-selected': isSelected(p.id) }"
            >
              <div class="photo-card__thumb" @click="openPreview(p)">
                <img :src="p.url" alt="照片" loading="lazy" />
                <el-checkbox
                  class="photo-card__check"
                  :model-value="isSelected(p.id)"
                  @change="toggleSelect(p.id)"
                  @click.stop
                />
                <el-icon
                  class="photo-card__star" :class="{ 'is-on': p.featured }"
                  @click.stop="toggleFeatured(p)"
                >
                  <StarFilled v-if="p.featured" /><Star v-else />
                </el-icon>
              </div>
              <div class="photo-card__meta">
                <div class="photo-card__tags">
                  <span class="source-tag" :class="`source-tag--${p.source}`">
                    {{ p.source === 'upload' ? '运营上传' : '工单拍照' }}
                  </span>
                  <StatusTag v-if="p.featured" status="approved" variant="dot" text="精选" />
                </div>
                <div class="photo-card__time">标记可见 {{ fmt(p.markedVisibleAt) }}</div>
                <div class="photo-card__ops">
                  <el-button link type="primary" size="small" @click="cancelVisible([p.id])">取消可见</el-button>
                  <el-button link type="danger" size="small" @click="deletePhotos([p.id])">删除</el-button>
                </div>
              </div>
            </div>
          </div>
          <el-empty v-else description="暂未分拣照片，去照片池标记 C 端可见后在此展示" :image-size="120" />

          <div v-if="selectedIds.length" class="batch-bar">
            <span class="batch-bar__count">已选 {{ selectedIds.length }} 张</span>
            <div class="batch-bar__actions">
              <el-button @click="cancelVisible([...selectedIds])">取消 C 端可见</el-button>
              <el-button type="danger" plain @click="deletePhotos([...selectedIds])">删除</el-button>
            </div>
          </div>
        </div>

        <!-- ===== 退租精选 Tab（PRD §4.2.6 / §4.4） ===== -->
        <div v-show="activeTab === 'featured'" class="album-tab">
          <MaiaNotice
            v-if="elder?.livingStatus === 'living'"
            :closable="false"
            class="album-tab__notice"
          >
            该长者在住期间标记的精选照片，将在退租后向家属永久开放
          </MaiaNotice>

          <div v-if="featuredPhotos.length" class="photo-grid">
            <div
              v-for="p in featuredPhotos" :key="p.id"
              class="photo-card" :class="{ 'is-selected': isSelected(p.id) }"
            >
              <div class="photo-card__thumb" @click="openPreview(p)">
                <img :src="p.url" alt="照片" loading="lazy" />
                <el-checkbox
                  class="photo-card__check"
                  :model-value="isSelected(p.id)"
                  @change="toggleSelect(p.id)"
                  @click.stop
                />
              </div>
              <div class="photo-card__meta">
                <div class="photo-card__tags">
                  <span class="source-tag" :class="`source-tag--${p.source}`">
                    {{ p.source === 'upload' ? '运营上传' : '工单拍照' }}
                  </span>
                  <StatusTag v-if="p.cVisible" status="processing" variant="dot" text="C端可见" />
                </div>
                <div class="photo-card__time">标记精选 {{ fmt(p.markedFeaturedAt) }}</div>
                <div class="photo-card__ops">
                  <el-button link type="primary" size="small" @click="cancelFeatured([p.id])">取消精选</el-button>
                </div>
              </div>
            </div>
          </div>
          <el-empty v-else description="暂无精选照片" :image-size="120">
            <el-button type="primary" @click="activeTab = 'pool'">从照片池挑选</el-button>
          </el-empty>

          <div v-if="selectedIds.length" class="batch-bar">
            <span class="batch-bar__count">已选 {{ selectedIds.length }} 张</span>
            <div class="batch-bar__actions">
              <el-button @click="cancelFeatured([...selectedIds])">取消精选</el-button>
            </div>
          </div>
        </div>
      </PanelTabs>
    </PageCard>

    <!-- ============ 上传照片弹窗（PRD §4.2.7，中弹窗 560px） ============ -->
    <el-dialog
      v-model="uploadVisible"
      title="上传照片"
      width="560px"
      class="maia-dialog"
      @closed="resetUpload"
    >
      <el-upload
        v-model:file-list="uploadFiles"
        list-type="picture-card"
        multiple
        :limit="9"
        :auto-upload="false"
        accept=".jpg,.jpeg,.png"
        :on-change="handleFileChange"
        :on-exceed="handleExceed"
      >
        <el-icon><Plus /></el-icon>
        <template #tip>
          <div class="el-upload__tip">支持 jpg/jpeg/png，单张不超过 10MB，一次最多 9 张</div>
        </template>
      </el-upload>
      <template #footer>
        <div class="dialog-footer">
          <el-button @click="uploadVisible = false">取消</el-button>
          <el-button type="primary" :disabled="!uploadFiles.length" @click="confirmUpload">确认上传</el-button>
        </div>
      </template>
    </el-dialog>

    <!-- ============ 照片预览弹窗（中弹窗 560px） ============ -->
    <el-dialog
      v-model="previewVisible"
      title="照片预览"
      width="560px"
      class="maia-dialog"
      @closed="previewPhoto = null"
    >
      <template v-if="previewPhoto">
        <img :src="previewPhoto.url" alt="照片预览" class="preview-img" />
        <div class="preview-meta">
          <span class="preview-meta__label">来源</span>{{ previewPhoto.source === 'upload' ? '运营上传' : '工单拍照' }}
        </div>
        <div class="preview-meta">
          <span class="preview-meta__label">上传时间</span>{{ previewPhoto.uploadTime }}
        </div>
        <div class="preview-meta">
          <span class="preview-meta__label">状态</span>{{ statusText(previewPhoto) }}
        </div>
      </template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import dayjs from 'dayjs'
import { ElMessage } from 'element-plus'
import { ArrowLeft, Upload, Plus, Star, StarFilled } from '@element-plus/icons-vue'
import PageCard from '@/components/通用组件/PageCard.vue'
import PanelTabs from '@/components/通用组件/PanelTabs.vue'
import type { PanelTabItem } from '@/components/通用组件/PanelTabs.vue'
import DsFilter from '@/components/通用组件/DsFilter.vue'
import type { DsFilterItem } from '@/components/通用组件/DsFilter.vue'
import StatusTag from '@/components/通用组件/StatusTag.vue'
import MaiaNotice from '@/components/通用组件/MaiaNotice.vue'
import { useMaiaConfirm } from '@/components/通用组件/useMaiaConfirm'
import {
  elders, photoStore, createPhotoId, DAILY_VISIBLE_LIMIT,
  type AlbumPhoto,
} from './mock'

const route = useRoute()
const router = useRouter()
const { confirm } = useMaiaConfirm()

// ==================== 长者与数据源 ====================
const elderId = computed(() => Number(route.params.id))
const elder = computed(() => elders.find(e => e.id === elderId.value))

/** 未删除照片全集（photoStore 为响应式，操作后各统计自动刷新） */
const photos = computed<AlbumPhoto[]>(() =>
  (photoStore[elderId.value] || []).filter(p => !p.deleted)
)

const poolCount = computed(() => photos.value.length)
const visibleCount = computed(() => photos.value.filter(p => p.cVisible).length)
const featuredCount = computed(() => photos.value.filter(p => p.featured).length)

// ==================== Tab ====================
const tabs: PanelTabItem[] = [
  { name: 'pool', label: '照片池' },
  { name: 'daily', label: '每日相册' },
  { name: 'featured', label: '退租精选' },
]
const TAB_NAMES = tabs.map(t => t.name)
const queryTab = String(route.query.tab || '')
const activeTab = ref(TAB_NAMES.includes(queryTab) ? queryTab : 'pool')

watch(activeTab, () => { selectedIds.value = [] })

const noop = () => {}

// ==================== 照片池筛选（PRD §4.3 筛选条件） ====================
const poolFilterItems: DsFilterItem[] = [
  { key: 'timeRange', label: '上传时间', component: 'daterange' },
  {
    key: 'source', label: '来源', component: 'select', placeholder: '全部',
    options: [
      { label: '运营上传', value: 'upload' },
      { label: '工单拍照', value: 'workorder' },
    ],
  },
  {
    key: 'sortStatus', label: '分拣状态', component: 'select', placeholder: '全部',
    options: [
      { label: '未分拣', value: 'unsorted' },
      { label: '已标记C端可见', value: 'visible' },
      { label: '已标记精选', value: 'featured' },
    ],
  },
]
const poolFilters = ref<Record<string, any>>({})

const poolPhotos = computed(() => {
  const range = poolFilters.value.timeRange
  const source = poolFilters.value.source
  const sortStatus = poolFilters.value.sortStatus
  return photos.value
    .filter(p => {
      if (Array.isArray(range) && range[0] && range[1]) {
        // el-date-picker 未设 value-format，归一化为 YYYY-MM-DD 再比较
        const day = p.uploadTime.slice(0, 10)
        const start = dayjs(range[0]).format('YYYY-MM-DD')
        const end = dayjs(range[1]).format('YYYY-MM-DD')
        if (day < start || day > end) return false
      }
      if (source && p.source !== source) return false
      if (sortStatus === 'unsorted') return !p.cVisible && !p.featured
      if (sortStatus === 'visible') return p.cVisible
      if (sortStatus === 'featured') return p.featured
      return true
    })
    .sort((a, b) => b.uploadTime.localeCompare(a.uploadTime))
})

const dailyPhotos = computed(() =>
  photos.value
    .filter(p => p.cVisible)
    .sort((a, b) => (b.markedVisibleAt || '').localeCompare(a.markedVisibleAt || ''))
)

const featuredPhotos = computed(() =>
  photos.value
    .filter(p => p.featured)
    .sort((a, b) => (b.markedFeaturedAt || '').localeCompare(a.markedFeaturedAt || ''))
)

// ==================== 勾选 ====================
const selectedIds = ref<number[]>([])
const isSelected = (id: number) => selectedIds.value.includes(id)
const toggleSelect = (id: number) => {
  selectedIds.value = isSelected(id)
    ? selectedIds.value.filter(x => x !== id)
    : [...selectedIds.value, id]
}

// ==================== 分拣操作（PRD §4.2.8 ~ §4.2.10） ====================
const nowStr = () => dayjs().format('YYYY-MM-DD HH:mm')
const findPhoto = (id: number) => photos.value.find(p => p.id === id)

/** 标记 C 端可见：满 20 张时二次确认 FIFO 替换最早照片 */
const handleMarkVisible = () => {
  const ids = [...selectedIds.value]
  const doMark = () => {
    let n = 0
    ids.forEach(id => {
      const p = findPhoto(id)
      if (p && !p.cVisible) {
        p.cVisible = true
        p.markedVisibleAt = nowStr()
        n++
      }
    })
    ElMessage.success(`成功标记 ${n} 张照片`)
    selectedIds.value = []
  }
  const overflow = visibleCount.value + ids.length - DAILY_VISIBLE_LIMIT
  if (overflow > 0) {
    confirm({
      title: '提示',
      message: `今日展示位已满（${visibleCount.value}/${DAILY_VISIBLE_LIMIT}），是否替换最早的 ${overflow} 张照片？`,
      confirmText: '确认替换',
    }).then(() => {
      photos.value
        .filter(p => p.cVisible)
        .sort((a, b) => (a.markedVisibleAt || '').localeCompare(b.markedVisibleAt || ''))
        .slice(0, overflow)
        .forEach(p => { p.cVisible = false; p.markedVisibleAt = undefined })
      doMark()
    }).catch(() => {})
    return
  }
  doMark()
}

/** 标记精选：可与 C 端可见叠加，不互斥 */
const handleMarkFeatured = () => {
  const ids = [...selectedIds.value]
  let n = 0
  ids.forEach(id => {
    const p = findPhoto(id)
    if (p && !p.featured) {
      p.featured = true
      p.markedFeaturedAt = nowStr()
      n++
    }
  })
  ElMessage.success(`成功标记 ${n} 张照片`)
  selectedIds.value = []
}

/** 取消标记：轻量操作，即时 UI 反馈无 Toast（PRD §4.2.9） */
const cancelVisible = (ids: number[]) => {
  ids.forEach(id => {
    const p = findPhoto(id)
    if (p) { p.cVisible = false; p.markedVisibleAt = undefined }
  })
  selectedIds.value = []
}

const cancelFeatured = (ids: number[]) => {
  ids.forEach(id => {
    const p = findPhoto(id)
    if (p) { p.featured = false; p.markedFeaturedAt = undefined }
  })
  selectedIds.value = []
}

/** 每日相册星标切换精选 */
const toggleFeatured = (p: AlbumPhoto) => {
  p.featured = !p.featured
  p.markedFeaturedAt = p.featured ? nowStr() : undefined
}

/** 删除：二次确认，逻辑删除不可恢复（PRD §4.2.10） */
const deletePhotos = (ids: number[]) => {
  confirm({
    title: '删除确认',
    message: `确认删除所选 ${ids.length} 张照片？删除后不可恢复`,
    danger: true,
    confirmText: '确定删除',
  }).then(() => {
    ids.forEach(id => {
      const p = findPhoto(id)
      if (p) p.deleted = true
    })
    ElMessage.success('已删除')
    selectedIds.value = []
  }).catch(() => {})
}

// ==================== 上传照片（PRD §4.2.7） ====================
const uploadVisible = ref(false)
const uploadFiles = ref<any[]>([])
const ALLOWED_TYPES = ['image/jpeg', 'image/jpg', 'image/png']

const handleFileChange = (uploadFile: any) => {
  const raw = uploadFile.raw
  if (!raw) return
  if (!ALLOWED_TYPES.includes(raw.type)) {
    uploadFiles.value = uploadFiles.value.filter(f => f.uid !== uploadFile.uid)
    ElMessage.error('仅支持 jpg/png 格式')
    return
  }
  if (raw.size / 1024 / 1024 > 10) {
    uploadFiles.value = uploadFiles.value.filter(f => f.uid !== uploadFile.uid)
    ElMessage.error('单张照片不超过 10MB')
  }
}

const handleExceed = () => ElMessage.warning('一次最多上传 9 张')

const confirmUpload = () => {
  const time = nowStr()
  const newPhotos: AlbumPhoto[] = uploadFiles.value.map(f => ({
    id: createPhotoId(),
    elderId: elderId.value,
    url: f.url || '',
    source: 'upload',
    uploadTime: time,
    cVisible: false,
    featured: false,
  }))
  photoStore[elderId.value].unshift(...newPhotos)
  ElMessage.success(`成功上传 ${newPhotos.length} 张照片`)
  uploadVisible.value = false
  activeTab.value = 'pool'
}

const resetUpload = () => { uploadFiles.value = [] }

// ==================== 预览 ====================
const previewVisible = ref(false)
const previewPhoto = ref<AlbumPhoto | null>(null)
const openPreview = (p: AlbumPhoto) => {
  previewPhoto.value = p
  previewVisible.value = true
}
const statusText = (p: AlbumPhoto) => {
  if (p.cVisible && p.featured) return '已标记C端可见 · 已标记精选'
  if (p.cVisible) return '已标记C端可见'
  if (p.featured) return '已标记精选'
  return '未分拣'
}

// ==================== 工具 ====================
const fmt = (t?: string) => (t ? dayjs(t).format('MM-DD HH:mm') : '-')
const goBack = () => router.push('/album/list')
</script>

<style scoped lang="scss">
@use '@/assets/css/variables.scss' as *;

.elder-album-page {
  flex: 1;
  min-height: 0;
  display: flex;
  flex-direction: column;

  :deep(.page-card) {
    flex: 1;
    min-height: 0;
  }
}

/* ==================== 顶部信息区 ==================== */
.album-header {
  padding: $maia-gap-md $maia-gap-lg;
  border-bottom: 1px solid $maia-color-border;

  &__back {
    display: inline-flex;
    align-items: center;
    gap: 4px;
    font-size: $maia-font-size-base;
    color: $maia-color-text-dark;
    cursor: pointer;
    margin-bottom: $maia-gap-sm;

    &:hover { color: $maia-color-brand; }
  }

  &__main {
    display: flex;
    align-items: center;
    gap: $maia-gap-sm;
  }

  &__avatar {
    width: 40px;
    height: 40px;
    border-radius: 50%;
    background: $maia-color-brand;
    color: $maia-color-bg-card;
    font-size: $maia-font-size-md;
    display: inline-flex;
    align-items: center;
    justify-content: center;
    flex-shrink: 0;
  }

  &__name-row {
    display: flex;
    align-items: center;
    gap: $maia-gap-xs;
  }

  &__name {
    font-size: $maia-font-size-md;
    font-weight: $maia-font-weight-bold;
    color: $maia-color-text-primary;
  }

  &__sub {
    font-size: $maia-font-size-xs;
    color: $maia-color-text-label;
    margin-top: 2px;
  }

  &__stats {
    margin-left: auto;
    display: flex;
    gap: $maia-gap-lg;
  }
}

.stat-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;

  &__num {
    font-family: $maia-font-family-amount;
    font-size: $maia-font-size-md;
    font-weight: $maia-font-weight-bold;
    color: $maia-color-text-primary;
    line-height: 22px;
  }

  &__limit {
    font-size: $maia-font-size-xs;
    color: $maia-color-text-label;
    font-weight: $maia-font-weight-normal;
  }

  &__label {
    font-size: $maia-font-size-xs;
    color: $maia-color-text-label;
  }
}

/* ==================== Tab 内容区 ==================== */
.album-tab {
  &__filter { margin-bottom: $maia-gap-md; }
  &__notice { margin-bottom: $maia-gap-md; }

  &__toolbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    margin-bottom: $maia-gap-md;
  }

  &__count {
    font-size: $maia-font-size-base;
    color: $maia-color-text-dark;
  }
}

/* ==================== 照片网格 ==================== */
.photo-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(180px, 1fr));
  gap: $maia-gap-md;
}

.photo-card {
  border: 1px solid $maia-color-border;
  border-radius: $maia-radius-base;
  overflow: hidden;
  background: $maia-color-bg-card;

  &.is-selected {
    border-color: $maia-color-brand;
    box-shadow: 0 0 0 1px $maia-color-brand;
  }

  &__thumb {
    position: relative;
    aspect-ratio: 1 / 1;
    background: $maia-color-bg-page;
    cursor: pointer;

    img {
      position: absolute;
      inset: 0;
      width: 100%;
      height: 100%;
      object-fit: cover;
    }
  }

  &__check {
    position: absolute;
    top: $maia-gap-xs;
    left: $maia-gap-xs;
  }

  &__star {
    position: absolute;
    top: $maia-gap-xs;
    right: $maia-gap-xs;
    font-size: 18px;
    color: $maia-color-bg-card;
    cursor: pointer;

    &.is-on { color: $maia-color-warning; }
    &:hover { opacity: 0.85; }
  }

  &__meta {
    padding: $maia-gap-xs $maia-gap-sm $maia-gap-sm;
    display: flex;
    flex-direction: column;
    gap: $maia-gap-xs;
  }

  &__tags {
    display: flex;
    align-items: center;
    gap: $maia-gap-xs;
    flex-wrap: wrap;
  }

  &__time {
    font-size: $maia-font-size-xs;
    color: $maia-color-text-label;
  }

  &__ops {
    display: flex;
    gap: $maia-gap-sm;
  }
}

/* 来源标签（PRD：不同来源不同颜色区分） */
.source-tag {
  display: inline-flex;
  align-items: center;
  padding: 1px 6px;
  border-radius: 2px;
  font-size: $maia-font-size-xs;
  line-height: 16px;

  &--upload {
    color: $maia-color-brand;
    background: $maia-color-bg-blue;
  }

  &--workorder {
    color: $maia-color-success;
    background: $maia-status-bg-green;
  }
}

/* ==================== 批量操作栏（勾选后浮现） ==================== */
.batch-bar {
  position: sticky;
  bottom: 0;
  z-index: 5;
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-top: $maia-gap-md;
  padding: $maia-gap-sm $maia-gap-md;
  background: $maia-color-bg-card;
  border: 1px solid $maia-color-border;
  border-radius: $maia-radius-base;

  &__count {
    font-size: $maia-font-size-base;
    color: $maia-color-text-dark;
  }

  &__actions {
    display: flex;
    gap: $maia-gap-sm;
  }
}

/* ==================== 预览弹窗 ==================== */
.preview-img {
  width: 100%;
  display: block;
  border-radius: $maia-radius-base;
}

.preview-meta {
  margin-top: $maia-gap-sm;
  font-size: $maia-font-size-base;
  color: $maia-color-text-primary;

  &__label {
    color: $maia-color-text-label;
    margin-right: $maia-gap-sm;
  }
}
</style>
