<!--
  ============================================================
  📋 页面名称：相册管理 — 业务结构 Demo（B 端 PC）
  📦 对应组件：ListPage + DsFilter + PageCard + PanelTabs(line) + MaiaNotice + StatusTag + useMaiaConfirm
  🎯 业务依据：用户 2026-11-26 口述结构
     - 一级功能模块：相册管理
     - 二级：创建相册（1 合同 1 相册）/ 三个场景相册 / 退租完结→照片推送（先选再推）
     - 三级：照护工单（工单形式）/ 活动工单（工单→照片→人工分拣）/ 纯上传（按日、手动上传）
     - B 端：上传照片、精选照片、撤回照片；按日为维度每日推送
     - PC 端照片支持撤回
     - 2026-11-30 补充：相册列表支持上传照片和视频；媒体类型加标签与筛选区分
  ⚠️ 上线最少几张 / 退住相册张数限制 / 精选保留时间 / 储存周期 / 视频大小上限：材料中口径互相冲突或未定义，
     demo 以「口径参数（待确认）」形式显式呈现，不作为业务规则。
  ============================================================
-->
<template>
  <div class="album-demo">

    <!-- ==================== L1 相册列表（二级：创建相册） ==================== -->
    <ListPage
      v-if="view === 'list'"
      :config="listConfig"
      :raw-data="filteredContracts"
      @search="noop"
      @reset="handleReset"
      @row-click="openWorkspace"
    >
      <template #headerActions>
        <el-button type="primary" :icon="Upload" @click="openUpload()">上传照片/视频</el-button>
        <el-button type="primary" @click="openCreate">创建相册</el-button>
        <el-button @click="rulesVisible = true">口径参数（待确认）</el-button>
      </template>
      <template #filter>
        <DsFilter
          :items="filterItems"
          v-model:filters="filters"
          :items-per-row="4"
          @search="noop"
          @reset="handleReset"
        >
          <template #actions>
            <el-button type="primary" @click="noop">查询</el-button>
            <el-button @click="handleReset">重置</el-button>
          </template>
        </DsFilter>
      </template>
    </ListPage>

    <!-- ==================== L2 相册工作台 ==================== -->
    <PageCard v-else scroll-mode="inner" :body-padding="false">
      <template #header>
        <div class="ws-header">
          <div class="ws-header__back" @click="goBack">
            <el-icon :size="14"><ArrowLeft /></el-icon><span>返回列表</span>
          </div>
          <div class="ws-header__main">
            <div class="ws-header__title">
              <span>{{ currentContract?.elderName }}</span>
              <StatusTag
                :status="currentContract?.status === 'living' ? 'approved' : 'revoked'"
                :text="currentContract?.status === 'living' ? '在住' : '退租完结'"
              />
              <span class="ws-header__contract">{{ currentContract?.contractNo }} · {{ currentContract?.roomNo }}</span>
            </div>
            <div class="ws-header__stats">
              <span>照片 <b>{{ contractPhotoCount }}</b> 张</span>
              <span>视频 <b>{{ contractVideoCount }}</b> 个</span>
              <span>精选 <b>{{ featuredPhotos.length }}</b> 个</span>
              <span>今日已推送 <b>{{ todayPushedCount }}</b>/{{ demoRules.dailyLimit }}</span>
            </div>
          </div>
          <div class="ws-header__ops">
            <el-button @click="rulesVisible = true">口径参数（待确认）</el-button>
            <el-button type="primary" :icon="Upload" @click="openUpload(currentContract?.id)">上传照片/视频</el-button>
          </div>
        </div>
      </template>

      <MaiaNotice :closable="false" class="ws-notice">
        1 合同 1 相册，照片和视频按日归档并带媒体标签，可按媒体类型筛选；B 端可上传、精选、撤回，每日按日推送，退租完结后先选再推。口径参数为演示占位值，待业务确认。
      </MaiaNotice>

      <PanelTabs v-model="activeTab" :tabs="tabs" type="line">

        <!-- ===== Tab 1：三个场景相册（三级功能模块） ===== -->
        <div v-show="activeTab === 'scene'" class="ws-tab">
          <DsFilter
            :items="sceneFilterItems"
            v-model:filters="sceneFilters"
            :items-per-row="4"
            @search="noop"
            @reset="sceneFilters = {}"
            class="ws-tab__filter"
          />
          <div v-for="group in groupedScenePhotos" :key="group.day" class="day-group">
            <div class="day-group__head">
              <span class="day-group__day">{{ group.day }}</span>
              <span class="day-group__count">照片 {{ group.list.filter(x => x.media === 'photo').length }} 张 · 视频 {{ group.list.filter(x => x.media === 'video').length }} 个</span>
            </div>
            <div v-if="group.list.length" class="photo-grid">
              <div v-for="p in group.list" :key="p.id" class="photo-card">
                <div class="photo-card__thumb" :class="`tone-${p.tone % 6}`">
                  <span class="photo-card__no">{{ String(p.id).padStart(3, '0') }}</span>
                  <span class="photo-card__mark">{{ SCENE_MARK[p.scene] }}</span>
                  <span class="media-badge" :class="`media-badge--${p.media}`">
                    {{ MEDIA_LABEL[p.media] }}<template v-if="p.media === 'video'"> · {{ p.duration }}</template>
                  </span>
                </div>
                <div class="photo-card__meta">
                  <div class="photo-card__tags">
                    <span class="media-tag" :class="`media-tag--${p.media}`">{{ MEDIA_LABEL[p.media] }}</span>
                    <StatusTag :status="sceneStatus(p.scene)" variant="dot" :text="SCENE_LABEL[p.scene]" />
                    <StatusTag v-if="p.featured" status="approved" variant="dot" text="精选" />
                  </div>
                  <div class="photo-card__time">{{ p.workOrderNo || '无关联工单' }} · {{ p.time }}</div>
                  <div class="photo-card__ops">
                    <el-button link type="primary" size="small" @click="toggleFeatured(p)">
                      {{ p.featured ? '取消精选' : '设为精选' }}
                    </el-button>
                    <el-button link type="primary" size="small" @click="addToDaily(p)">加入今日</el-button>
                    <el-button link type="danger" size="small" @click="revokePhoto(p)">撤回</el-button>
                  </div>
                </div>
              </div>
            </div>
            <el-empty v-else description="所选日期暂无照片或视频" :image-size="90" />
          </div>
          <el-empty v-if="!groupedScenePhotos.length" description="未找到符合条件的照片或视频" :image-size="120" />
        </div>

        <!-- ===== Tab 2：每日推送（按日维度） ===== -->
        <div v-show="activeTab === 'daily'" class="ws-tab">
          <div class="daily-bar">
            <el-date-picker
              v-model="dailyDay"
              type="date"
              value-format="YYYY-MM-DD"
              placeholder="请选择日期"
              style="width: 200px"
            />
            <span class="daily-bar__hint">已选 {{ dailySelected.length }} 个（照片 {{ dailySelected.filter(x => x.media === 'photo').length }} · 视频 {{ dailySelected.filter(x => x.media === 'video').length }}）· 发布最少 {{ demoRules.minPublish }} 个 · 推送上限 {{ demoRules.dailyLimit }} 个（超出按 FIFO 替换）</span>
            <el-button type="primary" @click="publishDaily">发布今日相册</el-button>
          </div>

          <div class="section-title">待推送内容</div>
          <div v-if="dailySelected.length" class="photo-grid">
            <div v-for="p in dailySelected" :key="p.id" class="photo-card">
              <div class="photo-card__thumb" :class="`tone-${p.tone % 6}`">
                <span class="photo-card__no">{{ String(p.id).padStart(3, '0') }}</span>
                <span class="media-badge" :class="`media-badge--${p.media}`">{{ MEDIA_LABEL[p.media] }}</span>
              </div>
              <div class="photo-card__meta">
                <div class="photo-card__tags"><span class="media-tag" :class="`media-tag--${p.media}`">{{ MEDIA_LABEL[p.media] }}</span></div>
                <div class="photo-card__time">{{ SCENE_LABEL[p.scene] }} · {{ p.day }}</div>
                <div class="photo-card__ops">
                  <el-button link size="small" @click="removeFromDaily(p)">移出今日</el-button>
                </div>
              </div>
            </div>
          </div>
          <el-empty v-else description="暂未选择内容，去三个场景相册点【加入今日】" :image-size="100" />

          <div class="section-title">已推送内容（PC 端可撤回）</div>
          <div v-if="pushedPhotos.length" class="photo-grid">
            <div v-for="p in pushedPhotos" :key="p.id" class="photo-card">
              <div class="photo-card__thumb" :class="`tone-${p.tone % 6}`">
                <span class="photo-card__no">{{ String(p.id).padStart(3, '0') }}</span>
                <span class="media-badge" :class="`media-badge--${p.media}`">{{ MEDIA_LABEL[p.media] }}</span>
              </div>
              <div class="photo-card__meta">
                <div class="photo-card__tags">
                  <span class="media-tag" :class="`media-tag--${p.media}`">{{ MEDIA_LABEL[p.media] }}</span>
                  <StatusTag status="approved" variant="dot" text="已推送" />
                </div>
                <div class="photo-card__ops">
                  <el-button link type="danger" size="small" @click="revokePhoto(p)">撤回</el-button>
                </div>
              </div>
            </div>
          </div>
          <el-empty v-else description="暂无已推送内容" :image-size="100" />

          <div class="section-title">推送记录</div>
          <el-table v-if="contractPushRecords.length" :data="contractPushRecords" border stripe size="small">
            <el-table-column prop="day" label="归属日期" width="140" />
            <el-table-column prop="type" label="推送类型" width="160" />
            <el-table-column prop="count" label="内容数（个）" width="140" align="right" />
            <el-table-column prop="operator" label="操作人" width="120" />
            <el-table-column prop="pushTime" label="推送时间" min-width="180" />
          </el-table>
          <el-empty v-else description="暂无推送记录" :image-size="100" />
        </div>

        <!-- ===== Tab 3：退租完结 → 照片推送（先选再推） ===== -->
        <div v-show="activeTab === 'checkout'" class="ws-tab">
          <MaiaNotice v-if="currentContract?.status === 'living'" :closable="false" class="ws-tab__notice">
            该合同仍在住，退租完结后才能推送退住相册；现在可以先标记精选照片。
          </MaiaNotice>
          <div class="rules-card">
            <div class="rules-card__title">退住相册口径（待确认）</div>
            <div class="rules-card__row"><span>推送流程</span><b>先选照片 → 再推送</b></div>
            <div class="rules-card__row"><span>张数限制</span><b>{{ demoRules.checkoutLimit }} 张</b></div>
            <div class="rules-card__row"><span>精选相册保留时间</span><b>{{ retentionText }}</b></div>
            <div class="rules-card__row"><span>储存周期</span><b>{{ storageText }}</b></div>
            <el-button link type="primary" size="small" @click="rulesVisible = true">调整演示参数</el-button>
          </div>

          <div class="section-title">从精选内容中挑选（已选 {{ checkoutSelected.length }} 个，含照片与视频）</div>
          <div v-if="featuredPhotos.length" class="photo-grid">
            <div
              v-for="p in featuredPhotos" :key="p.id"
              class="photo-card" :class="{ 'is-selected': checkoutIds.includes(p.id) }"
            >
              <div class="photo-card__thumb" :class="`tone-${p.tone % 6}`" @click="toggleCheckout(p.id)">
                <span class="photo-card__no">{{ String(p.id).padStart(3, '0') }}</span>
                <span class="media-badge" :class="`media-badge--${p.media}`">{{ MEDIA_LABEL[p.media] }}</span>
                <el-checkbox
                  class="photo-card__check"
                  :model-value="checkoutIds.includes(p.id)"
                  @change="toggleCheckout(p.id)"
                  @click.stop
                />
              </div>
              <div class="photo-card__meta">
                <div class="photo-card__tags"><span class="media-tag" :class="`media-tag--${p.media}`">{{ MEDIA_LABEL[p.media] }}</span></div>
                <div class="photo-card__time">{{ p.day }} · {{ SCENE_LABEL[p.scene] }}</div>
              </div>
            </div>
          </div>
          <el-empty v-else description="暂无精选内容" :image-size="100" />

          <div class="checkout-footer">
            <el-button
              type="primary"
              :disabled="!checkoutSelected.length"
              @click="pushCheckout"
            >推送退住相册（{{ checkoutSelected.length }} 个）</el-button>
            <span class="checkout-footer__hint">推送后家属在小椿 APP 查看退住相册</span>
          </div>
        </div>
      </PanelTabs>
    </PageCard>

    <!-- ==================== 创建相册弹窗（560px 中弹窗） ==================== -->
    <el-dialog v-model="createVisible" title="创建相册" width="560px" class="maia-dialog" @closed="resetCreate">
      <el-form label-width="140px">
        <el-form-item label="合同" :error="createError">
          <el-select v-model="createContractId" placeholder="请选择合同" style="width: 100%">
            <el-option
              v-for="c in contracts" :key="c.id"
              :label="`${c.contractNo} · ${c.elderName} · ${c.roomNo}`"
              :value="c.id"
            />
          </el-select>
        </el-form-item>
        <el-form-item label="规则">
          <span class="form-hint">1 个合同只能创建 1 个相册；创建后按日归档三个场景的照片。</span>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="createVisible = false">取消</el-button>
        <el-button type="primary" @click="confirmCreate">确定创建</el-button>
      </template>
    </el-dialog>

    <!-- ==================== 上传照片/视频弹窗（560px 中弹窗） ==================== -->
    <el-dialog v-model="uploadVisible" title="上传照片 / 视频" width="560px" class="maia-dialog" @closed="resetUpload">
      <el-form label-width="140px">
        <el-form-item v-if="!uploadContractId" label="归属合同" :error="uploadContractError">
          <el-select v-model="uploadContractPicked" placeholder="请选择合同" style="width: 100%">
            <el-option
              v-for="c in contracts" :key="c.id"
              :label="`${c.contractNo} · ${c.elderName}`" :value="c.id"
            />
          </el-select>
          <div class="form-hint">从相册列表发起上传时需指定合同；进入相册后上传默认归当前合同。</div>
        </el-form-item>
        <el-form-item label="媒体类型" :error="uploadMediaError">
          <el-radio-group v-model="uploadMedia" @change="uploadFiles = []">
            <el-radio value="photo">照片</el-radio>
            <el-radio value="video">视频</el-radio>
          </el-radio-group>
        </el-form-item>
        <el-form-item label="归属场景" :error="uploadSceneError">
          <el-select v-model="uploadScene" placeholder="请选择归属场景" style="width: 100%">
            <el-option v-for="(label, value) in SCENE_LABEL" :key="value" :label="label" :value="value" />
          </el-select>
        </el-form-item>
        <el-form-item label="归属日期" :error="uploadDayError">
          <el-date-picker v-model="uploadDay" type="date" value-format="YYYY-MM-DD" placeholder="请选择归属日期" style="width: 100%" />
        </el-form-item>
        <el-form-item :label="uploadMedia === 'video' ? '视频' : '照片'">
          <el-upload
            v-model:file-list="uploadFiles"
            list-type="picture-card"
            multiple
            :limit="demoRules.uploadLimit"
            :auto-upload="false"
            :accept="uploadMedia === 'video' ? '.mp4,.mov' : '.jpg,.jpeg,.png'"
            :on-exceed="handleExceed"
          >
            <el-icon><Plus /></el-icon>
            <template #tip>
              <div class="form-hint">
                <template v-if="uploadMedia === 'video'">支持 mp4/mov，单个不超过 {{ demoRules.videoSizeLimit }}MB</template>
                <template v-else>支持 jpg/jpeg/png，单张不超过 {{ demoRules.photoSizeLimit }}MB</template>
                ，一次最多 {{ demoRules.uploadLimit }} 个文件（演示占位值，待确认）
              </div>
            </template>
          </el-upload>
        </el-form-item>
      </el-form>
      <template #footer>
        <el-button @click="uploadVisible = false">取消</el-button>
        <el-button type="primary" @click="confirmUpload">确认上传</el-button>
      </template>
    </el-dialog>

    <!-- ==================== 口径参数弹窗（720px 大弹窗） ==================== -->
    <el-dialog v-model="rulesVisible" title="口径参数（待确认）" width="720px" class="maia-dialog">
      <MaiaNotice :closable="false">
        以下数值为演示占位值，线索来自《活动工单与照片管理 PRD》《会议梳理稿》与既有相册原型，口径互相冲突，均未经业务确认，不作为业务规则。视频大小上限为本次新增能力，材料无口径，同样待确认。
      </MaiaNotice>
      <el-table :data="ruleRows" border stripe size="small" class="rules-table">
        <el-table-column prop="name" label="口径项" min-width="190" />
        <el-table-column prop="source" label="现有材料线索" min-width="240" />
        <el-table-column label="演示值" width="150" align="center">
          <template #default="{ row }">
            <el-input-number v-model="row.model.value" :min="row.min" :max="999" size="small" controls-position="right" />
          </template>
        </el-table-column>
      </el-table>
      <template #footer><el-button type="primary" @click="rulesVisible = false">知道了</el-button></template>
    </el-dialog>
  </div>
