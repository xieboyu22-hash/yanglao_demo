/**
 * 相册管理 — 原型 Mock 数据
 * 依据：相册管理PRD V1.3（F-01 相册管理：长者列表页 L1 + 长者相册页 L2）
 *
 * 说明：photoStore 为全局响应式存储，L1 列表统计与 L2 相册操作共享同一数据源，
 *       在 L2 完成分拣/删除后返回 L1，待分拣角标/今日可见数实时刷新（对齐 PRD §4.2.2 交互逻辑4）。
 */
import { reactive } from 'vue'

export interface ElderInfo {
  id: number
  name: string
  /** 房间号，如 502 */
  roomNo: string
  /** 楼栋，如 3栋 */
  building: string
  /** 在住状态：living=在住 / checked_out=已退租 */
  livingStatus: 'living' | 'checked_out'
}

export type PhotoSource = 'upload' | 'workorder'

export interface AlbumPhoto {
  id: number
  elderId: number
  url: string
  /** 来源：upload=运营上传 / workorder=工单拍照 */
  source: PhotoSource
  /** 上传时间 YYYY-MM-DD HH:mm */
  uploadTime: string
  /** 已标记 C 端可见（进入每日相册展示位，上限 20 张） */
  cVisible: boolean
  /** 已标记精选（进入退租精选相册，永久保留） */
  featured: boolean
  markedVisibleAt?: string
  markedFeaturedAt?: string
  /** 逻辑删除标记 */
  deleted?: boolean
}

/** C 端每日相册展示上限（PRD §4.1 业务规则约束） */
export const DAILY_VISIBLE_LIMIT = 20

export const elders: ElderInfo[] = [
  { id: 1, name: '张桂兰', roomNo: '502', building: '3栋', livingStatus: 'living' },
  { id: 2, name: '李建国', roomNo: '503', building: '3栋', livingStatus: 'checked_out' },
  { id: 3, name: '王秀芬', roomNo: '301', building: '2栋', livingStatus: 'living' },
  { id: 4, name: '陈志强', roomNo: '302', building: '2栋', livingStatus: 'living' },
  { id: 5, name: '刘淑华', roomNo: '201', building: '1栋', livingStatus: 'living' },
  { id: 6, name: '赵德福', roomNo: '202', building: '1栋', livingStatus: 'living' },
  { id: 7, name: '孙玉兰', roomNo: '505', building: '3栋', livingStatus: 'living' },
  { id: 8, name: '周福生', roomNo: '305', building: '2栋', livingStatus: 'checked_out' },
  { id: 9, name: '吴桂英', roomNo: '203', building: '1栋', livingStatus: 'living' },
  { id: 10, name: '郑长海', roomNo: '506', building: '3栋', livingStatus: 'living' },
  { id: 11, name: '马翠花', roomNo: '306', building: '2栋', livingStatus: 'living' },
  { id: 12, name: '高志远', roomNo: '205', building: '1栋', livingStatus: 'checked_out' },
]

let photoIdSeed = 1000
export const createPhotoId = () => ++photoIdSeed

type MarkKind = 'unsorted' | 'visible' | 'featured' | 'both'

const pad = (n: number) => String(n).padStart(2, '0')

/** 批量生成确定性照片数据（日期倒序，来源按 2:1 混合运营上传/工单拍照） */
function genPhotos(elderId: number, count: number, endDay: number, mark: MarkKind, variant: string): AlbumPhoto[] {
  return Array.from({ length: count }, (_, i) => {
    const time = `2026-07-${pad(endDay - i)} ${pad(9 + (i % 9))}:${pad(30 + (i % 30))}`
    const photo: AlbumPhoto = {
      id: createPhotoId(),
      elderId,
      url: `https://picsum.photos/seed/yl${elderId}${variant}${i}/240/240`,
      source: i % 3 === 2 ? 'workorder' : 'upload',
      uploadTime: time,
      cVisible: mark === 'visible' || mark === 'both',
      featured: mark === 'featured' || mark === 'both',
    }
    if (photo.cVisible) photo.markedVisibleAt = time
    if (photo.featured) photo.markedFeaturedAt = time
    return photo
  })
}

/**
 * 数据场景设计（覆盖 PRD 各边界态）：
 * - 张桂兰(1)：典型在住长者，待分拣5 / 可见12 / 精选4
 * - 李建国(2)/周福生(8)：已退租，仅精选相册
 * - 陈志强(4)/吴桂英(9)：零照片（空状态演示）
 * - 刘淑华(5)：全部未分拣（大角标演示）
 * - 赵德福(6)：C 端可见已满 20 张（上限提示条 + FIFO 替换演示）
 * - 高志远(12)：已退租但无精选（精选空状态 + 从照片池挑选演示）
 */
export const photoStore = reactive<Record<number, AlbumPhoto[]>>({
  1: [...genPhotos(1, 5, 29, 'unsorted', 'a'), ...genPhotos(1, 2, 26, 'featured', 'b'),
      ...genPhotos(1, 10, 24, 'visible', 'c'), ...genPhotos(1, 2, 21, 'both', 'd')],
  2: [...genPhotos(2, 6, 25, 'featured', 'a')],
  3: [...genPhotos(3, 3, 28, 'unsorted', 'a'), ...genPhotos(3, 4, 26, 'visible', 'b')],
  4: [],
  5: [...genPhotos(5, 8, 29, 'unsorted', 'a')],
  6: [...genPhotos(6, 2, 29, 'unsorted', 'a'), ...genPhotos(6, 20, 28, 'visible', 'b')],
  7: [...genPhotos(7, 1, 27, 'unsorted', 'a'), ...genPhotos(7, 2, 26, 'visible', 'b')],
  8: [...genPhotos(8, 3, 24, 'featured', 'a')],
  9: [],
  10: [...genPhotos(10, 4, 28, 'unsorted', 'a'), ...genPhotos(10, 2, 25, 'visible', 'b')],
  11: [...genPhotos(11, 1, 29, 'unsorted', 'a')],
  12: [...genPhotos(12, 2, 27, 'unsorted', 'a')],
})
