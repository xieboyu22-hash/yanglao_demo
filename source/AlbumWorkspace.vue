<template>
<PageCard><el-empty v-if="!canManage" description="请切换至社工查看和维护相册"/><template v-else>
  <PanelTabs class="workspace-tabs" style="height: auto; flex: none" type="line" v-model="tab" :tabs="[{name:'photos',label:'照片管理'},{name:'elders',label:'长者相册'}]"/>
  <template v-if="tab==='photos'">
    <el-form label-width="80px"><el-row :gutter="24"><el-col :xs="24" :sm="12" :lg="8"><el-form-item label="上传时间"><el-date-picker v-model="range" type="daterange" start-placeholder="开始日期" end-placeholder="结束日期" value-format="YYYY-MM-DD"/></el-form-item></el-col><el-col :xs="24" :sm="12" :lg="8"><el-form-item label="归属状态"><el-select v-model="status" placeholder="请选择归属状态"><el-option label="全部" value="all"/><el-option label="待分拣" value="pending"/><el-option label="已分拣" value="confirmed"/></el-select></el-form-item></el-col><el-col :xs="24" :sm="12" :lg="8"><el-form-item label="类型"><el-select v-model="mediaType" placeholder="请选择类型"><el-option label="全部" value="all"/><el-option label="照片" value="photo"/><el-option label="视频" value="video"/></el-select></el-form-item></el-col><el-col v-if="photoKinds.includes('activity')" :xs="24" :sm="24" :lg="24"><el-form-item label="来源活动"><el-select v-model="activityFilter" placeholder="请选择来源活动" clearable filterable><el-option v-for="a in activeActivities" :key="a.id" :value="a.id" :label="a.name"/></el-select></el-form-item></el-col><el-col :xs="24" :sm="24" :lg="12"><el-form-item label="来源"><el-checkbox-group v-model="photoKinds" class="kind-checkboxes"><el-checkbox value="care">照护工单</el-checkbox><el-checkbox value="activity">活动工单</el-checkbox><el-checkbox value="upload">自主上传</el-checkbox></el-checkbox-group></el-form-item></el-col></el-row></el-form>
    <div class="toolbar"><div><strong>全部照片（{{ filtered.length }}）</strong><span class="muted"> 活动照片自动汇集，无需重复同步</span></div><div><el-button @click="legacy">旧版原型参考</el-button><el-button @click="runAI" :disabled="!unconfirmed.length">AI自动分拣</el-button><el-button type="primary" :disabled="!pageSuggestions.length" @click="confirmPage">确认本页识别结果（{{ pageSuggestions.length }}）</el-button><el-button @click="openUpload">上传照片/视频</el-button></div></div>
    <div class="summary">浏览照片，仅更正错误归属；AI建议需确认后才能供长者相册选用。未识别照片保留在照片库。</div>
    <div v-if="selection.length" class="batch"><span>已选 {{ selection.length }} 张</span><el-button @click="openAssociation(selection)">批量关联长者</el-button><el-button @click="deleteSelected">批量删除</el-button><el-button link @click="selection=[]">取消选择</el-button></div>
    <el-empty v-if="!filtered.length" description="暂无照片"/>
    <div class="photo-grid"><article v-for="p in currentPage" :key="p.key"><div class="image"><el-image :src="p.src" :preview-src-list="currentPage.map(x=>x.src)" :initial-index="currentPage.indexOf(p)" fit="cover"/><el-tag class="status" :type="p.elders.length?'success':'warning'">{{ p.elders.length?'已分拣':'待分拣' }}</el-tag><span v-if="isVideo(p)" class="video-corner" title="视频"><i class="play-triangle"/></span><el-checkbox class="selection" v-model="selection" :value="p.key" :aria-label="'选择照片 '+p.label"/></div><div class="body"><span class="source">{{ p.activityName }}</span><span class="muted">{{ p.uploader }} · {{ p.time }}</span><div class="elder-line"><span>长者：</span><el-button link type="primary" @click="openAssociation([p.key])">{{ (p.elders.length?p.elders:p.suggestions||[]).join('、')||'选择长者' }}</el-button><el-tag v-if="!p.elders.length&&p.suggestions?.length" size="small">AI识别</el-tag></div><el-dropdown trigger="click" @command="deletePhotos([p.key])"><el-button link>更多</el-button><template #dropdown><el-dropdown-menu><el-dropdown-item command="delete">删除照片</el-dropdown-item></el-dropdown-menu></template></el-dropdown></div></article></div>
    <el-pagination v-model:current-page="page" v-model:page-size="size" :total="filtered.length" :page-sizes="[10,20,50,100]" layout="total, sizes, prev, pager, next, jumper"/>
  </template>
  <template v-else>
    <div class="toolbar"><h3>长者相册</h3><el-button @click="router.push('/album/legacy/list')">旧版长者相册参考</el-button></div>
    <el-table v-if="!selectedElder" :data="elders"><el-table-column label="长者姓名" prop="name"/><el-table-column label="床号" prop="bedNo"/><el-table-column label="可选照片"><template #default="{row}">{{ confirmedFor(row.name).length }} 张</template></el-table-column><el-table-column label="操作" min-width="270"><template #default="{row}"><el-button link type="primary" @click="selectedElder=row.name;publishedSelection=[]">维护今日相册</el-button><el-button link type="primary" @click="openHistory(row.name)">查看个人相册</el-button><el-button link type="primary" @click="exportHistory(row.name)">导出相册</el-button></template></el-table-column></el-table>
    <template v-else><div class="toolbar"><div><el-button @click="selectedElder=''">返回长者列表</el-button><strong>{{ selectedElder }}</strong><span class="muted"> 仅展示已确认归属的照片</span></div><el-button @click="openDirectUpload">上传照片/视频</el-button><el-button type="primary" @click="publish">发布今日相册（{{ publishedSelection.length }}/10）</el-button></div>
      <div class="batch" v-if="publishedSelection.length"><strong>展示顺序</strong><div v-for="(key,i) in publishedSelection" :key="key" class="order-item"><span>{{ i+1 }}. {{ allPhotos.find(p=>p.key===key)?.label }}</span><el-button link :disabled="i===0" @click="move(i,-1)">上移</el-button><el-button link :disabled="i===publishedSelection.length-1" @click="move(i,1)">下移</el-button></div></div>
      <el-empty v-if="!confirmedFor(selectedElder).length" description="暂无已确认归属照片，请先在照片管理中分拣"/>
      <div class="photo-grid"><article v-for="p in confirmedFor(selectedElder)" :key="p.key"><div class="image"><el-image :src="p.src" fit="cover" :preview-src-list="[p.src]"/><span v-if="isVideo(p)" class="video-corner" title="视频"><i class="play-triangle"/></span><el-checkbox class="selection" v-model="publishedSelection" :value="p.key" :aria-label="'选入相册 '+p.label"/></div><div class="body"><span>{{ p.activityName }}</span><span class="muted">{{ p.time }}</span></div></article></div>
      <p v-if="albums[albumKey]" class="muted">最近发布：{{ albums[albumKey]?.time }}，已发布 {{ albums[albumKey]?.ids.length }} 张</p>
    </template>
  </template>
  <el-dialog v-model="associationDialog" :title="associationKeys.length>1?'批量关联长者':'关联长者'" width="560px"><p>保存后即确认归属。{{ associationKeys.length>1?'所选长者追加到每张照片，保留已有关联。':'' }}</p><el-select v-model="associationNames" placeholder="请选择长者" multiple filterable style="width:100%"><el-option v-for="e in elders" :key="e.bedNo" :value="e.name" :label="e.name+'（'+e.bedNo+'）'"/></el-select><template #footer><el-button @click="associationDialog=false">取消</el-button><el-button type="primary" @click="saveAssociation">保存</el-button></template></el-dialog>
  <el-dialog v-model="uploadDialog" title="上传照片/视频" width="480px"><el-select v-model="uploadActivity" placeholder="选择照片来源" style="width:100%"><el-option label="直接上传（无工单来源）" value="library"/><el-option v-for="a in activeActivities.filter(a=>a.dispatched)" :key="a.id" :value="a.id" :label="a.name"/></el-select><el-select v-if="uploadActivity==='library'" v-model="uploadElders" multiple filterable placeholder="关联长者（可稍后分拣）" style="width:100%;margin-top:12px"><el-option v-for="e in elders" :key="e.bedNo" :value="e.name" :label="e.name+'（'+e.bedNo+'）'"/></el-select><p class="muted">系统自动记录上传时间；选择活动时保留活动来源。支持照片和视频文件。</p><input type="file" accept="image/*,video/*" multiple @change="pickUpload"/><template #footer><el-button @click="uploadDialog=false">取消</el-button><el-button type="primary" :loading="uploading" @click="upload">上传</el-button></template></el-dialog>
  <el-dialog v-model="historyDialog" :title="historyElder+' 的个人相册（历史全部）'" width="900px"><p class="muted">含历次发布与当前已确认归属的全部照片/视频，共 {{ historyPhotos.length }} 个，按日期倒序。</p><el-empty v-if="!historyPhotos.length" description="暂无历史相册内容"/><div v-for="g in historyGroups" :key="g.day" class="history-group"><div class="history-group__head"><strong>{{ g.day }}</strong><span class="muted">{{ g.list.length }} 个（照片 {{ g.list.filter(x=>!isVideo(x)).length }} · 视频 {{ g.list.filter(x=>isVideo(x)).length }}）</span></div><div class="photo-grid"><article v-for="p in g.list" :key="p.key"><div class="image"><el-image :src="p.src" fit="cover" :preview-src-list="[p.src]"/><span v-if="isVideo(p)" class="video-corner" title="视频"><i class="play-triangle"/></span></div><div class="body"><span>{{ p.activityName }}</span><span class="muted">{{ p.time }}</span></div></article></div></div><template #footer><el-button @click="historyDialog=false">关闭</el-button><el-button type="primary" @click="exportHistory(historyElder)">导出相册</el-button></template></el-dialog>