</template>

<script setup lang="ts">
import { ref, computed, h, reactive } from 'vue'
import { useRoute } from 'vue-router'
import { ElMessage, type UploadUserFile } from 'element-plus'
import { ArrowLeft, Upload, Plus } from '@element-plus/icons-vue'
import ListPage from '@/components/框架容器/ListPage.vue'
import type { ListPageConfig, ColumnConfig, ActionConfig } from '@/components/框架容器/ListPage.vue'
import PageCard from '@/components/通用组件/PageCard.vue'
import PanelTabs from '@/components/通用组件/PanelTabs.vue'
import type { PanelTabItem } from '@/components/通用组件/PanelTabs.vue'
import DsFilter from '@/components/通用组件/DsFilter.vue'
import type { DsFilterItem } from '@/components/通用组件/DsFilter.vue'
import StatusTag from '@/components/通用组件/StatusTag.vue'
import MaiaNotice from '@/components/通用组件/MaiaNotice.vue'
import { useMaiaConfirm } from '@/components/通用组件/useMaiaConfirm'
import {
  contracts, photos, pushRecords, demoRules, createPhotoId,
  SCENE_LABEL, SCENE_MARK, MEDIA_LABEL,
  type DemoContract, type DemoPhoto, type Scene, type MediaType,
} from './demoMock'

