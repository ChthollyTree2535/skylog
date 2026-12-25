const $=id=>document.getElementById(id), fmt=n=>n.toLocaleString('en-US')
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]))
const colors={'射电':'#4579c4','亚毫米':'#4299a8','红外':'#cb7964','光学':'#449683','紫外':'#9076bd','X 射线':'#c89442','紫外 / 光学':'#9981be','未标注':'#999da5'}
const scrollToPanel=el=>el.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth',block:'start'})

// Orthographic graticule centred on the requested ICRS position.
function drawSky(ra,dec){
 const sky=$('sphere')
 sky.toggleAttribute('hidden',ra==null||dec==null)
 if(ra==null||dec==null)return
 const rad=Math.PI/180, tilt=dec*rad
 function line(points){
  let path='',visible=false
  for(const [lon,lat] of points){
   const l=(lon-ra)*rad, b=lat*rad
   const x=Math.sin(l)*Math.cos(b), y=Math.cos(l)*Math.cos(b), z=Math.sin(b)
   if(y*Math.cos(tilt)+z*Math.sin(tilt)<0){visible=false;continue}
   const up=z*Math.cos(tilt)-y*Math.sin(tilt)
   path+=(visible?'L':'M')+(-44*x).toFixed(2)+' '+(-44*up).toFixed(2)
   visible=true
  }
  return path
 }
 let grid=''
 for(let l=0;l<360;l+=30)grid+=line(Array.from({length:91},(_,i)=>[l,i*2-90]))
 for(let b=-60;b<=60;b+=30)grid+=line(Array.from({length:181},(_,i)=>[i*2,b]))
 sky.innerHTML='<circle r="44" fill="var(--surface)"/><path d="'+grid+'"/><path class="reticle" d="M-12 0h6m12 0h6M0 -12v6m0 12v6"/><circle r="3" fill="currentColor" stroke="none"/>'
}
const priority=['FAST','ALMA','JCMT','NEOWISE','HST','ZTF','TESS','Swift','NICER','XMM-Newton','Chandra','NuSTAR','VLA','ASKAP','VLT']
const labels={CADC_nonTESS:'CADC',nicermastr:'NICER',swiftmastr:'Swift',xmmmaster:'XMM-Newton',numaster:'NuSTAR',chanmaster:'Chandra'}
const split=b=>b.split(' + ')
const icon=b=>'<i style="--c:'+colors[split(b)[0]]+'"></i>'
const uniq=a=>[...new Set(a)],sum=a=>a.reduce((s,r)=>s+r[3],0),params=obj=>new URLSearchParams(obj)
const list=a=>'<dl>'+a.map(([k,v])=>'<dt>'+esc(k)+'</dt><dd>'+esc(v==null||v===''?'—':v)+'</dd>').join('')+'</dl>'
const link=(url,text)=>'<a target="_blank" rel="noopener" href="'+esc(url)+'">'+esc(text)+' ↗</a>'
const request=Sky.request
let data,meta,base={},band='',fac='',day='',expanded=false,page=1,version=0,tableVersion=0,eventDay='',busy=false,failures=[]
function message(s=''){$('message').hidden=!s;$('message').textContent=s}
function dialog(title,html){$('heading').textContent=title;$('body').innerHTML=html;$('dialog').showModal()}
$('close').onclick=()=>$('dialog').close()
$('dialog').onclick=e=>{const box=$('dialog').getBoundingClientRect()
 if(e.target===$('dialog')&&(e.clientX<box.left||e.clientX>box.right||e.clientY<box.top||e.clientY>box.bottom))$('dialog').close()}
