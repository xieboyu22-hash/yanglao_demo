<template>
<div class="album-workspace">
  <el-empty v-if="!canManage" description="请切换至社工查看和维护相册"/>
  <template v-else>
    <!-- 顶部页签：与药品管理一致的 NavTabs 样式 -->
    <NavTabs v-model="tab" :tabs="navTabs" class="workspace-tabs"/>

    <!-- ==================== Tab1 照片管理 ==================== -->
    <PageCard v-if="tab==='photos'" scroll-mode="inner" :body-padding="false">
      <el-form label-width="80px"><el-row :gutter="24"><el-col :xs="24" :sm="12" :lg="8"><el-form-item label="上传时间"><el-date-picker v-model="range" type="daterange" start-placeholder="开始日期" end-placeholder="结束日期" value-format="YYYY-MM-DD"/></el-form-item></el-col><el-col :xs="24" :sm="12" :lg="8"><el-form-item label="归属状态"><el-select v-model="status" placeholder="请选择归属状态"><el-option label="全部" value="all"/><el-option label="待分拣" value="pending"/><el-option label="已分拣" value="confirmed"/></el-select></el-form-item></el-col><el-col :xs="24" :sm="12" :lg="8"><el-form-item label="类型"><el-select v-model="mediaType" placeholder="请选择类型"><el-option label="全部" value="all"/><el-option label="照片" value="photo"/><el-option label="视频" value="video"/></el-select></el-form-item></el-col></el-row></el-form>
      <div class="toolbar"><div><strong>全部照片（{{ filtered.length }}）</strong><span class="muted"> 活动照片自动汇集，无需重复同步</span></div><div><el-button @click="legacy">旧版原型参考</el-button><el-button type="primary" @click="openUpload">上传照片/视频</el-button></div></div>
      <div class="source-row">
        <span class="source-label">来源</span>
        <div class="kind-cards">
          <button class="kind-card" :class="{ on: photoKinds === 'care' }" @click="toggleKind('care')">照护工单</button>
          <button class="kind-card" :class="{ on: photoKinds === 'activity' }" @click="toggleKind('activity')">活动工单</button>
          <button class="kind-card" :class="{ on: photoKinds === 'upload' }" @click="toggleKind('upload')">自主上传</button>
        </div>
        <template v-if="photoKinds === 'activity'">
          <span class="source-label">来源活动</span>
          <el-select v-model="activityKinds" multiple filterable collapse-tags collapse-tags-tooltip :max-collapse-tags="3" :suffix-icon="Search" placeholder="请选择来源活动" style="width: 280px" @change="handleActivityChange">
            <el-option value="ALL" label="全选"/>
            <el-option v-for="a in activeActivities" :key="a.id" :value="a.id" :label="a.name"/>
          </el-select>
        </template>
      </div>
      <div class="summary">浏览照片，仅更正错误归属；AI建议需确认后才能供长者相册选用。未识别照片保留在照片库。</div>
      <div v-if="selection.length" class="batch"><span>已选 {{ selection.length }} 张</span><el-button @click="openAssociation(selection)">批量关联长者</el-button><el-button @click="deleteSelected">批量删除</el-button><el-button link @click="selection=[]">取消选择</el-button></div>
      <el-empty v-if="!filtered.length" description="暂无照片"/>
      <div class="photo-grid"><article v-for="p in currentPage" :key="p.key"><div class="image"><el-image :src="p.src" :preview-src-list="currentPage.map(x=>x.src)" :initial-index="currentPage.indexOf(p)" fit="cover"/><el-tag class="status" :type="p.elders.length?'success':'warning'">{{ p.elders.length?'已分拣':'待分拣' }}</el-tag><span v-if="isVideo(p)" class="video-corner" title="视频"><i class="play-triangle"/></span><el-checkbox class="selection" v-model="selection" :value="p.key" :aria-label="'选择照片 '+p.label"/></div><div class="body"><span class="source">{{ sourceLabel(p.activityName) }}</span><span class="muted">{{ p.uploader }} · {{ p.time }}</span><div class="elder-line"><span class="elder-label">长者：</span><el-button link type="primary" @click="openAssociation([p.key])">{{ (p.elders.length?p.elders:p.suggestions||[]).join('、')||'选择长者' }}</el-button><el-tag v-if="!p.elders.length&&p.suggestions?.length" size="small">AI识别</el-tag><el-button v-if="!p.elders.length&&p.suggestions?.length" link type="primary" @click="confirmOne(p)">确认</el-button></div><el-button class="delete-link" link type="danger" @click="deletePhotos([p.key])">删除照片</el-button></div></article></div>
      <el-pagination v-model:current-page="page" v-model:page-size="size" :total="filtered.length" :page-sizes="[10,20,50,100]" layout="total, sizes, prev, pager, next, jumper"/>
    </PageCard>

    <!-- ==================== Tab2 长者相册（药品管理式布局） ==================== -->
    <PageCard v-else tabbed scroll-mode="inner" body-padding>
      <div class="album-body">
        <!-- 左侧：长者列表 -->
        <aside class="elder-panel">
          <div class="project-switch">
            <el-select v-model="albumProject" size="small" style="width: 100%">
              <el-option v-for="p in projectList" :key="p" :label="p" :value="p" />
            </el-select>
          </div>
          <div class="panel-header"><span class="panel-title">长者列表</span></div>
          <div class="panel-filter">
            <el-input v-model="albumSearch" size="small" placeholder="搜索房间 / 姓名" clearable :prefix-icon="Search" />
            <div class="quick-filters">
              <button class="qf-chip" :class="{ on: !albumTags.size }" @click="albumTags = new Set()">全部</button>
              <button v-for="t in ALBUM_TAGS" :key="t" class="qf-chip" :class="{ on: albumTags.has(t) }" @click="toggleAlbumTag(t)">{{ t }}</button>
            </div>
          </div>
          <div class="panel-tree">
            <div v-for="group in albumElderTree" :key="group.floor" class="floor-group">
              <div class="floor-label" @click="toggleFloor(group.floor)">
                <el-icon class="floor-arrow" :class="{ collapsed: collapsedFloors.has(group.floor) }"><ArrowDown /></el-icon>
                <span>{{ group.floor }}</span>
              </div>
              <div v-show="!collapsedFloors.has(group.floor)" class="floor-children">
                <div
                  v-for="e in group.elders" :key="e.id"
                  class="elder-item" :class="{ active: historyElder === e.name }"
                  @click="openHistory(e.name)"
                >
                  <span class="bed-chip">{{ e.bedNo }}</span>
                  <span class="elder-name">{{ e.name }}</span>
                </div>
              </div>
            </div>
            <el-empty v-if="!albumElderTree.length" description="暂无符合条件的长者" :image-size="60" />
          </div>
        </aside>

        <!-- 右侧：长者相册（历史全部内容，可勾选推送） -->
        <main v-if="currentElderInfo" class="workspace-panel">
          <div class="elder-info-card">
            <div class="card-actions"><el-button @click="handleViewArchive">查看客户档案</el-button></div>
            <div class="info-avatar">{{ currentElderInfo.name.charAt(0) }}</div>
            <div class="info-main">
              <div class="info-line1">
                <span class="info-name">{{ currentElderInfo.name }}</span>
                <span class="info-sub">{{ currentElderInfo.gender }} · {{ currentElderInfo.age }}岁</span>
              </div>
              <div class="info-line2">
                <span>{{ bedFullText(currentElderInfo) }}</span>
                <span class="info-divider"></span>
                <span>照护{{ currentElderInfo.careLevel }}</span>
              </div>
            </div>
          </div>

          <div class="album-toolbar">
            <div class="toolbar-left">
              <el-input v-model="historySearch" placeholder="搜索来源 / 文件名" clearable :prefix-icon="Search" style="width: 240px" />
              <el-select v-model="historyStatus" style="width: 130px"><el-option label="全部" value="all"/><el-option label="已精选" value="featured"/><el-option label="已推送" value="pushed"/><el-option label="未推送" value="unpushed"/></el-select>
              <el-button type="primary" @click="noop">查询</el-button>
              <el-button @click="historySearch='';historyStatus='all'">重置</el-button>
            </div>
            <div class="toolbar-right">
              <el-button @click="openDirectUpload">上传照片/视频</el-button>
              <el-button @click="openAlbumDialog('pushed')">查看推送相册</el-button>
              <el-button @click="openAlbumDialog('featured')">查看精选相册</el-button>
              <el-button type="primary" @click="featureAll">一键精选</el-button>
              <el-button type="primary" @click="pushAll">一键推送</el-button>
            </div>
          </div>

          <div v-if="historySelection.length" class="batch">
            <span>已选 {{ historySelection.length }} 个（照片 {{ selectedKinds.photo }} · 视频 {{ selectedKinds.video }}）</span>
            <el-button link @click="historySelection=[]">取消选择</el-button>
          </div>

          <div class="history-scroll">
            <div v-for="g in historyPageGroups" :key="g.day" class="history-group">
              <div class="history-group__head"><strong>{{ g.day }}</strong><span class="muted">{{ g.list.length }} 个（照片 {{ g.list.filter(x=>!isVideo(x)).length }} · 视频 {{ g.list.filter(x=>isVideo(x)).length }}）</span></div>
              <div class="photo-grid">
                <article v-for="p in g.list" :key="p.key">
                  <div class="image">
                    <el-image :src="p.src" fit="cover" :preview-src-list="[p.src]"/>
                    <div class="status-group">
                      <el-tag v-if="isFeatured(p)" type="warning">已精选</el-tag>
                      <el-tag v-if="isPushed(p)" type="success">已推送</el-tag>
                    </div>
                    <span v-if="isVideo(p)" class="video-corner" title="视频"><i class="play-triangle"/></span>
                    <el-checkbox class="selection" :model-value="historySelection.includes(p.key)" @change="toggleHistorySelect(p.key)" :aria-label="'选择 '+p.label"/>
                  </div>
                  <div class="body">
                    <span class="source">{{ sourceLabel(p.activityName) }}</span>
                    <span class="muted">{{ p.uploader }} · {{ p.time }}</span>
                    <div class="elder-line">
                      <el-popover placement="top" :width="140" trigger="click">
                        <template #reference><el-button link type="primary" size="small">设置标签</el-button></template>
                        <div class="tag-editor">
                          <el-checkbox :model-value="isFeatured(p)" @change="(v:any)=>toggleTag(p,'featured',!!v)">已精选</el-checkbox>
                          <el-checkbox :model-value="isPushed(p)" @change="(v:any)=>toggleTag(p,'pushed',!!v)">已推送</el-checkbox>
                        </div>
                      </el-popover>
                      <el-button v-if="isFeatured(p)" link type="warning" size="small" @click="removeFeatured(p)">从精选相册移除</el-button>
                      <el-button v-if="isPushed(p)" link type="danger" size="small" @click="removePushed(p)">从推送相册移除</el-button>
                    </div>
                  </div>
                </article>
              </div>
            </div>
            <el-empty v-if="!historyFiltered.length" description="暂无相册内容，可先在照片管理中关联长者"/>
          </div>
          <el-pagination v-model:current-page="historyPageNo" v-model:page-size="historySize" :total="historyFiltered.length" :page-sizes="[12,24,48]" layout="total, sizes, prev, pager, next"/>
        </main>
        <main v-else class="workspace-panel"><el-empty description="请在左侧选择长者"/></main>
      </div>
    </PageCard>

    <!-- ==================== 弹窗 ==================== -->
    <el-dialog v-model="associationDialog" :title="associationKeys.length>1?'批量关联长者':'关联长者'" width="640px" align-center append-to-body>
    <div v-if="associationKeys.length===1&&associationPhoto" class="assoc-photo">
      <el-image :src="associationPhoto.src" fit="contain" :preview-src-list="[associationPhoto.src]" class="assoc-photo__img"/>
      <div class="assoc-photo__meta muted">{{ associationPhoto.activityName }} · {{ associationPhoto.uploader }} · {{ associationPhoto.time }}</div>
    </div>
    <div v-else-if="associationKeys.length>1" class="assoc-thumbs">
      <el-image v-for="p in associationThumbs" :key="p.key" :src="p.src" fit="cover" class="assoc-thumbs__img"/>
      <span class="muted">已选 {{ associationKeys.length }} 张照片</span>
    </div>
    <p>保存后即确认归属。{{ associationKeys.length>1?'所选长者追加到每张照片，保留已有关联。':'一张照片可分享给多位长者。' }}</p>
    <el-select v-model="associationNames" multiple filterable collapse-tags collapse-tags-tooltip :max-collapse-tags="3" :suffix-icon="Search" placeholder="请选择长者（可搜索、可全选）" style="width:100%" @change="handleAssociationChange">
      <el-option value="ALL" label="全选"/>
      <el-option v-for="e in elders" :key="e.bedNo" :value="e.name" :label="e.name+'（'+e.bedNo+'）'"/>
    </el-select>
    <template #footer><el-button @click="associationDialog=false">取消</el-button><el-button type="primary" @click="saveAssociation">保存</el-button></template>
  </el-dialog>
    <el-dialog v-model="publishedDialog" :title="albumDialogTitle" width="760px" align-center append-to-body>
      <div v-if="publishedAlbumList.length" class="published-list">
        <div v-for="g in publishedAlbumList" :key="g.day" class="published-day">
          <div class="published-day__head"><strong>{{ g.day }}</strong><span class="muted">上传系统于 {{ g.time }} · 共 {{ g.items.length }} 个（照片 {{ g.items.filter(x=>!isVideo(x)).length }} · 视频 {{ g.items.filter(x=>isVideo(x)).length }}）</span></div>
          <div class="published-grid">
            <div v-for="p in g.items" :key="p.key" class="published-thumb">
              <el-image :src="p.src" fit="cover" :preview-src-list="g.items.map(x=>x.src)" :initial-index="g.items.indexOf(p)"/>
              <span v-if="isVideo(p)" class="video-corner" title="视频"><i class="play-triangle"/></span>
            </div>
          </div>
        </div>
      </div>
      <el-empty v-else :description="albumDialogType==='featured'?'暂无精选内容，可勾选照片后点【一键精选】':'暂无推送内容，可勾选照片后点【一键推送】'"/>
      <template #footer><el-button @click="publishedDialog=false">关闭</el-button><el-button type="primary" @click="exportAlbumFromDialog">导出相册</el-button></template>
    </el-dialog>
    <el-dialog v-model="uploadDialog" title="上传照片/视频" width="480px" align-center append-to-body><el-select v-model="uploadActivity" placeholder="选择照片来源" style="width:100%"><el-option label="直接上传（无工单来源）" value="library"/><el-option v-for="a in activeActivities.filter(a=>a.dispatched)" :key="a.id" :value="a.id" :label="a.name"/></el-select><el-select v-if="uploadActivity==='library'" v-model="uploadElders" multiple filterable collapse-tags collapse-tags-tooltip :max-collapse-tags="3" :suffix-icon="Search" placeholder="关联长者（可搜索、可全选）" style="width:100%;margin-top:12px" @change="handleUploadEldersChange"><el-option value="ALL" label="全选"/><el-option v-for="e in elders" :key="e.bedNo" :value="e.name" :label="e.name+'（'+e.bedNo+'）'"/></el-select><p class="muted">系统自动记录上传时间；选择活动时保留活动来源。支持照片和视频文件。</p><input type="file" accept="image/*,video/*" multiple @change="pickUpload"/><template #footer><el-button @click="uploadDialog=false">取消</el-button><el-button type="primary" :loading="uploading" @click="upload">上传</el-button></template></el-dialog>
  </template>