const { confirm } = useMaiaConfirm()
const noop = () => {}

// ==================== L1 列表 ====================
const view = ref<'list' | 'workspace'>('list')
const filters = ref<Record<string, any>>({})
const filterItems: DsFilterItem[] = [
  { key: 'keyword', label: '关键词', component: 'input', placeholder: '合同号 / 长者姓名' },
  {
    key: 'status', label: '合同状态', component: 'select', placeholder: '全部',
    options: [
      { label: '在住', value: 'living' },
      { label: '退租完结', value: 'closed' },
    ],
  },
  {
    key: 'album', label: '相册状态', component: 'select', placeholder: '全部',
    options: [
      { label: '已创建', value: 'created' },
      { label: '未创建', value: 'none' },
    ],
  },
  {
    key: 'media', label: '媒体类型', component: 'select', placeholder: '全部',
    options: [
      { label: '含照片', value: 'photo' },
      { label: '含视频', value: 'video' },
    ],
  },
]

const mediaCount = (id: string, media: MediaType) =>
  photos.filter(p => p.contractId === id && !p.revoked && p.media === media).length
const photoCount = (id: string) => mediaCount(id, 'photo')
const videoCount = (id: string) => mediaCount(id, 'video')

const filteredContracts = computed(() => {
  const kw = String(filters.value.keyword || '').trim()
  const media = filters.value.media as MediaType | undefined
  return contracts.filter(c =>
    (!kw || c.contractNo.includes(kw) || c.elderName.includes(kw)) &&
    (!filters.value.status || c.status === filters.value.status) &&
    (!filters.value.album || (filters.value.album === 'created') === c.albumCreated) &&
    (!media || mediaCount(c.id, media) > 0)
  )
})
const handleReset = () => { filters.value = {} }

