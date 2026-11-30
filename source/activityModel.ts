import { ref } from 'vue'
import { activities as legacyActivities, statusDemoActivities, authorizedProjects, elders, staff } from './mock'
export { authorizedProjects, elders }
export interface Photo { id:number; label:string; time:string; uploader:string; src:string; elders:string[]; suggestions?:string[]; aiProcessed?:boolean; sample?:boolean }
export interface Scope { role:string; areas:string[] }
export interface Activity { id:string; name:string; start:string; end:string; projectName:string; place:string; note:string; category:string; kind:string; public:boolean; scopes:Scope[]; volunteerIds:string[]; review:string; dispatched:boolean; deleted?:boolean; photos:Photo[]; participantCount?:number; updatedBy?:string; logs:{time:string;user:string;action:string;reason?:string}[] }
export interface Volunteer {id:string;projectName:string;name:string;type:string;contact:string;phone:string;address:string;note:string;enabled:boolean}
export const roleAreas:Record<string,string[]> = { '社工':['A区','B区'], '护理员':['A区','B区'], '护士':[] }
export const kinds = ref(['手工创作','音乐戏曲','棋牌游戏','影视欣赏','课程讲座','健康义诊','美食街','主题节庆','社交联谊','外出活动'])
export const clock = ref(Date.now())
export const deadline = (a:Pick<Activity,'end'>) => Date.parse(a.end.slice(0,10)+'T00:00:00+08:00') + 2*86400000 - 1
export const formatTime = (t:number) => new Date(t).toLocaleString('sv-SE',{timeZone:'Asia/Shanghai'}).slice(0,16)
export const started = (a:Activity) => clock.value >= Date.parse(a.start.replace(' ','T')+'+08:00')
export const closed = (a:Activity) => clock.value > deadline(a)
export const countable = (a:Activity) => !a.deleted && a.dispatched && a.review === '已通过' && clock.value >= Date.parse(a.end.replace(' ', 'T') + '+08:00')
export const activities = ref<Activity[]>([])
export const volunteers = ref<Volunteer[]>([])
export const libraryPhotos=ref<(Photo & {sourceName:string})[]>([])
export const albums = ref<Record<string,{ids:string[];time:string}>>({})
export function deletionImpact(keys: string[], names: string[]) {
  const published = Object.entries(albums.value)
    .filter(([, album]) => album.ids.some(id => keys.includes(id)))
    .map(([key]) => key.slice(0, key.lastIndexOf(':')))
  const linked = [...new Set(names)]
  return (linked.length ? '同时移除与' + linked.join('、') + '的关联。' : '') +
    (published.length ? '照片也将从' + [...new Set(published)].join('、') + '已发布的家属相册中撤下。' : '')
}
const seedActivities:Activity[] = [...legacyActivities.value, ...statusDemoActivities.value.filter(a => a.dispatched)].filter(a=>!a.deleted).map((a,i)=>({
  id:a.id,name:a.name,start:a.start,end:a.end,projectName:a.projectName,place:a.place,note:a.note,
  category:i%3===0?'特色活动':'日常活动',kind:i%2?'音乐戏曲':'手工创作',public:i%4!==0,
  scopes:a.executionScopes ?? [...new Set(a.people.map(name => staff.find(person => person.name === name)?.role).filter((role): role is string => Boolean(role)))].map(role => ({ role, areas: [] })),volunteerIds:a.volunteerIds ?? (a.projectName===authorizedProjects[1]?['v-stopped']:i%2?['v-team']:['v-person','v-team']),
  review:a.cancelled?'已撤销':a.review ?? (a.id==='demo-upcoming'?'待审核':a.id==='demo-locked'?'已驳回':'已通过'),
  dispatched:!a.cancelled && (a.dispatched ?? (a.review ? a.review === '已通过' : a.accepted)),photos:(a.demoExecution?.photos ?? a.photos).map(p=>({...p})),
  participantCount:a.demoExecution?.participantCount,updatedBy:a.demoExecution?.submittedBy,
  logs:[...(a.demoExecution ? [{ time:a.demoExecution.submittedAt, user:a.demoExecution.submittedBy, action:'保存执行材料' }] : []),{time:a.start,user:'林晓',action:'提交审核'},...(a.id==='demo-locked'?[{time:a.start,user:'医养主任',action:'驳回',reason:'请核对活动地点与人员安排'}]:[])]
}))
export const ordersLoaded = ref(false)
export const ordersLoadError = ref(false)
function accept(state:any) { if(!state)return; ordersLoaded.value=true; ordersLoadError.value=false; activities.value=state.activities; volunteers.value=state.volunteers; libraryPhotos.value=state.libraryPhotos||[]; if(state.kinds?.length)kinds.value=state.kinds; albums.value=state.albums || {} }
export async function command(cmd:object) {
  const r=await fetch('/__activity-demo',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(cmd)})
  const state=await r.json(); if(!r.ok) throw new Error(state.error || '保存失败'); accept(state)
  return state
}
const additionalVolunteerExamples: Omit<Volunteer, 'projectName'>[] = [
  { id: 'v-demo-qin', name: '琴韵民乐社', type: '团队', contact: '周芸', phone: '13800001001',
    address: '锦江区合江亭街道文化站排练室', note: '民乐合奏与节庆演出', enabled: true },
  { id: 'v-demo-lin', name: '林晓青', type: '个人', contact: '林晓青', phone: '13800001002',
    address: '成华区双桥子街道社区书屋', note: '带领长者共读诗歌', enabled: true },
  { id: 'v-demo-garden', name: '青禾园艺小组', type: '团队', contact: '许宁', phone: '13800001003',
    address: '武侯区玉林街道社区花园', note: '盆栽养护及花艺体验', enabled: true },
  { id: 'v-demo-zheng', name: '郑明远', type: '个人', contact: '郑明远', phone: '13800001004',
    address: '青羊区草堂街道书画活动室', note: '楷书临摹与水墨书签', enabled: true },
  { id: 'v-demo-craft', name: '巧手织梦服务队', type: '团队', contact: '杨岚', phone: '13800001005',
    address: '锦江区莲新街道手工坊', note: '编织和布艺活动', enabled: true },
  { id: 'v-demo-he', name: '何秀珍', type: '个人', contact: '何秀珍', phone: '13800001006',
    address: '渝中区大溪沟街道文化站', note: '陪伴长者学唱民歌', enabled: false },
  { id: 'v-demo-story', name: '时光口述社', type: '团队', contact: '徐朗', phone: '13800001007',
    address: '成华区猛追湾街道社区书屋', note: '协助长者记录生活故事', enabled: true },
  { id: 'v-demo-du', name: '杜宏', type: '个人', contact: '杜宏', phone: '13800001008',
    address: '金牛区茶店子街道棋艺室', note: '围棋与象棋交流', enabled: true },
  { id: 'v-demo-walk', name: '银杏漫步陪伴队', type: '团队', contact: '刘珊', phone: '13800001009',
    address: '青羊区府南街道邻里中心', note: '户外散步与自然观察', enabled: true },
  { id: 'v-demo-huang', name: '黄燕', type: '个人', contact: '黄燕', phone: '13800001010',
    address: '锦江区龙舟路街道活动中心', note: '擅长剪纸和拼贴', enabled: true },
  { id: 'v-demo-song', name: '山茶合唱团', type: '团队', contact: '彭静', phone: '13800001011',
    address: '渝北区龙山街道文化活动室', note: '经典歌曲合唱', enabled: true },
  { id: 'v-demo-chen', name: '陈知秋', type: '个人', contact: '陈知秋', phone: '13800001012',
    address: '高新区桂溪街道社区书房', note: '阅读与故事分享', enabled: true },
  { id: 'v-demo-camera', name: '光影记忆小组', type: '团队', contact: '赵川', phone: '13800001013',
    address: '武侯区浆洗街街道文化站', note: '协助整理老照片', enabled: false },
  { id: 'v-demo-tang', name: '唐月', type: '个人', contact: '唐月', phone: '13800001014',
    address: '青羊区金沙街道居民活动室', note: '节气主题绘画', enabled: true },
  { id: 'v-demo-chess', name: '棋乐邻里社', type: '团队', contact: '魏海', phone: '13800001015',
    address: '江北区观音桥街道棋艺角', note: '社区棋牌交流', enabled: true },
  { id: 'v-demo-liu', name: '刘静怡', type: '个人', contact: '刘静怡', phone: '13800001016',
    address: '成华区建设路街道社区客厅', note: '协助策划茶话会', enabled: true },
  { id: 'v-demo-tea', name: '清茗茶艺小组', type: '团队', contact: '秦悦', phone: '13800001017',
    address: '锦江区书院街街道茶艺室', note: '茶文化体验', enabled: false },
  { id: 'v-demo-wu', name: '吴向阳', type: '个人', contact: '吴向阳', phone: '13800001018',
    address: '金牛区西安路街道社区中心', note: '陪伴长者练习太极', enabled: true }
]
const localRecords = [...legacyActivities.value, ...statusDemoActivities.value]
export const ready = command({type:'init', projects: authorizedProjects,
  localLinks: localRecords.filter(a => a.volunteerIds?.length).map(a => ({id:a.id, projectName:a.projectName, volunteerIds:a.volunteerIds})),
  state:{activities:seedActivities,volunteers:[
  {id:'v-person',name:'张老师',type:'个人',contact:'张老师',phone:'13800000001',address:'成都市锦江区春熙路街道锦华社区服务中心二楼书画室',note:'书法活动',enabled:true},
  {id:'v-team',name:'暖阳志愿服务队',type:'团队',contact:'王老师',phone:'13800000002',address:'成都',note:'音乐与节庆活动',enabled:true},
  {id:'v-stopped',name:'邻里公益社',type:'团队',contact:'陈老师',phone:'13800000003',address:'重庆',note:'暂停合作',enabled:false},
  ...additionalVolunteerExamples].map(v => ({...v, projectName: authorizedProjects[
    ['v-stopped','v-demo-he','v-demo-song','v-demo-chess'].includes(v.id) ? 1 : 0
  ]})),kinds:kinds.value,libraryPhotos:elders.slice(0,5).map((e,i)=>({id:90000+i,label:i%2?'增值服务照片':'照护服务照片',time:formatTime(Date.now()-i*3600000),uploader:'陈芳',src:seedActivities.find(a=>a.photos.length)!.photos[0]!.src,elders:[e.name],sourceName:i%2?'增值工单 · 陪伴服务':'照护工单 · 日常照护'})),albums:{}}}).then(state => {
  for (const a of localRecords) {
    if (!a.volunteerIds?.length) continue
    const saved = state.localVolunteerLinks?.[a.id]
    if (saved?.projectName === a.projectName && Array.isArray(saved.ids)) a.volunteerIds = saved.ids
  }
}).catch(()=>{})
window.setInterval(async()=>{clock.value=Date.now();try{const r=await fetch('/__activity-demo');if(!r.ok) throw new Error(); accept(await r.json())}catch{ordersLoadError.value=true}},2500)
export function scopeText(a:Activity) { return a.scopes.map(s=>s.role+'：'+(s.areas.join('、')||'本项目全部人员')).join('；') }
export async function patch(a:Activity, changes:Partial<Activity>, action?:string, reason?:string) {
  await command({type:'patch',id:a.id,patch:{...changes,...(action?{logs:[{time:formatTime(Date.now()),user:action==='审核通过'||action==='驳回'?'医养主任':'林晓',action,reason},...a.logs]}:{})}})
}