</template></PageCard>
</template>
<script setup lang="ts">
import {computed,ref,watch,inject,type Ref} from 'vue'
import { useMaiaConfirm } from '@/components/通用组件/useMaiaConfirm'
import {useRoute,useRouter} from 'vue-router'
import {ElMessage} from 'element-plus'
import PageCard from '@/components/通用组件/PageCard.vue'
import {activities as legacyActivities} from '../活动管理/mock'
import {activities,elders,albums,libraryPhotos,deletionImpact,command,formatTime,type Photo} from '../活动管理/activityModel'
const {confirm} = useMaiaConfirm()
const currentRole=inject<Ref<string>>('currentRole',ref('social_worker'))
const canManage=computed(()=>currentRole.value==='social_worker')
const route=useRoute(),router=useRouter(),tab=ref('photos'),activityFilter=ref(''),range=ref<string[]>([]),status=ref('all'),mediaType=ref('all'),photoKinds=ref<string[]>([]),page=ref(1),size=ref(20),selection=ref<string[]>([])
watch(()=>route.query.activity,v=>{const id=typeof v==='string'?v:'';activityFilter.value=id;if(id&&!photoKinds.value.includes('activity'))photoKinds.value=[...photoKinds.value,'activity'];tab.value='photos'},{immediate:true})
const activeActivities=computed(()=>activities.value.filter(a=>!a.deleted))
const allPhotos=computed(()=>[...activeActivities.value.flatMap(a=>a.photos.map(p=>({...p,key:a.id+':'+p.id,activityId:a.id,activityName:a.name}))),...libraryPhotos.value.map(p=>({...p,key:'library:'+p.id,activityId:'library',activityName:p.sourceName}))])
/** 视频判定：真实数据看文件扩展名/名称；演示数据按 id 规则标出一部分视频，便于查看效果 */
function isVideo(p:{id:number;label?:string}){const name=String(p.label||'');return /\.(mp4|mov|avi|webm)$/i.test(name)||/视频/.test(name)||Math.abs(Number(p.id))%5===0}
/** 照片类型：直接上传归自主上传；名称含照护/护理/工单归照护工单；其余活动照片归活动工单 */
function photoKind(p:{activityId:string;activityName?:string;sourceName?:string}):'care'|'activity'|'upload'{if(p.activityId==='library'||/手动上传|自主上传/.test(String(p.sourceName||'')))return 'upload';return /照护|护理|工单/.test(String(p.activityName||''))?'care':'activity'}
const filtered=computed(()=>allPhotos.value.filter(p=>(!activityFilter.value||p.activityId===activityFilter.value)&&(!range.value?.length||p.time.slice(0,10)>=range.value[0]!&&p.time.slice(0,10)<=range.value[1]!)&&(status.value==='all'||(status.value==='confirmed'?p.elders.length>0:!p.elders.length))&&(mediaType.value==='all'||(mediaType.value==='video')===isVideo(p))&&(!photoKinds.value.length||photoKinds.value.includes(photoKind(p)))).sort((a,b)=>b.time.localeCompare(a.time)))
watch([activityFilter,range,status,mediaType,photoKinds,size],()=>{page.value=1;selection.value=[]})
watch(()=>photoKinds.value.includes('activity'),on=>{if(!on)activityFilter.value=''})
const currentPage=computed(()=>filtered.value.slice((page.value-1)*size.value,page.value*size.value))
const unconfirmed=computed(()=>filtered.value.filter(p=>!p.elders.length))
const pageSuggestions=computed(()=>currentPage.value.filter(p=>!p.elders.length&&p.suggestions?.length))
async function updatePhotos(rows:typeof allPhotos.value){for(const id of new Set(rows.map(p=>p.activityId))){const photos=rows.filter(p=>p.activityId===id).map(({key,activityId,activityName,...p})=>p);await command({type:id==='library'?'libraryPhotos':'photos',id,photos,updateOnly:true})}}
async function runAI(){const rows=unconfirmed.value.filter(p=>p.sample).map(p=>({...p,aiProcessed:true,suggestions:Math.abs(p.id)%3===0?[]:[elders[Math.abs(p.id)%elders.length]!.name,...(Math.abs(p.id)%5===0?[elders[(Math.abs(p.id)+1)%elders.length]!.name]:[])]}));if(rows.length)await updatePhotos(rows);ElMessage.success('示例识别已完成，请浏览后确认；未识别照片可手动关联')}
async function confirmPage(){const rows=pageSuggestions.value.map(p=>({...p,elders:[...p.suggestions!],suggestions:[]}));if(!rows.length)return;await updatePhotos(rows);ElMessage.success(`已确认 ${rows.length} 张照片，未识别照片仍保留待分拣`)}
const associationDialog=ref(false),associationKeys=ref<string[]>([]),associationNames=ref<string[]>([])
function openAssociation(keys:string[]){associationKeys.value=keys;const p=allPhotos.value.find(p=>p.key===keys[0]);associationNames.value=keys.length===1?[...(p?.elders.length?p.elders:p?.suggestions||[])]:[];associationDialog.value=true}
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
const uploadDialog=ref(false),uploadActivity=ref(''),uploadFiles=ref<File[]>([]),uploading=ref(false)
function openUpload(){uploadActivity.value=activityFilter.value||'library';uploadElders.value=[];uploadFiles.value=[];uploadDialog.value=true}
function openDirectUpload(){openUpload();uploadActivity.value='library';uploadElders.value=selectedElder.value?[selectedElder.value]:[]}
function pickUpload(e:Event){uploadFiles.value=Array.from((e.target as HTMLInputElement).files||[])}
async function upload(){if(!uploadActivity.value||!uploadFiles.value.length)return ElMessage.warning('请选择活动和照片/视频');uploading.value=true;try{const photos:Photo[]=await Promise.all(uploadFiles.value.map(async(f,i)=>({id:Date.now()+i,label:f.name,time:formatTime(Date.now()),uploader:'林晓',src:await new Promise<string>((ok,no)=>{const r=new FileReader();r.onload=()=>ok(String(r.result));r.onerror=no;r.readAsDataURL(f)}),elders:uploadActivity.value==='library'?[...uploadElders.value]:[],...(uploadActivity.value==='library'?{sourceName:'手动上传'}:{})})));await command({type:uploadActivity.value==='library'?'libraryPhotos':'photos',id:uploadActivity.value,photos});uploadDialog.value=false;ElMessage.success('照片/视频已上传')}catch{ElMessage.error('上传失败，本次未保存')}finally{uploading.value=false}}
const selectedElder=ref(''),publishedSelection=ref<string[]>([])
const confirmedFor=(name:string)=>allPhotos.value.filter(p=>p.elders.includes(name))
const albumKey=computed(()=>selectedElder.value+':'+new Date().toLocaleDateString('sv-SE',{timeZone:'Asia/Shanghai'}))
watch(selectedElder,()=>publishedSelection.value=[...(albums.value[albumKey.value]?.ids||[])])
watch(allPhotos, photos => {
  const valid = new Set(photos.filter(p => p.elders.includes(selectedElder.value)).map(p => p.key))
  publishedSelection.value = publishedSelection.value.filter(key => valid.has(key))
  selection.value = selection.value.filter(key => photos.some(p => p.key === key))
})
function move(i:number,d:number){const ids=[...publishedSelection.value];[ids[i],ids[i+d]]=[ids[i+d]!,ids[i]!];publishedSelection.value=ids}
async function publish() {
  const ids = [...publishedSelection.value]
  if (!ids.length || ids.length > 10) return ElMessage.warning('请选择1–10张照片')
  try {
    await command({ type: 'publish', key: albumKey.value, value: { ids, time: formatTime(Date.now()) } })
    ElMessage.success('今日相册已发布')
  } catch (error) { ElMessage.error(error instanceof Error ? error.message : '发布失败，请重试') }
}
// 历史全部相册：历次发布记录 + 当前已确认归属的全部照片/视频，按日期倒序
const historyDialog=ref(false),historyElder=ref('')
function historyRows(name:string){
  const publishedIds=Object.entries(albums.value).filter(([key])=>key.startsWith(name+':')).flatMap(([,a])=>a.ids)
  const ids=new Set([...confirmedFor(name).map(p=>p.key),...publishedIds])
  return allPhotos.value.filter(p=>ids.has(p.key)).sort((a,b)=>b.time.localeCompare(a.time))
}
const historyPhotos=computed(()=>historyElder.value?historyRows(historyElder.value):[])
const historyGroups=computed(()=>{const m=new Map<string,any[]>();for(const p of historyPhotos.value){const d=p.time.slice(0,10);m.set(d,[...(m.get(d)||[]),p])};return [...m.entries()].sort((a,b)=>b[0].localeCompare(a[0])).map(([day,list])=>({day,list}))})
function openHistory(name:string){historyElder.value=name;historyDialog.value=true}
function exportHistory(name:string){
  const rows=historyRows(name)
  if(!rows.length)return ElMessage.warning('暂无历史相册内容，无法导出')
  const esc=(s:unknown)=>'"'+String(s??'').replace(/"/g,'""')+'"'
  const lines=[['归属日期','来源','上传时间','上传者','类型','文件','关联长者'].map(esc).join(','),...rows.map(p=>[p.time.slice(0,10),p.activityName,p.time,p.uploader,isVideo(p)?'视频':'照片',p.label,p.elders.join('、')].map(esc).join(','))]
  const url=URL.createObjectURL(new Blob(['\ufeff'+lines.join('\r\n')],{type:'text/csv;charset=utf-8'}))
  const a=document.createElement('a');a.href=url;a.download=name+' - 历史相册.csv';a.click();URL.revokeObjectURL(url)
  ElMessage.success('相册已导出')
}
</script>
<style scoped>
:deep(.panel-tabs){height:auto;flex:0 0 auto;min-height:0;margin-bottom:20px}:deep(.panel-tabs-content){display:none}
.toolbar{display:flex;justify-content:space-between;gap:16px;align-items:center;margin:16px 0;flex-wrap:wrap}.toolbar>div{display:flex;align-items:center;gap:10px;flex-wrap:wrap}.muted{font-size:13px;color:var(--el-text-color-secondary)}.summary{padding:12px 16px;background:var(--el-fill-color-light);border-radius:6px;font-size:13px;color:var(--el-text-color-regular);margin-bottom:20px}.photo-grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(220px,1fr));gap:16px}.photo-grid article{border:1px solid var(--el-border-color-light);border-radius:8px;overflow:hidden}.image{height:180px;position:relative}.image .el-image{width:100%;height:100%}.status{position:absolute;top:12px;left:12px}.selection{position:absolute;right:12px;top:8px;background:white;border-radius:4px;padding:0 4px}.body{display:flex;flex-direction:column;align-items:flex-start;gap:10px;padding:16px}.source{font-weight:500}.elder-line{display:flex;align-items:flex-start;gap:6px;flex-wrap:wrap;font-size:14px}.elder-line .el-button{white-space:normal;height:auto;text-align:left;line-height:20px}.batch{padding:12px;background:var(--el-color-primary-light-9);margin-bottom:16px;display:flex;gap:12px;align-items:center;flex-wrap:wrap}.order-item{display:flex;gap:8px;align-items:center}.el-pagination{margin-top:20px}.el-select,.el-date-editor{width:100%}
.video-corner{position:absolute;right:14px;bottom:14px;width:28px;height:28px;border-radius:50%;background:var(--el-text-color-secondary);display:flex;align-items:center;justify-content:center;box-shadow:0 1px 3px var(--el-border-color)}
.play-triangle{display:block;width:0;height:0;border-left:9px solid var(--el-bg-color);border-top:6px solid transparent;border-bottom:6px solid transparent;margin-left:2px}
.kind-checkboxes{display:flex;align-items:center;gap:16px;min-height:32px;flex-wrap:wrap}.kind-checkboxes .el-checkbox{margin-right:0}
.history-group{margin-bottom:20px}.history-group__head{display:flex;align-items:baseline;gap:12px;margin-bottom:12px}.history-group .photo-grid{grid-template-columns:repeat(auto-fill,minmax(180px,1fr))}.history-group .image{height:140px}.history-group .body{padding:12px;gap:6px}
</style>