const columns: ColumnConfig<DemoContract>[] = [
  { prop: 'contractNo', label: '合同号', minWidth: 150 },
  { prop: 'elderName', label: '长者', minWidth: 110 },
  { prop: 'roomNo', label: '房间', minWidth: 120 },
  {
    prop: 'status', label: '合同状态', minWidth: 110, type: 'custom',
    render: (row) => h(StatusTag, {
      status: row.status === 'living' ? 'approved' : 'revoked',
      variant: 'dot',
      text: row.status === 'living' ? '在住' : '退租完结',
    }),
  },
  {
    prop: 'albumCreated', label: '相册', minWidth: 110, type: 'custom',
    render: (row) => h(StatusTag, {
      status: row.albumCreated ? 'processing' : 'pending',
      variant: 'dot',
      text: row.albumCreated ? '已创建' : '未创建',
    }),
  },
  {
    prop: 'media', label: '媒体标签', minWidth: 170, type: 'custom',
    render: (row) => h('div', { class: 'media-tags-cell' }, [
      photoCount(row.id) ? h('span', { class: 'media-tag media-tag--photo' }, `照片 ${photoCount(row.id)}`) : null,
      videoCount(row.id) ? h('span', { class: 'media-tag media-tag--video' }, `视频 ${videoCount(row.id)}`) : null,
      !photoCount(row.id) && !videoCount(row.id) ? h('span', { class: 'album-cell-empty' }, '-') : null,
    ].filter(Boolean)),
  },
  { prop: 'createdAt', label: '合同生效日', minWidth: 140 },
]

