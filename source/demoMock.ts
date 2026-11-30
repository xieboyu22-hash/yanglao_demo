/**
 * 相册管理 Demo — 演示数据
 * 依据：用户 2026-11-26 口述的业务结构（一级功能模块 / 二级功能模块 / 三级功能模块）
 *       2026-11-30 补充：相册列表支持上传照片和视频，媒体类型加标签与筛选区分
 *
 * ⚠️ demoRules 中的数值均为演示占位值，线索来自既有材料：
 *    - 「每次发布至少 1 张、最多 10 张」：《活动工单与照片管理PRD-会议梳理稿》§4.5
 *    - 「C 端可见 20 张上限 + FIFO 替换」：相册管理/mock.ts DAILY_VISIBLE_LIMIT
 *    - 「单次最多 9 张、单张不超过 10MB」：《活动工单与照片管理PRD》§255-261（标注待确认）
 *    - 「退租精选向家属永久开放」：长者相册.vue / mock.ts
 *    - 视频大小上限：现有材料无口径，为本次新增的演示占位值，待业务确认
 * 以上口径互相冲突且未经业务确认，不作为业务规则，仅用于 demo 演示交互闭环。
 */
import { reactive } from 'vue'

/** 三级功能模块：三个场景相册 */
export type Scene = 'care' | 'activity' | 'upload'

/** 媒体类型：照片 / 视频（2026-11-30 新增） */
export type MediaType = 'photo' | 'video'

export const MEDIA_LABEL: Record<MediaType, string> = {
  photo: '照片',
  video: '视频',
}

export const SCENE_LABEL: Record<Scene, string> = {
  care: '照护工单',
  activity: '活动工单',
  upload: '纯上传',
}

/** 照片标注（照片来源标注形式） */
export const SCENE_MARK: Record<Scene, string> = {
  care: '工单形式',
  activity: '人工分拣',
  upload: '手动上传',
}

export interface DemoContract {
  id: string
  contractNo: string
  elderName: string
  roomNo: string
  /** 在住 / 退租完结 */
  status: 'living' | 'closed'
  createdAt: string
  /** 是否已创建相册（1 合同 1 相册） */
  albumCreated: boolean
}

export interface DemoPhoto {
  id: number
  contractId: string
  scene: Scene
  /** 媒体类型：照片 / 视频 */
  media: MediaType
  /** 视频时长 mm:ss（仅视频） */
  duration?: string
  /** 归属日期（时间维度到日） */
  day: string
  time: string
  /** 关联工单号（纯上传为空） */
  workOrderNo: string
  /** 精选标记 */
  featured: boolean
  /** 已加入当日推送 */
  pushed: boolean
  /** 已撤回（PC 端撤回，逻辑删除） */
  revoked: boolean
  /** 占位渐变序号，避免依赖外部图片资源 */
  tone: number
}

export interface PushRecord {
  id: number
  contractId: string
  day: string
  count: number
  operator: string
  pushTime: string
  type: '每日推送' | '退住相册推送'
}

/** 待确认口径参数（demo 可实时调整，用于演示边界校验） */
export const demoRules = reactive({
  /** 上线（发布）最少几张 */
  minPublish: 1,
  /** 每日推送张数上限（C 端可见，FIFO 替换） */
  dailyLimit: 20,
  /** 退住相册张数限制 */
  checkoutLimit: 20,
  /** 精选相册保留时间（天；0 = 长期保留） */
  featuredRetentionDays: 0,
  /** 储存周期（天；0 = 长期储存） */
  storageDays: 0,
  /** 单次上传最多几个文件 */
  uploadLimit: 9,
  /** 单张照片大小上限（MB） */
  photoSizeLimit: 10,
  /** 单个视频大小上限（MB），演示占位值，待确认 */
  videoSizeLimit: 100,
})

export const contracts = reactive<DemoContract[]>([
  { id: 'C1', contractNo: 'HT2026001', elderName: '张桂兰', roomNo: '3栋-502', status: 'living', createdAt: '2026-11-02', albumCreated: true },
  { id: 'C2', contractNo: 'HT2026002', elderName: '李建国', roomNo: '3栋-503', status: 'closed', createdAt: '2026-09-18', albumCreated: true },
  { id: 'C3', contractNo: 'HT2026003', elderName: '王秀芬', roomNo: '2栋-301', status: 'living', createdAt: '2026-11-10', albumCreated: true },
  { id: 'C4', contractNo: 'HT2026004', elderName: '陈志强', roomNo: '2栋-302', status: 'living', createdAt: '2026-11-20', albumCreated: false },
  { id: 'C5', contractNo: 'HT2026005', elderName: '周福生', roomNo: '3栋-305', status: 'closed', createdAt: '2026-08-05', albumCreated: true },
])

let photoIdSeed = 100
export const createPhotoId = () => ++photoIdSeed

/** 按场景批量造媒体；照护/活动工单带工单号，纯上传不带；视频带时长 */
function gen(
  contractId: string, scene: Scene, day: string, count: number, toneBase: number,
  featuredCount = 0, media: MediaType = 'photo',
): DemoPhoto[] {
  return Array.from({ length: count }, (_, i) => ({
    id: createPhotoId(),
    contractId,
    scene,
    media,
    duration: media === 'video' ? `00:${String(12 + i * 7).padStart(2, '0')}` : undefined,
    day,
    time: `${String(9 + i).padStart(2, '0')}:${String((i * 7) % 60).padStart(2, '0')}`,
    workOrderNo: scene === 'upload' ? '' : `${scene === 'care' ? 'ZH' : 'HD'}-${day.replace(/-/g, '')}-${String(i + 1).padStart(2, '0')}`,
    featured: i < featuredCount,
    pushed: false,
    revoked: false,
    tone: toneBase + i,
  }))
}

export const photos = reactive<DemoPhoto[]>([
  ...gen('C1', 'care', '2026-11-24', 4, 1, 2),
  ...gen('C1', 'activity', '2026-11-24', 3, 5, 1),
  ...gen('C1', 'upload', '2026-11-24', 3, 8, 1),
  ...gen('C1', 'care', '2026-11-23', 3, 11, 1),
  ...gen('C1', 'activity', '2026-11-23', 2, 14),
  ...gen('C1', 'upload', '2026-11-22', 2, 16, 1),
  // 视频样本：与照片混排，用于演示媒体标签与筛选
  ...gen('C1', 'activity', '2026-11-24', 2, 30, 1, 'video'),
  ...gen('C1', 'upload', '2026-11-23', 1, 32, 0, 'video'),
  ...gen('C2', 'care', '2026-09-17', 3, 20, 3),
  ...gen('C2', 'activity', '2026-09-16', 3, 23, 2),
  ...gen('C2', 'activity', '2026-09-16', 1, 34, 1, 'video'),
  ...gen('C3', 'care', '2026-11-24', 2, 26, 1),
  ...gen('C3', 'care', '2026-11-24', 1, 36, 0, 'video'),
])

export const pushRecords = reactive<PushRecord[]>([
  { id: 1, contractId: 'C1', day: '2026-11-23', count: 5, operator: '王社工', pushTime: '2026-11-23 18:00', type: '每日推送' },
  { id: 2, contractId: 'C2', day: '2026-09-18', count: 5, operator: '李社工', pushTime: '2026-09-18 10:30', type: '退住相册推送' },
])