</div>
</template>
<script setup lang="ts">
import {computed,ref,watch,inject,type Ref} from 'vue'
import { useMaiaConfirm } from '@/components/通用组件/useMaiaConfirm'
import {useRoute,useRouter} from 'vue-router'
import {ElMessage} from 'element-plus'
import { Search, ArrowDown } from '@element-plus/icons-vue'
import NavTabs from '@/components/通用组件/NavTabs.vue'
import PageCard from '@/components/通用组件/PageCard.vue'
import {activities as legacyActivities} from '../活动管理/mock'
import {activities,elders,albums,featured,libraryPhotos,deletionImpact,command,formatTime,type Photo} from '../活动管理/activityModel'
import { allElders, PROJECT_BAOSHAN } from '../药品管理/长者数据'
const {confirm} = useMaiaConfirm()
const currentRole=inject<Ref<string>>('currentRole',ref('social_worker'))
const canManage=computed(()=>currentRole.value==='social_worker')
/** 支持 ?tab=photos|elders 直达指定标签（原型演示用，非法值回退默认 Tab） */
function readTabQuery(key:string,allowed:string[],fallback:string){const v=new URLSearchParams(window.location.search).get(key)||'';return allowed.includes(v)?v:fallback}
const route=useRoute(),router=useRouter(),tab=ref(readTabQuery('tab',['photos','elders'],'photos')),activityKinds=ref<string[]>([]),range=ref<string[]>([]),status=ref('all'),mediaType=ref('all'),photoKinds=ref(''),page=ref(1),size=ref(20),selection=ref<string[]>([])
/** 兼容旧引用（上传默认来源 / 旧版跳转）：取第一个勾选的活动 */
const activityFilter=computed(()=>activityKinds.value[0]||'')
/** 来源卡片单选：点击选中，再点同一张取消（回到全部）；切换非活动工单时清空来源活动 */
function toggleKind(kind:string){photoKinds.value=photoKinds.value===kind?'':kind;if(photoKinds.value!=='activity')activityKinds.value=[]}
function handleActivityChange(vals:string[]){
  if(!vals.includes('ALL'))return
  const all=activeActivities.value.map(a=>a.id)
  const rest=vals.filter(v=>v!=='ALL')
  activityKinds.value=rest.length===all.length?[]:all
}
const navTabs=[{name:'photos',label:'照片管理'},{name:'elders',label:'长者相册'}]
watch(()=>route.query.activity,v=>{const id=typeof v==='string'?v:'';if(id){activityKinds.value=[id];photoKinds.value='activity';tab.value='photos'}},{immediate:true})
const activeActivities=computed(()=>activities.value.filter(a=>!a.deleted))
const allPhotos=computed(()=>[...activeActivities.value.flatMap(a=>a.photos.map(p=>({...p,key:a.id+':'+p.id,activityId:a.id,activityName:a.name}))),...libraryPhotos.value.map(p=>({...p,key:'library:'+p.id,activityId:'library',activityName:p.sourceName}))])
/** 视频判定：真实数据看文件扩展名/名称；演示数据按 id 规则标出一部分视频，便于查看效果 */
function isVideo(p:{id:number;label?:string}){const name=String(p.label||'');return /\.(mp4|mov|avi|webm)$/i.test(name)||/视频/.test(name)||Math.abs(Number(p.id))%5===0}
/** 照片类型：直接上传归自主上传；名称含照护/护理/工单归照护工单；其余活动照片归活动工单 */
function photoKind(p:{activityId:string;activityName?:string;sourceName?:string}):'care'|'activity'|'upload'{if(p.activityId==='library'||/手动上传|自主上传/.test(String(p.sourceName||'')))return 'upload';return /照护|护理|工单/.test(String(p.activityName||''))?'care':'activity'}
/** 来源显示：增值工单等照护类工单统一归入「照护工单」大类展示 */
function sourceLabel(name?:string){return String(name||'').replace('增值工单','照护工单')}
const filtered=computed(()=>allPhotos.value.filter(p=>(!activityKinds.value.length||activityKinds.value.includes(p.activityId))&&(!range.value?.length||p.time.slice(0,10)>=range.value[0]!&&p.time.slice(0,10)<=range.value[1]!)&&(status.value==='all'||(status.value==='confirmed'?p.elders.length>0:!p.elders.length))&&(mediaType.value==='all'||(mediaType.value==='video')===isVideo(p))&&(!photoKinds.value||photoKind(p)===photoKinds.value)).sort((a,b)=>b.time.localeCompare(a.time)))
watch([activityKinds,range,status,mediaType,photoKinds,size],()=>{page.value=1;selection.value=[]})
watch(()=>photoKinds.value.includes('activity'),on=>{if(!on)activityKinds.value=[]})
const currentPage=computed(()=>filtered.value.slice((page.value-1)*size.value,page.value*size.value))
async function updatePhotos(rows:typeof allPhotos.value){for(const id of new Set(rows.map(p=>p.activityId))){const photos=rows.filter(p=>p.activityId===id).map(({key,activityId,activityName,...p})=>p);await command({type:id==='library'?'libraryPhotos':'photos',id,photos,updateOnly:true})}}
/** 单张确认：一次只确认一张照片的 AI 识别归属 */
async function confirmOne(p:typeof allPhotos.value[number]){
  if(!p.suggestions?.length)return
  await updatePhotos([{...p,elders:[...p.suggestions],suggestions:[]}])
  ElMessage.success('已确认 1 张照片归属')
}
const associationDialog=ref(false),associationKeys=ref<string[]>([]),associationNames=ref<string[]>([])
function openAssociation(keys:string[]){associationKeys.value=keys;const p=allPhotos.value.find(p=>p.key===keys[0]);associationNames.value=keys.length===1?[...(p?.elders.length?p.elders:p?.suggestions||[])]:[];associationDialog.value=true}
const associationPhoto=computed(()=>associationKeys.value.length===1?allPhotos.value.find(p=>p.key===associationKeys.value[0])||null:null)
const associationThumbs=computed(()=>allPhotos.value.filter(p=>associationKeys.value.includes(p.key)).slice(0,6))
/** 「全选」选项：未全选时点击 → 全选；已全选时点击 → 清空 */
function handleAssociationChange(vals:string[]){
  if(!vals.includes('ALL'))return
  const all=elders.map(e=>e.name)
  const rest=vals.filter(v=>v!=='ALL')
  associationNames.value=rest.length===all.length?[]:all
}
async function saveAssociation(){if(associationKeys.value.length>1&&!associationNames.value.length)return ElMessage.warning('请选择长者');const rows=allPhotos.value.filter(p=>associationKeys.value.includes(p.key)).map(p=>({...p,elders:associationKeys.value.length>1?[...new Set([...p.elders,...associationNames.value])]:[...associationNames.value],suggestions:[]}));await updatePhotos(rows);associationDialog.value=false;selection.value=[];ElMessage.success('长者归属已保存')}
async function deletePhotos(keys: string[]) {
  const targets = allPhotos.value.filter(photo => keys.includes(photo.key))
  if (!targets.length) return
  const message = '确认删除所选的 ' + targets.length + ' 张照片？' + deletionImpact(keys, targets.flatMap(photo => photo.elders))
  try {
    await confirm({ title: '删除照片', message, confirmText: '确认删除', danger: true })
  } catch { return }
  try {
    for (const id of new Set(targets.map(photo => photo.activityId))) {
      const remove = targets.filter(photo => photo.activityId === id).map(photo => photo.id)
      await command({ type: id === 'library' ? 'libraryPhotos' : 'photos', id, remove })
    }
    selection.value = []
    ElMessage.success('照片已删除')
  } catch (error) { ElMessage.error(error instanceof Error ? error.message : '删除失败，请重试') }
}
function deleteSelected(){deletePhotos(selection.value)}
function legacy(){const id=legacyActivities.value.some(a=>a.id===activityFilter.value)?activityFilter.value:'demo-running';router.push('/activities-original/'+id+'/photos')}
const uploadElders=ref<string[]>([])
/** 上传弹窗长者「全选」选项：未全选时点击 → 全选；已全选时点击 → 清空 */
function handleUploadEldersChange(vals:string[]){
  if(!vals.includes('ALL'))return
  const all=elders.map(e=>e.name)
  const rest=vals.filter(v=>v!=='ALL')
  uploadElders.value=rest.length===all.length?[]:all
}
const uploadDialog=ref(false),uploadActivity=ref(''),uploadFiles=ref<File[]>([]),uploading=ref(false)
function openUpload(){uploadActivity.value=activityFilter.value||'library';uploadElders.value=[];uploadFiles.value=[];uploadDialog.value=true}
function openDirectUpload(){openUpload();uploadActivity.value='library';uploadElders.value=historyElder.value?[historyElder.value]:[]}
function pickUpload(e:Event){uploadFiles.value=Array.from((e.target as HTMLInputElement).files||[])}
async function upload(){if(!uploadActivity.value||!uploadFiles.value.length)return ElMessage.warning('请选择活动和照片/视频');uploading.value=true;try{const photos:Photo[]=await Promise.all(uploadFiles.value.map(async(f,i)=>({id:Date.now()+i,label:f.name,time:formatTime(Date.now()),uploader:'林晓',src:await new Promise<string>((ok,no)=>{const r=new FileReader();r.onload=()=>ok(String(r.result));r.onerror=no;r.readAsDataURL(f)}),elders:uploadActivity.value==='library'?[...uploadElders.value]:[],...(uploadActivity.value==='library'?{sourceName:'手动上传'}:{})})));await command({type:uploadActivity.value==='library'?'libraryPhotos':'photos',id:uploadActivity.value,photos});uploadDialog.value=false;ElMessage.success('照片/视频已上传')}catch{ElMessage.error('上传失败，本次未保存')}finally{uploading.value=false}}
const confirmedFor=(name:string)=>allPhotos.value.filter(p=>p.elders.includes(name))