const actions: ActionConfig<DemoContract>[] = [
  { key: 'open', label: '查看相册', handler: (row) => openWorkspace(row) },
  { key: 'create', label: '创建相册', show: (row) => !row.albumCreated, handler: (row) => { createContractId.value = row.id; createVisible.value = true } },
]

const listConfig: ListPageConfig = {
  title: '相册列表',
  rowKey: 'id',
  columns,
  actions,
  actionMinWidth: 180,
}

// ==================== L2 工作台 ====================
const currentContract = ref<DemoContract | null>(null)
const tabs: PanelTabItem[] = [
  { name: 'scene', label: '三个场景相册' },
  { name: 'daily', label: '每日推送' },
  { name: 'checkout', label: '退租完结·照片推送' },
]
const activeTab = ref('scene')

const contractPhotos = computed(() => photos.filter(p => p.contractId === currentContract.value?.id && !p.revoked))
const contractPhotoCount = computed(() => contractPhotos.value.filter(p => p.media === 'photo').length)
const contractVideoCount = computed(() => contractPhotos.value.filter(p => p.media === 'video').length)
const featuredPhotos = computed(() => contractPhotos.value.filter(p => p.featured))
const pushedPhotos = computed(() => contractPhotos.value.filter(p => p.pushed))
const contractPushRecords = computed(() =>
  pushRecords.filter(r => r.contractId === currentContract.value?.id)
    .sort((a, b) => b.pushTime.localeCompare(a.pushTime))
)
const todayPushedCount = computed(() => pushedPhotos.value.length)

const openWorkspace = (row: DemoContract) => {
  if (!row.albumCreated) {
    ElMessage.warning('该合同尚未创建相册，无法查看')
    return
  }
  currentContract.value = row
  activeTab.value = 'scene'
  view.value = 'workspace'
}
const goBack = () => { view.value = 'list'; currentContract.value = null }

/** 演示直达：?contract=C1&tab=daily|checkout|scene 可跳过 L1 直接查看工作台某个 Tab */
const route = useRoute()
const initialContract = contracts.find(c => c.id === String(route.query.contract || '') && c.albumCreated)
if (initialContract) {
  currentContract.value = initialContract
  view.value = 'workspace'
}
const initialTab = String(route.query.tab || '')
if (['scene', 'daily', 'checkout'].includes(initialTab)) activeTab.value = initialTab

const sceneStatus = (scene: Scene) => scene === 'care' ? 'processing' : (scene === 'activity' ? 'pending' : 'approved')

const sceneFilters = ref<Record<string, any>>({})
const sceneFilterItems: DsFilterItem[] = [
  {
    key: 'scene', label: '归属场景', component: 'select', placeholder: '全部',
    options: (Object.keys(SCENE_LABEL) as Scene[]).map(k => ({ label: SCENE_LABEL[k], value: k })),
  },
  {
    key: 'media', label: '媒体类型', component: 'select', placeholder: '全部',
    options: [
      { label: '照片', value: 'photo' },
      { label: '视频', value: 'video' },
    ],
  },
  { key: 'day', label: '归属日期', component: 'date' },
]
const groupedScenePhotos = computed(() => {
  const list = contractPhotos.value.filter(p =>
    (!sceneFilters.value.scene || p.scene === sceneFilters.value.scene) &&
    (!sceneFilters.value.media || p.media === sceneFilters.value.media) &&
    (!sceneFilters.value.day || p.day === sceneFilters.value.day)
  )
  const map = new Map<string, DemoPhoto[]>()
  list.forEach(p => { map.set(p.day, [...(map.get(p.day) || []), p]) })
  return [...map.entries()].sort((a, b) => b[0].localeCompare(a[0])).map(([day, l]) => ({ day, list: l }))
})

// ==================== 创建相册 ====================
const createVisible = ref(false)
const createContractId = ref('')
const createError = ref('')
const openCreate = () => { createContractId.value = ''; createError.value = ''; createVisible.value = true }
const resetCreate = () => { createError.value = '' }
const confirmCreate = () => {
  createError.value = ''
  if (!createContractId.value) {
    createError.value = '请选择合同'
    ElMessage.error('请补全必填信息')
    return
  }
  const c = contracts.find(x => x.id === createContractId.value)
  if (!c) return
  if (c.albumCreated) {
    ElMessage.warning('该合同已创建相册，无法重复创建')
    return
  }
  c.albumCreated = true
  createVisible.value = false
  ElMessage.success('创建成功')
  openWorkspace(c)
}

// ==================== 上传照片 / 视频（B 端，相册列表与工作台共用） ====================
const uploadVisible = ref(false)
/** 有值 = 从工作台进入，归属合同固定；空 = 从相册列表进入，需在弹窗里选合同 */
const uploadContractId = ref('')
const uploadContractPicked = ref('')
const uploadMedia = ref<MediaType | ''>('')
const uploadScene = ref<Scene | ''>('')
const uploadDay = ref('')
const uploadFiles = ref<UploadUserFile[]>([])
const uploadContractError = ref('')
const uploadMediaError = ref('')
const uploadSceneError = ref('')
const uploadDayError = ref('')