$('q').onfocus=()=>{$('examples').hidden=false;$('q').select()}
$('q').oninput=()=>$('examples').hidden=true
$('dates').onclick=()=>$('period').hidden=!$('period').hidden
document.addEventListener('click',e=>{
 if(!e.target.closest('#query'))$('examples').hidden=true
 if(!e.target.closest('.right'))$('period').hidden=true
})
document.addEventListener('keydown',e=>{if(e.key==='Escape')$('examples').hidden=$('period').hidden=true})
for(let s of ['SGR 1935+2154','FRB 121102','M1','293.732, 21.8967']){
 const b=document.createElement('button');b.type='button';b.textContent=s
 b.onclick=()=>{$('q').value=s;$('query').requestSubmit()};$('presets').append(b)
}
function clearFilters(){
 $('start').value=$('end').value=$('event').value=''
 $('radius').value='2.9'
}
$('clear').onclick=()=>{clearFilters();$('period').requestSubmit()}
$('query').onsubmit=e=>{
 e.preventDefault()
 $('examples').hidden=true
 $('q').blur()
 clearFilters()
 window.scrollTo({top:0,behavior:'instant'})
 search()
}
$('period').onsubmit=e=>{e.preventDefault();$('period').hidden=true;search(base.q)}
async function search(q=$('q').value.trim(),refresh=false){
 if(busy&&!refresh)return message('当前联查完成后再切换目标。');const args={q,radius:$('radius').value||2.9,from:$('start').value,to:$('end').value}
 if(args.from&&args.to&&args.from>args.to)return message('开始日期应早于结束日期')
 const id=++version
 message();$('query').querySelector('button').textContent='查询中'
 try{
  const d=await request('/api/history?'+params(args))
  if(id!==version)return
  if(base.q!==q)resetPapers()
  data=d;base=args;eventDay=$('event').value
  if(!refresh){band=fac=day='';expanded=false;failures=[]}
  $('name').textContent=d.name
  drawSky(d.ra,d.dec)
  $('coords').innerHTML=d.ra==null?'仅源名可查':'<span><b>RA</b>'+d.ra.toFixed(6)+'°</span><span><b>Dec</b>'+(d.dec>=0?'+':'')+d.dec.toFixed(6)+'°</span><span><b>ICRS</b></span>'
  $('coords').title=d.how
  $('range').textContent=args.from||args.to?(args.from||'最早')+' – '+(args.to||'至今'):eventDay?'事件 '+eventDay:'全部时间'
  $('online').disabled=busy||d.ra==null
  $('foot').textContent='FAST 匹配半径 '+args.radius+'′  ·  '+d.how+'  ·  档案记录含不同级别的数据产品，不能直接视为曝光或探测次数。'
  history.replaceState(null,'','?'+params({...args,event:eventDay}))
  const n=Object.keys(d.loads).length,limited=Object.keys(d.loads).filter(k=>d.loads[k].limit&&d.loads[k].n>=d.loads[k].limit)
  $('notice').hidden=n===meta.archives.length||d.ra==null
  $('notice').textContent='此坐标已有 '+n+' / '+meta.archives.length+' 个在线档案查询结果。可点击「联查公开档案」补充其他望远镜的记录。'
  if(limited.length){$('notice').hidden=false;$('notice').textContent=limited.join('、')+' 达到本次查询上限，当前只展示已返回的记录。'}
  draw()
 }catch(e){if(id===version)message((e.message||'查询失败')+(data?' 下方保留上次结果。':''))}
 finally{if(id===version)$('query').querySelector('button').textContent='查询'}
}
function filtered(){return data.timeline.filter(r=>!band||split(r[1]).includes(band))}
function draw(layoutOnly=false){
 const all=data.timeline,rows=filtered(),names=uniq(rows.map(r=>r[0]))
 names.sort((a,b)=>(priority.indexOf(a)+1||99)-(priority.indexOf(b)+1||99)||a.localeCompare(b))
 const bands=Object.keys(colors).filter(b=>all.some(r=>split(r[1]).includes(b)))
 $('summary').textContent='望远镜与巡天 '+names.length+' 项 · '+fmt(sum(rows))+' 条记录'
 $('legend').hidden=!all.length
 $('chartfoot').hidden=!names.length
 $('legend').innerHTML=['',...bands].map(b=>'<button aria-pressed="'+(b===band)+'" data-band="'+b+'">'+(b?icon(b)+b:'全部波段')+'</button>').join('')
 $('legend').querySelectorAll('button').forEach(b=>b.onclick=()=>{
  band=b.dataset.band;fac=day='';expanded=false;draw()
  $('legend').querySelector('[aria-pressed=true]').focus({preventScroll:true})
 })
 $('facility').innerHTML='<option value="">全部望远镜</option>'+names.map(n=>'<option>'+esc(n)+'</option>').join('')
 $('facility').value=fac
 const dates=rows.map(r=>r[2]).filter(Boolean)
 if(eventDay)dates.push(eventDay)
 dates.sort()
 const first=base.from||dates[0]||'2000-01-01',last=base.to||dates.at(-1)||first
 let lo=Date.parse(first),hi=Date.parse(last)+86400000
 const years=(hi-lo)/31557600000
 const chart=$('chart')
 chart.innerHTML='<div class="grid axis"><div></div><div></div><div class="plot"></div><div></div></div>'
 const plotWidth=chart.querySelector('.plot').clientWidth
 const ticks=[],max=Math.max(1,Math.min(10,Math.floor(plotWidth/(years>2?64:82))))
 if(years>2){
  const a=+first.slice(0,4),z=+last.slice(0,4),step=Math.ceil((z-a)/max)
  lo=Date.UTC(a,0);hi=Date.UTC(z+1,0)
  for(let y=a;y<z-Math.max(1,step*.55);y+=step)ticks.push([Date.UTC(y,0),y])
  ticks.push([Date.UTC(z,0),z])
 }else{
  const step=Math.max(1,Math.ceil((hi-lo)/86400000/max))
  for(let x=lo;x<hi;x+=step*86400000)ticks.push([x,new Date(x).toISOString().slice(years>1?2:5,10)])
 }
 const x=t=>1.5+97*(t-lo)/(hi-lo)
 const grid=ticks.map(t=>'<b style="left:'+x(t[0])+'%"></b>').join('')
 const marker=eventDay&&Date.parse(eventDay)>=lo&&Date.parse(eventDay)<hi?'<u style="left:'+x(Date.parse(eventDay))+'%"></u>':''
 let html='<div class="grid axis"><div>望远镜 / 巡天</div><div>波段</div><div class="plot">'+ticks.map(t=>'<em style="left:'+x(t[0])+'%">'+t[1]+'</em>').join('')+'</div><div>记录数</div></div>'
 const visible=expanded?names:names.slice(0,10)
 for(const name of visible){
  const group=rows.filter(r=>r[0]===name)
  const sb=bands.filter(b=>group.some(r=>split(r[1]).includes(b)))
  const settings=data.settings.filter(s=>s[0]===name&&split(s[1]).some(b=>sb.includes(b))).flatMap(s=>s[2]).filter(Boolean)
  const hints=uniq(settings)
  const concise=hints.length===1?hints[0]:name==='ZTF'?hints.join(' / '):name==='NEOWISE'?hints.map(t=>t.replace(/^W. · /,'')).join(' / '):hints[0]?'多通带':''
  const units=sb.filter(b=>b!=='未标注'||sb.length===1).map(b=>'<span>'+icon(b)+b+'</span>').join('')+(concise&&concise!=='多通带'?'<small>'+esc(concise)+'</small>':'')
  let bars=grid
  const bins=new Map(),size=Math.max(10,Math.floor(plotWidth/4))
  for(const [,b,d,n] of group){
   if(!d)continue
   const pos=x(Date.parse(d)),k=Math.round(pos*size/100)
   if(!bins.has(k))bins.set(k,{b,pos,n:0,first:d})
   const bin=bins.get(k);bin.n+=n;bin.last=d;bin.b=uniq([...split(bin.b),...split(b)]).join(' + ')
  }
  for(const {b,pos,n,first,last} of bins.values()){
   const date=first===last?first:first+' — '+last
   const palette=split(b).map(t=>colors[t])
   const fill=palette.length===1?palette[0]:'linear-gradient('+palette.map((c,i)=>c+' '+100*i/palette.length+'% '+100*(i+1)/palette.length+'%').join(',')+')'
   bars+='<span data-tip="'+esc(name)+' · '+b+' | '+date+' · '+fmt(n)+' 条" data-start="'+first+'" data-end="'+last+'" style="left:'+pos+'%;height:'+Math.min(28,10+Math.log2(n)*3)+'px;background:'+fill+';--c:'+colors[split(b)[0]]+'"></span>'
  }
  html+='<div class="grid item" role="button" data-name="'+esc(name)+'" tabindex="0"><strong title="'+esc(name)+'">'+esc(name)+'</strong><div class="bands" title="'+esc(settings.join(' / '))+'">'+units+'</div><div class="plot">'+bars+marker+(!bins.size?'<small>日期未提供</small>':'')+'</div><div>'+fmt(sum(group))+'</div></div>'
 }
 $('chart').innerHTML=names.length?html:'<div class="empty">当前检索范围内没有记录，可调整日期或联查公开档案。</div>'
 $('expand').hidden=names.length<=10
 $('expand').innerHTML=expanded?'收起列表 ↑':'展开全部 '+names.length+' 项 <svg><use href="#down"/></svg>'
 if(!layoutOnly)updateTable()
 else document.querySelectorAll('.item').forEach(el=>el.classList.toggle('selected',el.dataset.name===fac))
}
$('chart').onmousemove=e=>{
 const tip=$('tip'),el=e.target
 tip.hidden=!el.dataset.tip
 if(!tip.hidden){
  tip.textContent=el.dataset.tip;tip.style.left=Math.min(innerWidth-tip.offsetWidth-10,e.clientX+10)+'px';tip.style.top=e.clientY-tip.offsetHeight-10+'px'
 }
}
$('chart').onmouseleave=()=>$('tip').hidden=true
$('chart').onclick=e=>{
 const r=e.target.closest('.item');if(!r)return
 $('tip').hidden=true
 fac=r.dataset.name;day=e.target.dataset.start===e.target.dataset.end?e.target.dataset.start||'':''
 if(e.target.dataset.start&&!day)day=e.target.dataset.start+'/'+e.target.dataset.end
 $('facility').value=fac;updateTable();scrollToPanel($('details'))
}
$('chart').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.target.click()}}
$('expand').onclick=()=>{expanded=!expanded;draw()}
$('facility').onchange=()=>{fac=$('facility').value;day='';updateTable()}
$('reset').onclick=()=>{fac=day='';$('facility').value='';updateTable()}
async function updateTable(num=1){
 const id=++tableVersion
 const args={...base,band,facility:fac}
 if(day.includes('/'))[args.from,args.to]=day.split('/')
 else if(day)args.day=day
 const total=sum(filtered().filter(r=>(!fac||r[0]===fac)&&(!day||(r[2]>=day.split('/')[0]&&r[2]<=day.split('/').at(-1)))))
 $('count').textContent=fmt(total)+' 条'+(day?' · '+day.replace('/',' 至 '):'')
 $('reset').hidden=!fac&&!day
 document.querySelectorAll('.item').forEach(el=>el.classList.toggle('selected',el.dataset.name===fac))
 $('export').href='#';$('export').onclick=e=>{e.preventDefault();Sky.csv(args)}
 $('export').title='导出当前筛选的 '+fmt(total)+' 条记录'
 page=num
 const last=Math.max(1,Math.ceil(total/25))
 $('pages').innerHTML='<button id="prev">上一页</button><input type="number" aria-label="页码" id="num" min="1" max="'+last+'" value="'+page+'"> / '+fmt(last)+' 页 <button id="next">下一页</button>'
 $('prev').disabled=page===1;$('next').disabled=page===last
 function jump(n){updateTable(n);$('details').scrollIntoView()}
 $('prev').onclick=()=>jump(page-1);$('next').onclick=()=>jump(page+1)
 $('num').onchange=e=>jump(Math.max(1,Math.min(last,parseInt(e.target.value)||1)))
 const d=await request('/api/history?'+params({...args,page}))
 if(id!==tableVersion)return
 $('rows').innerHTML=d.rows.map(r=>'<tr tabindex="0">'+[r.day,r.facility,r.band+'  '+r.setting,r.instrument,r.mode,r.target,r.dr?'第 '+r.dr+' 批':labels[r.src]||r.src,'›'].map((v,i)=>'<td title="'+esc(v)+'">'+(i===2?icon(r.band):'')+esc(v||'—')+'</td>').join('')+'</tr>').join('')||'<tr><td colspan="8">暂无记录</td></tr>'
 $('rows').querySelectorAll('tr').forEach((tr,i)=>{
  const r=d.rows[i];if(!r)return
  tr.onclick=()=>dialog(r.facility+'  ·  '+(r.day||'日期未知'),list([
   ['档案编号',r.dr?'第 '+r.dr+' 批 · 行号 '+r.obs:r.obs],['目标 / 场名',r.target],['波段',r.band],['通带 / 标称值',r.setting],['仪器 / 后端',r.instrument],['模式 / 产品',r.mode],['RA, Dec',r.ra==null?null:r.ra.toFixed(6)+'°, '+r.dec.toFixed(6)+'°'],['中心角距',r.distance==null?null:r.distance+'′'],['匹配依据',r.match],['开始 MJD',r.mjd],['结束 MJD',r.stop],['曝光（秒）',r.exposure],[r.dr?'项目编号':'产品标识',r.ref],['备注',r.note]
  ])+link(r.url,r.dr?'查看原始观测源表':'打开档案查询结果'))
  tr.onkeydown=e=>{if(e.key==='Enter')tr.click()}
 })
}
$('near').onclick=async()=>{
 if(data.ra==null)return message('请先选择有效坐标。')
 const now=data
 $('near').disabled=true;$('near').textContent='正在读取 FIRST 星表…'
 try{now.near=await Sky.near();if(now!==data)return}catch{message('FIRST 星表加载失败，请重试。');return}finally{$('near').disabled=false;$('near').textContent='附近 FIRST 源 ↗'}
 dialog('附近 FIRST 射电源','<p>按当前 FAST 半径显示最近的 10 个参考源。星表条目不计入时间轴。</p>'+list(data.near.map(([n,r,d,s])=>[n,r.toFixed(6)+'°, '+d.toFixed(6)+'° · '+s.toFixed(3)+'′']))+(data.near.length?'':'没有匹配的星表条目。'))
}
$('sources').onclick=()=>{
 const n=meta.dr.reduce((s,d)=>s+d.n,0)
 dialog('数据来源与检索范围','<h3>FAST · '+meta.dr.length+' 批公开源表</h3><p>'+link('https://nadc.china-vo.org/res/resource/','NADC 资源目录')+'　共 '+fmt(n)+' 条。第 '+Array.from({length:27},(_,i)=>i+1).filter(n=>!meta.dr.some(r=>r.dr===n)).join('、')+' 批未收录。源表仅精确到日。</p><p>默认用 2.9′（约一个 L 波段波束全宽）筛选指向。扫描、多波束和 ON/OFF 仅用所列参考点或 ON 点，不能还原覆盖范围。按名称查询另保留同名异位和缺坐标记录。</p><details><summary>逐批核对源表和坐标数</summary>'+meta.dr.map(r=>'<p>'+link(r.url,'第 '+r.dr+' 批')+'　'+r.n+' 条，含坐标 '+r.coords+' 条</p>').join('')+'</details><h3>当前坐标 · 国际档案</h3><p>ALMA、ESO 和 CADC 按足迹，ZTF 和 NEOWISE 按 IRSA 位置查询。HEASARC 按中心距预选，打开链接可核对检索半径。中心匹配不保证探测器覆盖。点击记录查看原始模式或产品类型、通带与档案编号。</p>'+meta.archives.map(k=>{
 const r=data.loads[k],name=labels[k]||k
 return '<p>'+(r?link(r.url,name)+'　'+fmt(r.n)+' 条'+(r.limit&&r.n>=r.limit?'（达到返回上限）':''):name+'　未缓存')+(failures.includes(k)?' · 更新失败':'')+'</p>'
 }).join('')+'<p>档案行按原始产品保留，同一观测可能有多种产品。标称通带仅说明仪器能力。日期缺失的记录只计入总数。联查会把坐标发送给上述公开服务，新结果仅保留在当前页面。</p><h3>其他检索入口</h3><p>'+link('https://lamost.org/dr11/v2.0/table/catalogue','LAMOST · 光学')+'　　 '+link('https://nadc.china-vo.org/ep/next/data-release','天关 EP · X 射线')+'　（未入库）</p>')
}
$('online').onclick=async()=>{
 const q=base.q,point=[data.ra,data.dec],queue=[...meta.archives]
 const b=$('online'),label=b.innerHTML
 b.disabled=busy=true;let done=0;const errors=[]
 b.textContent='联查中 0 / '+queue.length
 async function worker(){
  while(queue.length){
   const src=queue.shift()
   try{await request('/api/fetch/'+src,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(point)})}
   catch{errors.push(src)}
   b.textContent='联查中 '+(++done)+' / '+meta.archives.length
  }
 }
 await Promise.all([worker(),worker(),worker(),worker()])
 busy=false;b.innerHTML=label;b.disabled=data.ra==null
 if(base.q===q){
  failures=errors;await search(q,true)
  if(errors.length)message('未更新 '+errors.join('、')+'，保留已有记录。')
  else if($('notice').hidden){$('notice').hidden=false;$('notice').textContent='已更新 '+done+' 个档案的查询结果。'}
 }
}
async function init(){
 const u=new URLSearchParams(location.search)
 $('q').value=u.get('q')||'SGR 1935+2154'
 for(const [k,id] of [['from','start'],['to','end'],['event','event'],['radius','radius']])if(u.get(k))$(id).value=u.get(k)
 meta=await request('/api/sources')
 await search()
}
window.addEventListener('DOMContentLoaded',()=>init().catch(()=>message('无法载入档案数据，请检查网络后刷新页面。')))