// ==================== 长者相册（历史全部内容，维护与查看合一） ====================
const noop=()=>{}
const historyElder=ref(''),historySelection=ref<string[]>([]),historySearch=ref(''),historyStatus=ref('all'),historyPageNo=ref(1),historySize=ref(12)
/** 相册左侧名册：药品管理名册 + 照片中关联到但不在名册的长者（归入默认机构，便于演示） */
interface AlbumElderLite{ id:string; name:string; bedNo:string; floor:string; room:string; building:string; projectName:string; gender:string; age:number; careLevel:string; allergy?:string; diseases?:string }
const allAlbumElders=computed<AlbumElderLite[]>(()=>{
  const known=allElders.map(e=>({...e}))
  const knownNames=new Set(known.map(e=>e.name))
  const extra:AlbumElderLite[]=[]
  const seen=new Set<string>()
  for(const p of allPhotos.value)for(const n of p.elders){
    if(knownNames.has(n)||seen.has(n))continue
    seen.add(n)
    extra.push({id:'photo-elder-'+n,name:n,bedNo:'-',floor:'未分配床位',room:'-',building:'-',projectName:PROJECT_BAOSHAN,gender:'-',age:0,careLevel:'-'})
  }
  return [...known,...extra]
})
const projectList=[...new Set(allAlbumElders.value.map(e=>e.projectName))]
const albumProject=ref(projectList[0])
const ALBUM_TAGS=['有照片','已推送'] as const
const albumSearch=ref(''),albumTags=ref<Set<string>>(new Set())
const allFloors=[...new Set(allElders.map(e=>e.floor))]
const collapsedFloors=ref<Set<string>>(new Set())
function toggleFloor(floor:string){const s=new Set(collapsedFloors.value);s.has(floor)?s.delete(floor):s.add(floor);collapsedFloors.value=s}
function toggleAlbumTag(t:string){const s=new Set(albumTags.value);s.has(t)?s.delete(t):s.add(t);albumTags.value=s}
function bedFullText(e:{floor:string;room:string;bedNo:string}){const floorNum=e.floor.replace('层','').padStart(2,'0');const roomNum=e.room.replace('房','');return `F${floorNum}层1-${roomNum}房${e.bedNo}床`}
/** 该长者名下已推送的内容 key 集合（历次推送记录） */
function pushedSetFor(name:string){const ids=new Set<string>();for(const [key,a] of Object.entries(albums.value))if(key.startsWith(name+':'))a.ids.forEach(i=>ids.add(i));return ids}
/** 该长者名下已精选的内容 key 集合（与推送完全独立） */
function featuredSetFor(name:string){const ids=new Set<string>();for(const [key,a] of Object.entries(featured.value))if(key.startsWith(name+':'))a.ids.forEach(i=>ids.add(i));return ids}
function isPushed(p:{key:string}){return historyElder.value?pushedSetFor(historyElder.value).has(p.key):false}
function isFeatured(p:{key:string}){return historyElder.value?featuredSetFor(historyElder.value).has(p.key):false}
/** 历史全部内容 = 历次推送/精选记录 + 当前已确认归属，按时间倒序 */
function historyRows(name:string){
  const ids=new Set([...confirmedFor(name).map(p=>p.key),...pushedSetFor(name),...featuredSetFor(name)])
  return allPhotos.value.filter(p=>ids.has(p.key)).sort((a,b)=>b.time.localeCompare(a.time))
}
const albumElderTree=computed(()=>{
  const kw=albumSearch.value.trim()
  let list=allAlbumElders.value.filter(e=>e.projectName===albumProject.value)
  if(kw)list=list.filter(e=>e.name.includes(kw)||e.bedNo.includes(kw)||e.room.includes(kw))
  if(albumTags.value.size){
    list=list.filter(e=>{
      const has=historyRows(e.name).length>0
      const published=pushedSetFor(e.name).size>0
      return (albumTags.value.has('有照片')&&has)||(albumTags.value.has('已推送')&&published)
    })
  }
  const floors=[...new Set(list.map(e=>e.floor))]
  return floors.map(floor=>({floor,elders:list.filter(e=>e.floor===floor).sort((a,b)=>a.bedNo.localeCompare(b.bedNo))}))
})
function openHistory(name:string){
  historyElder.value=name;historySelection.value=[];historySearch.value='';historyStatus.value='all';historyPageNo.value=1
}
const currentElderInfo=computed(()=>allAlbumElders.value.find(e=>e.name===historyElder.value)||null)
const historyFiltered=computed(()=>historyRows(historyElder.value).filter(p=>{
  if(historySearch.value.trim()&&!p.activityName.includes(historySearch.value.trim())&&!p.label.includes(historySearch.value.trim()))return false
  if(historyStatus.value==='featured')return isFeatured(p)
  if(historyStatus.value==='pushed')return isPushed(p)
  if(historyStatus.value==='unpushed')return !isPushed(p)
  return true
}))
watch([historySearch,historyStatus,historySize],()=>{historyPageNo.value=1})
watch(allPhotos,photos=>{historySelection.value=historySelection.value.filter(key=>photos.some(p=>p.key===key))})
const historyPageList=computed(()=>historyFiltered.value.slice((historyPageNo.value-1)*historySize.value,historyPageNo.value*historySize.value))
const historyPageGroups=computed(()=>{const m=new Map<string,any[]>();for(const p of historyPageList.value){const d=p.time.slice(0,10);m.set(d,[...(m.get(d)||[]),p])};return [...m.entries()].sort((a,b)=>b[0].localeCompare(a[0])).map(([day,list])=>({day,list}))})
function toggleHistorySelect(key:string){if(pushedSetFor(historyElder.value).has(key))return;historySelection.value=historySelection.value.includes(key)?historySelection.value.filter(x=>x!==key):[...historySelection.value,key]}
const selectedKinds=computed(()=>{const rows=allPhotos.value.filter(p=>historySelection.value.includes(p.key));return{photo:rows.filter(p=>!isVideo(p)).length,video:rows.filter(p=>isVideo(p)).length}})
function albumKeyFor(name:string){return name+':'+new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Shanghai'})}
/** 相册弹窗：精选/推送两类，按日期倒序展示 */
const publishedDialog=ref(false)
const albumDialogType=ref<'featured'|'pushed'>('featured')
function openAlbumDialog(t:'featured'|'pushed'){albumDialogType.value=t;publishedDialog.value=true}
const albumDialogTitle=computed(()=>(albumDialogType.value==='featured'?'精选相册 · ':'推送相册 · ')+historyElder.value)
/** 导出相册：把弹窗内当前类型的全部内容逐张触发下载 */
function exportAlbumFromDialog(){
  const list=publishedAlbumList.value
  if(!list.length)return ElMessage.warning('暂无可导出的内容')
  const prefix=(albumDialogType.value==='featured'?'精选':'推送')+'-'+historyElder.value
  let n=0
  for(const g of list)for(const p of g.items){
    const a=document.createElement('a')
    a.href=p.src
    a.download=`${prefix}-${g.day}-${String(++n).padStart(2,'0')}${isVideo(p)?'.mp4':'.jpg'}`
    document.body.appendChild(a);a.click();a.remove()
  }
  ElMessage.success(`已触发下载 ${n} 个文件`)
}
const publishedAlbumList=computed(()=>{
  const rec=albumDialogType.value==='featured'?featured.value:albums.value
  const rows:{day:string;time:string;items:any[]}[]=[]
  for(const [key,a] of Object.entries(rec)){
    if(!key.startsWith(historyElder.value+':'))continue
    const day=key.slice(historyElder.value.length+1)
    const items=allPhotos.value.filter(p=>a.ids.includes(p.key))
    if(items.length)rows.push({day,time:a.time,items})
  }
  return rows.sort((x,y)=>y.day.localeCompare(x.day))
})
/** 一键精选：有勾选只处理勾选中未精选的；无勾选则处理当前筛选下全部未精选内容 */
async function featureAll(){
  if(!historyElder.value)return
  const featuredSet=featuredSetFor(historyElder.value)
  const pool=historyFiltered.value.filter(p=>!featuredSet.has(p.key)&&(!historySelection.value.length||historySelection.value.includes(p.key)))
  if(!pool.length)return ElMessage.warning(historySelection.value.length?'勾选的内容均已精选':'没有可精选的内容')
  const photo=pool.filter(p=>!isVideo(p)).length,video=pool.length-photo
  try{
    await confirm({title:'一键精选',message:`确认将 ${pool.length} 个内容（照片 ${photo} · 视频 ${video}）加入精选相册？精选与推送互相独立，可单独撤回。`,confirmText:'确认精选'})
  }catch{return}
  try{
    const key=albumKeyFor(historyElder.value)
    const merged=[...new Set([...(featured.value[key]?.ids||[]),...pool.map(p=>p.key)])]
    await command({type:'feature',key,value:{ids:merged,time:formatTime(Date.now())}})
    historySelection.value=[]
    ElMessage.success(`已精选 ${pool.length} 个内容`)
  }catch(error){ElMessage.error(error instanceof Error?error.message:'操作失败，请重试')}
}
/** 一键推送：有勾选只处理勾选中未推送的；无勾选则处理当前筛选下全部未推送内容 */
async function pushAll(){
  if(!historyElder.value)return
  const pushedSet=pushedSetFor(historyElder.value)
  const pool=historyFiltered.value.filter(p=>!pushedSet.has(p.key)&&(!historySelection.value.length||historySelection.value.includes(p.key)))
  if(!pool.length)return ElMessage.warning(historySelection.value.length?'勾选的内容均已推送':'没有可推送的内容')
  const photo=pool.filter(p=>!isVideo(p)).length,video=pool.length-photo
  try{
    await confirm({title:'一键推送',message:`确认将 ${pool.length} 个内容（照片 ${photo} · 视频 ${video}）推送到家属端？推送后家属可在小椿 APP 查看。`,confirmText:'确认推送'})
  }catch{return}
  try{
    const key=albumKeyFor(historyElder.value)
    const merged=[...new Set([...(albums.value[key]?.ids||[]),...pool.map(p=>p.key)])]
    await command({type:'publish',key,value:{ids:merged,time:formatTime(Date.now())}})
    historySelection.value=[]
    ElMessage.success(`已推送 ${pool.length} 个内容`)
  }catch(error){ElMessage.error(error instanceof Error?error.message:'推送失败，请重试')}
}
/** 卡片上直接设置标签：精选/推送可同时勾选，互不影响 */
async function toggleTag(p:{key:string},kind:'featured'|'pushed',on:boolean){
  const store=kind==='featured'?featured.value:albums.value
  const cmdType=kind==='featured'?'feature':'publish'
  const label=kind==='featured'?'精选':'推送'
  try{
    if(on){
      const key=albumKeyFor(historyElder.value)
      const merged=[...new Set([...(store[key]?.ids||[]),p.key])]
      await command({type:cmdType,key,value:{ids:merged,time:formatTime(Date.now())}})
    }else{
      const keys=Object.entries(store).filter(([k,a])=>k.startsWith(historyElder.value+':')&&a.ids.includes(p.key)).map(([k])=>k)
      for(const key of keys){
        const rest=(store[key]!.ids).filter(i=>i!==p.key)
        await command({type:cmdType,key,value:{ids:rest,time:store[key]!.time}})
      }
    }
    ElMessage.success(on?`已设为${label}`:`已取消${label}`)
  }catch(error){ElMessage.error(error instanceof Error?error.message:'操作失败，请重试')}
}
/** 撤回精选：仅从精选记录移除，不影响推送状态（二次确认） */
async function removeFeatured(p:{key:string}){
  const keys=Object.entries(featured.value).filter(([k,a])=>k.startsWith(historyElder.value+':')&&a.ids.includes(p.key)).map(([k])=>k)
  if(!keys.length)return
  try{
    await confirm({title:'取消精选',message:'确认将该内容从精选相册中移除？不影响其推送状态，内容仍保留在相册库。',confirmText:'确认取消',danger:true})
  }catch{return}
  try{
    for(const key of keys){
      const rest=(featured.value[key]!.ids).filter(i=>i!==p.key)
      await command({type:'feature',key,value:{ids:rest,time:featured.value[key]!.time}})
    }
    ElMessage.success('已取消精选')
  }catch(error){ElMessage.error(error instanceof Error?error.message:'操作失败，请重试')}
}
/** 撤回推送：仅从推送记录移除，不影响精选状态（二次确认，不删除照片本身） */
async function removePushed(p:{key:string}){
  const keys=Object.entries(albums.value).filter(([k,a])=>k.startsWith(historyElder.value+':')&&a.ids.includes(p.key)).map(([k])=>k)
  if(!keys.length)return
  try{
    await confirm({title:'撤回推送',message:'确认撤回该内容的推送？家属端将不再展示，不影响其精选状态，内容仍保留在相册库。',confirmText:'确认撤回',danger:true})
  }catch{return}
  try{
    for(const key of keys){
      const rest=(albums.value[key]!.ids).filter(i=>i!==p.key)
      await command({type:'publish',key,value:{ids:rest,time:albums.value[key]!.time}})
    }
    ElMessage.success('已撤回推送')
  }catch(error){ElMessage.error(error instanceof Error?error.message:'撤回失败，请重试')}
}
function handleViewArchive(){if(currentElderInfo.value)router.push('/customer/detail/'+currentElderInfo.value.id)}
function exportHistory(name:string){
  const rows=historyRows(name)
  if(!rows.length)return ElMessage.warning('暂无历史相册内容，无法导出')
  const esc=(s:unknown)=>'"'+String(s??'').replace(/"/g,'""')+'"'
  const lines=[['归属日期','来源','上传时间','上传者','类型','文件','关联长者','精选状态','推送状态'].map(esc).join(','),...rows.map(p=>[p.time.slice(0,10),p.activityName,p.time,p.uploader,isVideo(p)?'视频':'照片',p.label,p.elders.join('、'),isFeatured(p)?'已精选':'未精选',isPushed(p)?'已推送':'未推送'].map(esc).join(','))]
  const url=URL.createObjectURL(new Blob(['\ufeff'+lines.join('\r\n')],{type:'text/csv;charset=utf-8'}))
  const a=document.createElement('a');a.href=url;a.download=name+' - 历史相册.csv';a.click();URL.revokeObjectURL(url)
  ElMessage.success('相册已导出')
}
</script>
<style lang="scss" scoped>
@use '@/assets/css/variables.scss' as *;

.album-workspace { width: 100%; min-height: 0; }

/* ==================== 左侧长者面板（与药品管理一致） ==================== */
.album-body {
  flex: 1;
  min-height: 0;
  display: flex;
  gap: $maia-gap-md;
  height: 100%;
}

.elder-panel {
  width: 236px;
  flex-shrink: 0;
  display: flex;
  flex-direction: column;
  background: $maia-color-bg-card;
  border: 1px solid $maia-color-border;
  border-radius: $maia-radius-lg;
  box-shadow: $maia-shadow-sm;
  overflow: hidden;

  .project-switch {
    padding: $maia-gap-md $maia-gap-md $maia-gap-sm;
    :deep(.el-select__wrapper) { font-weight: $maia-font-weight-medium; }
  }

  .panel-header {
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: $maia-gap-sm $maia-gap-md;
    .panel-title { font-size: $maia-font-size-base; font-weight: $maia-font-weight-bold; color: $maia-color-text-primary; }
  }

  .panel-filter {
    padding: 0 $maia-gap-md $maia-gap-sm;
    border-bottom: 1px solid $maia-color-border;

    .quick-filters { display: flex; flex-wrap: nowrap; gap: $maia-gap-xs; margin-top: $maia-gap-xs; }

    .qf-chip {
      height: 24px;
      padding: 0 $maia-gap-sm;
      border: none;
      border-radius: $maia-radius-sm;
      background: $maia-color-bg-table-header;
      font-size: $maia-font-size-xs;
      color: $maia-color-text-label;
      cursor: pointer;
      white-space: nowrap;
      flex-shrink: 0;

      &.on {
        background: $maia-color-bg-blue;
        color: $maia-color-brand;
        font-weight: $maia-font-weight-medium;
        box-shadow: inset 0 0 0 1px $maia-color-brand;
      }
    }
  }

  .panel-tree { flex: 1; overflow-y: auto; padding: $maia-gap-xs; }

  .floor-group {
    margin-bottom: $maia-gap-xs;

    .floor-label {
      display: flex;
      align-items: center;
      gap: 4px;
      padding: 6px $maia-gap-xs;
      font-size: $maia-font-size-xs;
      font-weight: $maia-font-weight-bold;
      color: $maia-color-text-label;
      letter-spacing: 1px;
      cursor: pointer;
      user-select: none;
      border-radius: $maia-radius-sm;
      &:hover { color: $maia-color-brand; }
      .floor-arrow { font-size: 12px; transition: transform 0.2s; &.collapsed { transform: rotate(-90deg); } }
    }

    .floor-children { padding-left: $maia-gap-xs; }

    .elder-item {
      display: flex;
      align-items: center;
      flex-wrap: nowrap;
      gap: $maia-gap-xs;
      padding: 7px $maia-gap-xs;
      margin-bottom: 2px;
      border-radius: $maia-radius-base;
      overflow: hidden;
      font-size: $maia-font-size-base;
      color: $maia-color-text-dark;
      cursor: pointer;
      transition: all 0.15s;

      &:hover { background: rgba($maia-color-brand, 0.05); }

      &.active {
        background: rgba($maia-color-brand, 0.1);
        .bed-chip { background: $maia-color-brand; color: #fff; }
        .elder-name { color: $maia-color-brand; font-weight: $maia-font-weight-medium; }
      }

      .bed-chip {
        flex-shrink: 0;
        min-width: 44px;
        text-align: center;
        padding: 2px 6px;
        border-radius: $maia-radius-sm;
        background: $maia-color-bg-table-header;
        font-size: $maia-font-size-xs;
        font-weight: $maia-font-weight-medium;
        color: $maia-color-text-dark;
        font-variant-numeric: tabular-nums;
        transition: all 0.15s;
      }

      .elder-name { flex: 1; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
    }
  }
}

/* ==================== 右侧工作区 ==================== */
.workspace-panel {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  background: $maia-color-bg-card;
  border: 1px solid $maia-color-border;
  border-radius: $maia-radius-lg;
  box-shadow: $maia-shadow-sm;
  overflow: hidden;
}

/* ==================== 长者信息卡（与药品管理一致） ==================== */
.elder-info-card {
  position: relative;
  display: flex;
  align-items: center;
  gap: $maia-gap-md;
  margin: $maia-gap-md $maia-gap-md 0;
  padding: $maia-gap-md $maia-gap-lg;
  border-radius: $maia-radius-lg;
  background: linear-gradient(135deg, rgba($maia-color-brand, 0.06) 0%, rgba($maia-color-brand, 0.02) 100%);
  border: 1px solid rgba($maia-color-brand, 0.12);

  .card-actions {
    position: absolute;
    top: 10px;
    right: $maia-gap-md;
    display: flex;
    gap: $maia-gap-sm;
    .el-button { font-size: $maia-font-size-base; margin-left: 0; }
  }

  .info-avatar {
    flex-shrink: 0;
    width: 48px;
    height: 48px;
    border-radius: 50%;
    background: linear-gradient(135deg, $maia-color-brand, #5B8CFF);
    color: #fff;
    font-size: $maia-font-size-lg;
    font-weight: $maia-font-weight-bold;
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: 0 2px 8px rgba($maia-color-brand, 0.25);
  }

  .info-main {
    flex: 1;
    min-width: 0;
    display: flex;
    flex-direction: column;
    gap: 4px;

    .info-line1 {
      display: flex;
      align-items: center;
      gap: $maia-gap-sm;
      flex-wrap: wrap;
      .info-name { font-size: $maia-font-size-lg; font-weight: $maia-font-weight-bold; color: $maia-color-text-primary; }
      .info-sub { font-size: $maia-font-size-base; color: $maia-color-text-label; }
    }

    .info-line2 {
      display: flex;
      align-items: center;
      gap: $maia-gap-sm;
      margin-top: 5px;
      font-size: $maia-font-size-xs;
      color: $maia-color-text-dark;
      .danger-text { color: $maia-color-danger; font-weight: $maia-font-weight-medium; }
      .info-divider { width: 1px; height: 10px; background: $maia-color-border; }
    }
  }
}

/* ==================== 工具栏 ==================== */
.album-toolbar {
  display: flex;
  align-items: center;
  justify-content: space-between;
  min-height: $maia-input-height;
  margin: $maia-gap-md $maia-gap-md 0;
  flex-wrap: wrap;
  gap: $maia-gap-sm;

  .toolbar-left,
  .toolbar-right { display: flex; align-items: center; gap: $maia-gap-sm; flex-wrap: wrap; }
}

/* ==================== 历史内容区 ==================== */
.history-scroll { flex: 1; min-height: 0; overflow-y: auto; padding: $maia-gap-md; }

.history-group { margin-bottom: $maia-gap-lg; }
.history-group__head { display: flex; align-items: baseline; gap: $maia-gap-sm; margin-bottom: $maia-gap-sm;
  strong { font-size: $maia-font-size-md; color: $maia-color-text-primary; } }

.photo-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(200px, 1fr)); gap: $maia-gap-md; }
.photo-grid article { border: 1px solid $maia-color-border; border-radius: $maia-radius-lg; overflow: hidden; background: $maia-color-bg-card; }
.image { height: 150px; position: relative; }
.image .el-image { width: 100%; height: 100%; }
.status { position: absolute; top: $maia-gap-sm; left: $maia-gap-sm; }
.status-group { position: absolute; top: $maia-gap-sm; left: $maia-gap-sm; display: flex; gap: $maia-gap-xs; }
.selection { position: absolute; right: $maia-gap-sm; top: $maia-gap-xs; background: $maia-color-bg-card; border-radius: $maia-radius-sm; padding: 0 4px; }
.body { display: flex; flex-direction: column; align-items: flex-start; gap: 6px; padding: $maia-gap-md; }
.source { font-weight: $maia-font-weight-medium; color: $maia-color-text-primary; }
.muted { font-size: $maia-font-size-xs; color: $maia-color-text-label; }
/* 标签设置面板 */
.tag-editor { display: flex; flex-direction: column; gap: $maia-gap-sm; }
/* 分拣行：标签与选择按钮同字号、同行居中对齐 */
.elder-line { display: flex; align-items: center; gap: $maia-gap-xs; min-height: 24px; font-size: $maia-font-size-base; line-height: 24px; }
.elder-line .elder-label { flex-shrink: 0; color: $maia-color-text-dark; font-size: $maia-font-size-base; }
.elder-line .el-button { margin-left: 0; padding: 0; height: auto; font-size: $maia-font-size-base; line-height: 24px; white-space: normal; text-align: left; }
.delete-link { margin-left: 0; padding: 0; height: auto; font-size: $maia-font-size-base; line-height: 24px; color: $maia-color-danger; }
.delete-link:hover, .delete-link:focus { color: $maia-color-danger; opacity: 0.8; }

/* 历史相册弹窗：按日分组的已发布内容网格 */
.published-day + .published-day { margin-top: $maia-gap-md; }
.published-day__head { display: flex; align-items: center; gap: $maia-gap-sm; margin-bottom: $maia-gap-sm; }
.published-grid { display: grid; grid-template-columns: repeat(6, 1fr); gap: $maia-gap-sm; }
.published-thumb { position: relative; aspect-ratio: 1; border-radius: $maia-radius-sm; overflow: hidden; }
.published-thumb .el-image { width: 100%; height: 100%; display: block; }

/* 关联长者弹窗：照片大图 + 搜索复选框列表 */
.assoc-photo { display: flex; flex-direction: column; align-items: center; gap: $maia-gap-sm; margin-bottom: $maia-gap-md; }
.assoc-photo__img { width: 100%; height: 240px; border-radius: $maia-radius-lg; background: $maia-color-bg-gray; }
.assoc-photo__meta { font-size: $maia-font-size-xs; }
.assoc-thumbs { display: flex; align-items: center; gap: $maia-gap-sm; flex-wrap: wrap; margin-bottom: $maia-gap-md; }
.assoc-thumbs__img { width: 72px; height: 72px; border-radius: $maia-radius-base; }

.video-corner { position: absolute; right: $maia-gap-sm; bottom: $maia-gap-sm; width: 28px; height: 28px; border-radius: 50%; background: var(--el-text-color-secondary); display: flex; align-items: center; justify-content: center; box-shadow: 0 1px 3px var(--el-border-color); }
.play-triangle { display: block; width: 0; height: 0; border-left: 9px solid var(--el-bg-color); border-top: 6px solid transparent; border-bottom: 6px solid transparent; margin-left: 2px; }

.batch { margin: 0 $maia-gap-md; padding: $maia-gap-sm $maia-gap-md; background: $maia-color-bg-blue; border-radius: $maia-radius-base; display: flex; gap: $maia-gap-md; align-items: center; font-size: $maia-font-size-base; color: $maia-color-text-dark; }

/* ==================== 照片管理 Tab（原有） ==================== */
.toolbar { display: flex; justify-content: space-between; gap: 16px; align-items: center; margin: 16px 0; flex-wrap: wrap; }
.toolbar > div { display: flex; align-items: center; gap: 10px; flex-wrap: wrap; }
.toolbar strong { color: $maia-color-text-primary; }
.summary { margin: 0 16px 16px; padding: 12px 16px; background: $maia-color-bg-gray; border-radius: $maia-radius-base; font-size: $maia-font-size-xs; color: $maia-color-text-dark; }
/* 来源筛选行：位于「全部照片」下方，卡片样式对齐 PanelTabs type="card"（页面生成规范） */
.source-row {
  display: flex;
  align-items: flex-end;
  gap: $maia-gap-md;
  margin: 0 16px $maia-gap-md;
  flex-wrap: wrap;
  border-bottom: 1px solid $maia-color-border;
}
.source-label { flex-shrink: 0; width: 70px; text-align: right; font-size: $maia-font-size-base; color: $maia-color-text-dark; padding-bottom: 10px; }
.photo-grid .body .elder-line .el-button { white-space: normal; height: auto; text-align: left; line-height: 20px; }
.el-pagination { margin: 16px; justify-content: flex-end; display: flex; }
.el-select, .el-date-editor { width: 100%; }
.source-row .el-select { width: 280px; flex-shrink: 0; }
/* 卡片页签：与 PanelTabs type="card" 同一口径（选中白底蓝字加粗，::after 白条压住行底分隔线） */
.kind-cards { display: flex; gap: $maia-gap-md; }
.kind-card {
  position: relative;
  height: 35px;
  min-width: 78px;
  padding: 0 16px;
  border: 1px solid $maia-color-border;
  border-bottom: none;
  border-radius: $maia-radius-sm $maia-radius-sm 0 0;
  background: $maia-color-bg-gray;
  font-size: $maia-font-size-base;
  color: $maia-color-text-dark;
  cursor: pointer;
  transition: color 0.2s, background-color 0.2s, border-color 0.2s;

  &:hover { color: $maia-color-brand; background: $maia-color-bg-card; }

  &.on {
    color: $maia-color-brand;
    font-weight: $maia-font-weight-bold;
    background: $maia-color-bg-card;

    &::after {
      content: '';
      position: absolute;
      bottom: -1px;
      left: 0;
      right: 0;
      height: 1px;
      background: $maia-color-bg-card;
    }
  }
}
</style>