const openUpload = (contractId?: string) => {
  uploadContractId.value = contractId || ''
  uploadContractPicked.value = ''
  uploadMedia.value = ''
  uploadScene.value = ''
  uploadDay.value = new Date().toISOString().slice(0, 10)
  uploadFiles.value = []
  uploadContractError.value = ''
  uploadMediaError.value = ''
  uploadSceneError.value = ''
  uploadDayError.value = ''
  uploadVisible.value = true
}
const resetUpload = () => {
  uploadContractError.value = ''; uploadMediaError.value = ''
  uploadSceneError.value = ''; uploadDayError.value = ''
}
const handleExceed = () => ElMessage.warning(`一次最多上传 ${demoRules.uploadLimit} 个文件`)
const confirmUpload = () => {
  resetUpload()
  let missing = false
  const targetId = uploadContractId.value || uploadContractPicked.value
  if (!targetId) { uploadContractError.value = '请选择合同'; missing = true }
  if (!uploadMedia.value) { uploadMediaError.value = '请选择媒体类型'; missing = true }
  if (!uploadScene.value) { uploadSceneError.value = '请选择归属场景'; missing = true }
  if (!uploadDay.value) { uploadDayError.value = '请选择归属日期'; missing = true }
  if (missing || !uploadFiles.value.length) {
    ElMessage.error('请补全必填信息')
    return
  }
  const target = contracts.find(c => c.id === targetId)
  if (!target?.albumCreated) {
    ElMessage.warning('该合同尚未创建相册，无法上传')
    return
  }
  const media = uploadMedia.value as MediaType
  uploadFiles.value.forEach((_, i) => {
    photos.push({
      id: createPhotoId(),
      contractId: targetId,
      scene: uploadScene.value as Scene,
      media,
      duration: media === 'video' ? `00:${String(15 + i * 5).padStart(2, '0')}` : undefined,
      day: uploadDay.value,
      time: `1${String(i).padStart(1, '0')}:00`,
      workOrderNo: uploadScene.value === 'upload' ? '' : `${uploadScene.value === 'care' ? 'ZH' : 'HD'}-${uploadDay.value.replace(/-/g, '')}-${String(i + 1).padStart(2, '0')}`,
      featured: false,
      pushed: false,
      revoked: false,
      tone: (media === 'video' ? 40 : 30) + i,
    })
  })
  const n = uploadFiles.value.length
  uploadVisible.value = false
  ElMessage.success(media === 'video' ? `上传成功，已新增 ${n} 个视频` : `上传成功，已新增 ${n} 张照片`)
}

// ==================== 精选 / 撤回（PC 端照片支持撤回） ====================
const toggleFeatured = (p: DemoPhoto) => {
  p.featured = !p.featured
  ElMessage.success(p.featured ? '已标记精选' : '已取消精选')
}
const revokePhoto = async (p: DemoPhoto) => {
  await confirm({
    title: '撤回内容',
    message: '撤回后该照片或视频不再出现在相册和推送内容中，确定撤回吗？',
    confirmText: '确定撤回',
  })
  p.revoked = true
  p.pushed = false
  dailyIds.value = dailyIds.value.filter(id => id !== p.id)
  checkoutIds.value = checkoutIds.value.filter(id => id !== p.id)
  ElMessage.success('撤回成功')
}

// ==================== 每日推送（按日维度） ====================
const dailyDay = ref('2026-11-24')
const dailyIds = ref<number[]>([])
const dailySelected = computed(() => contractPhotos.value.filter(p => dailyIds.value.includes(p.id)))
const addToDaily = (p: DemoPhoto) => {
  if (dailyIds.value.includes(p.id)) { ElMessage.warning('该内容已在待推送列表中'); return }
  if (p.pushed) { ElMessage.warning('该内容已推送，无法重复加入'); return }
  dailyIds.value = [...dailyIds.value, p.id]
  ElMessage.success('已加入今日推送')
}
const removeFromDaily = (p: DemoPhoto) => { dailyIds.value = dailyIds.value.filter(id => id !== p.id) }
const publishDaily = async () => {
  const ids = [...dailyIds.value]
  if (ids.length < demoRules.minPublish) {
    ElMessage.warning(`所选内容少于 ${demoRules.minPublish} 个，无法发布`)
    return
  }
  const overflow = todayPushedCount.value + ids.length - demoRules.dailyLimit
  if (overflow > 0) {
    await confirm({
      title: '提示',
      message: `今日展示位已满（${todayPushedCount.value}/${demoRules.dailyLimit}），是否替换最早的 ${overflow} 张照片？`,
      confirmText: '确认替换',
    })
    pushedPhotos.value.slice(0, overflow).forEach(p => { p.pushed = false })
  }
  ids.forEach(id => { const p = photos.find(x => x.id === id); if (p) p.pushed = true })
  pushRecords.push({
    id: Date.now(),
    contractId: currentContract.value!.id,
    day: dailyDay.value,
    count: ids.length,
    operator: '当前操作人',
    pushTime: `${dailyDay.value} 18:00`,
    type: '每日推送',
  })
  dailyIds.value = []
  ElMessage.success('发布成功')
}

