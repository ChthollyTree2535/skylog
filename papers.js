let catalog=null, groupBy='bands', paperVersion=0, manualSource=''
const paperColors={...colors,'γ 射线':'#a34a82','毫米波':'#4b86ae'}
function togglePanel(open){
 $('papers').hidden=!open
 $('research').classList.toggle('withPapers',open)
 $('findPapers').setAttribute('aria-expanded',String(open))
 if(open&&innerWidth<600)scrollToPanel($('papers'))
}
function resetPapers(){
 paperVersion++
 $('refreshPapers').disabled=false
 catalog=null
 manualSource=''
 $('findPapers').disabled=false
 $('paperName').value=''
 $('manualPaper').hidden=true
 togglePanel(false)
}
function renderGroups(){
 const groups=new Map()
 for(const paper of catalog.papers){
  const labels=paper[groupBy].length?paper[groupBy]:['未标注']
  for(const label of labels){
   if(!groups.has(label))groups.set(label,[])
   groups.get(label).push(paper)
  }
 }
 for(const btn of $('groups').children)btn.setAttribute('aria-pressed',String(btn.dataset.by===groupBy))
 const order=groupBy==='bands'?Object.keys(paperColors):priority
 const rank=k=>k==='未标注'?1000:order.includes(k)?order.indexOf(k):100
 const names=[...groups.keys()].sort((a,b)=>rank(a)-rank(b)||groups.get(b).length-groups.get(a).length||a.localeCompare(b))
 const list=$('papersList')
 list.innerHTML=''
 for(const name of names){
  const items=groups.get(name)
  const section=document.createElement('details')
  const dot=groupBy==='bands'?'<i style="--c:'+(paperColors[name]||'#8390a2')+'"></i>':''
  section.innerHTML='<summary>'+dot+esc(name)+'<small>'+items.length+'</small></summary>'
  for(const t of items){
   const doi='https://doi.org/'+t.doi.split('/').map(encodeURIComponent).join('/')
   const entry=document.createElement('article')
   const tags=(groupBy==='bands'?t.telescopes:t.bands).join('、')
   entry.innerHTML='<h3>'+link(doi,t.title)+'</h3><small>'+[t.author,t.year,t.journal].filter(Boolean).map(esc).join(' · ')+'</small>'+
    (tags?'<div class="paperTags">'+esc(tags)+'</div>':'')+'<div class="doi">'+link(doi,t.doi)+'</div>'
   section.append(entry)
  }
  list.append(section)
 }
 const match=groupBy==='bands'?band:fac
 const selected=names.indexOf(match)
 if(list.firstChild)list.children[Math.max(0,selected)].open=true
 list.onscroll=null
 list.scrollTop=0
 if(selected>0)list.scrollTop=list.children[selected].offsetTop-list.firstChild.offsetTop
}
function displayCatalog(){
 $('paperCount').textContent=catalog.papers.length+' 篇'
 $('paperSource').textContent=catalog.source+' · Crossref'+(catalog.warning&&!catalog.cached?'':' / DeepSeek')+(catalog.cached?' · 已缓存':'')
 $('paperStatus').textContent=catalog.warning||(!catalog.papers.length?'未找到符合条件的论文，可换用其他源名。':'跨组论文按 DOI 去重计数。')
 $('manualPaper').hidden=!!catalog.papers.length
 $('groups').hidden=!catalog.papers.length
 renderGroups()
}
async function findPapers(refresh=false){
 const ticket=++paperVersion
 togglePanel(true)
 $('refreshPapers').disabled=true
 $('manualPaper').hidden=$('groups').hidden=true
 $('paperCount').textContent=$('papersList').textContent=''
 $('paperSource').textContent=manualSource||data.name
 $('paperStatus').textContent='正在检索 Crossref，由 DeepSeek 筛选和分类…'
 try{
  const result=await request('/api/papers',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({q:base.q,refresh,source:manualSource})})
  if(ticket!==paperVersion)return
  catalog=result
  displayCatalog()
 }catch(e){
  if(ticket!==paperVersion)return
  $('paperStatus').textContent=e.message
  $('manualPaper').hidden=false
 }finally{if(ticket===paperVersion)$('refreshPapers').disabled=false}
}
$('findPapers').onclick=()=>{
 if(!$('papers').hidden)return togglePanel(false)
 if(catalog){togglePanel(true);displayCatalog()}
 else if($('refreshPapers').disabled&&$('paperStatus').textContent)togglePanel(true)
 else findPapers()
}
$('refreshPapers').onclick=()=>findPapers(true)
$('hidePapers').onclick=()=>togglePanel(false)
$('manualPaper').onsubmit=e=>{e.preventDefault();manualSource=$('paperName').value.trim();findPapers()}
for(const btn of $('groups').children)btn.onclick=()=>{groupBy=btn.dataset.by;renderGroups()}
let chartWidth=0
new ResizeObserver(([entry])=>{
 const width=entry.contentRect.width
 $('papers').style.setProperty('--timeline-height',entry.contentRect.height+'px')
 if(data&&width!==chartWidth)draw(true)
 chartWidth=width
}).observe($('timeline'))