// ==================== 退租完结 → 先选再推 ====================
const checkoutIds = ref<number[]>([])
const checkoutSelected = computed(() => featuredPhotos.value.filter(p => checkoutIds.value.includes(p.id)))
const toggleCheckout = (id: number) => {
  checkoutIds.value = checkoutIds.value.includes(id)
    ? checkoutIds.value.filter(x => x !== id)
    : [...checkoutIds.value, id]
}
const pushCheckout = async () => {
  if (currentContract.value?.status !== 'closed') {
    ElMessage.warning('合同未退租完结，无法推送退住相册')
    return
  }
  const ids = [...checkoutIds.value]
  if (ids.length < demoRules.minPublish) {
    ElMessage.warning(`所选内容少于 ${demoRules.minPublish} 个，无法推送`)
    return
  }
  if (ids.length > demoRules.checkoutLimit) {
    ElMessage.warning(`退住相册最多 ${demoRules.checkoutLimit} 张，请减少所选照片`)
    return
  }
  await confirm({
    title: '推送退住相册',
    message: `将向家属推送 ${ids.length} 个精选内容（含照片与视频），推送后家属可在小椿 APP 查看，确定推送吗？`,
    confirmText: '确定推送',
  })
  pushRecords.push({
    id: Date.now(),
    contractId: currentContract.value.id,
    day: new Date().toISOString().slice(0, 10),
    count: ids.length,
    operator: '当前操作人',
    pushTime: new Date().toISOString().slice(0, 10) + ' 10:30',
    type: '退住相册推送',
  })
  checkoutIds.value = []
  ElMessage.success('推送成功')
}

// ==================== 口径参数（待确认） ====================
const rulesVisible = ref(false)
const retentionText = computed(() => demoRules.featuredRetentionDays === 0 ? '长期保留（现有材料：退租后向家属永久开放）' : `${demoRules.featuredRetentionDays} 天`)
const storageText = computed(() => demoRules.storageDays === 0 ? '长期储存（现有材料未定义天数）' : `${demoRules.storageDays} 天`)
const ruleRows = reactive([
  { name: '上线（发布）最少几张', source: '会议梳理稿：每次发布至少 1 张；执行记录：至少 1 张', min: 1, model: computed({ get: () => demoRules.minPublish, set: (v: number) => { demoRules.minPublish = v } }) },
  { name: '每日推送张数上限', source: '既有原型：C 端可见 20 张上限 + FIFO；会议稿：最多 10 张', min: 1, model: computed({ get: () => demoRules.dailyLimit, set: (v: number) => { demoRules.dailyLimit = v } }) },
  { name: '退住相册张数限制', source: '现有材料无明确口径（既有原型 20 张为 C 端展示位）', min: 1, model: computed({ get: () => demoRules.checkoutLimit, set: (v: number) => { demoRules.checkoutLimit = v } }) },
  { name: '精选相册保留时间（天）', source: '现有材料：退租后向家属永久开放；无天数定义', min: 0, model: computed({ get: () => demoRules.featuredRetentionDays, set: (v: number) => { demoRules.featuredRetentionDays = v } }) },
  { name: '储存周期（天）', source: '现有材料未定义（架构文档「大于 2 年」指日志，非照片）', min: 0, model: computed({ get: () => demoRules.storageDays, set: (v: number) => { demoRules.storageDays = v } }) },
  { name: '单次上传最多几张', source: '活动工单 PRD：建议最多 9 张（标注待确认）', min: 1, model: computed({ get: () => demoRules.uploadLimit, set: (v: number) => { demoRules.uploadLimit = v } }) },
  { name: '单张照片大小上限（MB）', source: '活动工单 PRD：建议不超过 10MB（标注待确认）', min: 1, model: computed({ get: () => demoRules.photoSizeLimit, set: (v: number) => { demoRules.photoSizeLimit = v } }) },
  { name: '单个视频大小上限（MB）', source: '现有材料无口径，本次新增演示占位值，待业务确认', min: 1, model: computed({ get: () => demoRules.videoSizeLimit, set: (v: number) => { demoRules.videoSizeLimit = v } }) },
])
</script>

<style scoped lang="scss">
@use '@/assets/css/variables.scss' as *;

.album-demo { flex: 1; min-height: 0; display: flex; flex-direction: column; }

.ws-header { padding: $maia-gap-md $maia-gap-lg; }
.ws-header__back { display: inline-flex; align-items: center; gap: $maia-gap-xs; color: $maia-color-brand; font-size: $maia-font-size-base; cursor: pointer; margin-bottom: $maia-gap-sm; }
.ws-header__main { display: flex; align-items: center; justify-content: space-between; gap: $maia-gap-lg; flex-wrap: wrap; }
.ws-header__title { display: flex; align-items: center; gap: $maia-gap-sm; font-size: $maia-font-size-lg; font-weight: 600; color: $maia-color-text-primary; }
.ws-header__contract { font-size: $maia-font-size-base; font-weight: 400; color: $maia-color-text-label; }
.ws-header__stats { display: flex; gap: $maia-gap-lg; font-size: $maia-font-size-base; color: $maia-color-text-dark; }
.ws-header__stats b { color: $maia-color-brand; }
.ws-header__ops { display: flex; gap: $maia-gap-sm; margin-left: auto; }
.ws-notice { margin: 0 $maia-gap-lg; }
.ws-tab { padding: $maia-gap-md $maia-gap-lg $maia-gap-lg; }
.ws-tab__filter { margin-bottom: $maia-gap-md; }
.ws-tab__notice { margin-bottom: $maia-gap-md; }

.day-group { margin-bottom: $maia-gap-lg; }
.day-group__head { display: flex; align-items: baseline; gap: $maia-gap-sm; margin-bottom: $maia-gap-sm; }
.day-group__day { font-size: $maia-font-size-md; font-weight: 600; color: $maia-color-text-primary; }
.day-group__count { font-size: $maia-font-size-base; color: $maia-color-text-label; }

.photo-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: $maia-gap-md; }
.photo-card { border: 1px solid $maia-color-border; border-radius: $maia-radius-base; overflow: hidden; background: $maia-color-bg-card; }
.photo-card.is-selected { border-color: $maia-color-brand; }
.photo-card__thumb { position: relative; height: 140px; display: flex; align-items: center; justify-content: center; color: $maia-color-text-dark; font-size: $maia-font-size-xl; font-weight: 600; }
.photo-card__thumb.tone-0 { background: linear-gradient(135deg, $maia-color-bg-blue, $maia-color-bg-card); }
.photo-card__thumb.tone-1 { background: linear-gradient(135deg, $maia-status-bg-green, $maia-color-bg-card); }
.photo-card__thumb.tone-2 { background: linear-gradient(135deg, $maia-status-bg-orange, $maia-color-bg-card); }
.photo-card__thumb.tone-3 { background: linear-gradient(135deg, $maia-color-bg-gray, $maia-color-bg-card); }
.photo-card__thumb.tone-4 { background: linear-gradient(135deg, $maia-status-bg-blue, $maia-status-bg-green); }
.photo-card__thumb.tone-5 { background: linear-gradient(135deg, $maia-status-bg-gray, $maia-status-bg-orange); }
.photo-card__no { letter-spacing: 2px; }
.photo-card__mark { position: absolute; top: $maia-gap-xs; left: $maia-gap-xs; padding: 2px $maia-gap-xs; border-radius: $maia-radius-sm; background: $maia-color-bg-card; font-size: $maia-font-size-xs; font-weight: 400; color: $maia-color-text-dark; }
.photo-card__check { position: absolute; top: $maia-gap-xs; right: $maia-gap-xs; }
.photo-card__meta { padding: $maia-gap-sm; }
.photo-card__tags { display: flex; flex-wrap: wrap; gap: $maia-gap-xs; margin-bottom: $maia-gap-xs; }
.photo-card__time { font-size: $maia-font-size-xs; color: $maia-color-text-label; }
.photo-card__ops { display: flex; flex-wrap: wrap; gap: $maia-gap-xs; margin-top: $maia-gap-xs; }

.section-title { font-size: $maia-font-size-md; font-weight: 600; color: $maia-color-text-primary; margin: $maia-gap-lg 0 $maia-gap-sm; }
.daily-bar { display: flex; align-items: center; gap: $maia-gap-md; flex-wrap: wrap; }
.daily-bar__hint { font-size: $maia-font-size-base; color: $maia-color-text-label; }
.rules-card { border: 1px solid $maia-color-border; border-radius: $maia-radius-base; background: $maia-color-bg-gray; padding: $maia-gap-md; }
.rules-card__title { font-size: $maia-font-size-md; font-weight: 600; color: $maia-color-text-primary; margin-bottom: $maia-gap-sm; }
.rules-card__row { display: flex; gap: $maia-gap-lg; font-size: $maia-font-size-base; color: $maia-color-text-dark; line-height: 2; }
.rules-card__row span { width: 160px; color: $maia-color-text-label; }
.rules-card__row b { font-weight: 500; color: $maia-color-text-primary; }
.checkout-footer { display: flex; align-items: center; gap: $maia-gap-md; margin-top: $maia-gap-lg; }
.checkout-footer__hint { font-size: $maia-font-size-base; color: $maia-color-text-label; }
.form-hint { font-size: $maia-font-size-base; color: $maia-color-text-label; line-height: 20px; }
.rules-table { margin-top: $maia-gap-md; }
</style>

<!-- 媒体标签同时用于 custom render 的 VNode（不携带 scoped data-v），样式需非 scoped -->
<style lang="scss">
@use '@/assets/css/variables.scss' as *;

.media-tags-cell { display: flex; flex-wrap: wrap; align-items: center; gap: $maia-gap-xs; }
.album-cell-empty { color: $maia-color-text-label; }
.media-tag {
  display: inline-flex;
  align-items: center;
  padding: 1px $maia-gap-xs;
  border-radius: $maia-radius-sm;
  font-size: $maia-font-size-xs;
  line-height: 20px;
  white-space: nowrap;
}
.media-tag--photo { background: $maia-status-bg-blue; border: 1px solid $maia-status-border-blue; color: $maia-color-brand; }
.media-tag--video { background: $maia-status-bg-orange; border: 1px solid $maia-status-border-orange; color: $maia-color-warning; }
.media-badge {
  position: absolute;
  right: $maia-gap-xs;
  bottom: $maia-gap-xs;
  padding: 1px $maia-gap-xs;
  border-radius: $maia-radius-sm;
  background: $maia-color-bg-card;
  font-size: $maia-font-size-xs;
  font-weight: 400;
  color: $maia-color-text-dark;
}
.media-badge--video { color: $maia-color-warning; }
</style>
