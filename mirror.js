const Sky=(()=>{
const API='https://skylog-archives.heroicbeach512.chatgpt.site',deg=Math.PI/180
const known={'SGR1935+2154':['SGR 1935+2154',293.732,21.8967],FRB121102:['FRB 121102',82.99458333,33.14791667],M1:['M1',83.633083,22.0145]}
const key=(r,d)=>r.toFixed(8)+','+d.toFixed(8)
const norm=q=>{let a=q.toUpperCase().replace(/[\s_]/g,'').replace('SGRJ','SGR').replace(/^PSR/,'');return ({CRAB:'M1',CRABNEBULA:'M1',蟹状星云:'M1',NGC1952:'M1',FRB20121102A:'FRB121102',FRB200428:'SGR1935+2154'})[a]||a}
const fields='day facility band setting instrument mode target obs src dr ra dec mjd stop exposure ref note alias'.split(' ')
let catalog,fast,first,last,point='',remote=[],updates={},loads={},memo={}
const read=async url=>{let r=await fetch(url);if(!r.ok)throw Error('未能载入 '+url.split('?')[0]);return r}
async function unpack(name){
 let file=await (await read(name+'.gz')).arrayBuffer()
 if(new Uint8Array(file)[0]===31)file=await new Response(new Blob([file]).stream().pipeThrough(new DecompressionStream('gzip'))).arrayBuffer()
 return name==='first'?new DataView(file):JSON.parse(new TextDecoder().decode(file))
}
function dist(a,d,b,e){
 if([a,d,b,e].some(x=>x==null))return null
 let s=Math.sin((e-d)*deg/2)**2+Math.cos(d*deg)*Math.cos(e*deg)*Math.sin((a-b)*deg/2)**2
 return 120*Math.asin(Math.sqrt(Math.max(0,Math.min(1,s))))/deg
}
async function firstSearch(ra,dec,rad,name){
 first??=await unpack('first')
 let rows=[],bytes=new Uint8Array(first.buffer),decode=new TextDecoder()
 for(let i=0;i<first.byteLength;i+=28){
  const d=first.getInt32(i+4,true)/1e7
  if(!name&&Math.abs(d-dec)>rad/60)continue
  let r=first.getUint32(i,true)/1e7
  let sep=name?0:dist(ra,dec,r,d)
  if(sep>rad)continue
  let n=decode.decode(bytes.subarray(i+8,i+24))
  if(name){if(n===name)return [r,d];continue}
  rows.push([n,r,d,sep])
  if(rows.length>20)rows.sort((a,b)=>a[3]-b[3]).length=10
 }
 return name?null:rows.sort((a,b)=>a[3]-b[3]).slice(0,10)
}
async function resolve(q){
 const a=norm(q),t=q.replace(/[,，:]/g,' ').trim().split(/\s+/)
 if(Object.hasOwn(known,a))return [...known[a],a,'预置参考坐标']
 if(t.every(s=>/^[+-]?(?:\d+\.?\d*|\.\d+)$/.test(s))){
  if(t.length===2)return ['自定义坐标',+t[0],+t[1],'','ICRS']
  if(t.length===6&&[1,2,4,5].every(i=>+t[i]>=0&&+t[i]<60))return ['自定义坐标',15*(+t[0]+t[1]/60+t[2]/3600),(t[3].startsWith('-')?-1:1)*(Math.abs(+t[3])+t[4]/60+t[5]/3600),'','ICRS']
 }
 let c=new Map(),same=false
 for(let r of fast)if(r[17]===a){same=true;if(r[10]!=null){let k=key(r[10],r[11]);c.set(k,(c.get(k)||0)+1)}}
 if(c.size)return [q,...[...c].sort((a,b)=>b[1]-a[1]||parseFloat(a[0])-parseFloat(b[0]))[0][0].split(',').map(Number),a,'FAST 最常用指向']
 if(/^(FIRST)?J\d{6}\.\d[+-]\d{6}$/.test(a)){
  const f=await firstSearch(0,0,0,a.replace(/^FIRST/,''));if(f)return [q,...f,a,'FIRST 星表']
 }
 if(same)return [q,null,null,a,'只有源名']
 let r=await fetch(API+'/resolve?v=3&q='+encodeURIComponent(q)).catch(()=>null)
 if(!r?.ok){
  for(let base of ['https://cds.unistra.fr/cgi-bin/nph-sesame/-oxp/SNV?','https://cdsweb.u-strasbg.fr/cgi-bin/nph-sesame/-oxp/SNV?']){
   try{
    const xml=await (await read(base+encodeURIComponent(q))).text()
    const v=['jradeg','jdedeg'].map(k=>Number(xml.match(new RegExp('<'+k+'>([^<]+)'))?.[1]))
    if(v.every(Number.isFinite))return [q,...v,a,'CDS Sesame']
   }catch{}
  }
 }
 if(!r?.ok)throw Error('无法解析该源名，请输入赤经和赤纬。')
 return [q,...await r.json(),a,'CDS Sesame']
}
const order=(a,b)=>String(b[0]||'').localeCompare(a[0]||'')||(b[12]||0)-(a[12]||0)||a[1].localeCompare(b[1])||a[8].localeCompare(b[8])||a[7].localeCompare(b[7])
async function query(p){
 const q=p.q||'SGR 1935+2154',rad=+(p.radius||2.9)
 const [name,ra,dec,alias,how]=await resolve(q)
 if(!(ra>=0&&ra<360&&dec>=-90&&dec<=90&&rad>0&&rad<=10800))throw Error('请检查坐标和检索半径。')
 let k=ra==null?'-':key(ra,dec),seed=catalog.points[k]
 if(point!==k){
  let loaded=seed?await unpack(seed.name):[]
  point=k;remote=loaded;updates={};loads={...seed?.loads}
 }
 let rows=fast.filter(r=>alias&&r[17]===alias||ra!=null&&r[10]!=null&&Math.abs(r[11]-dec)<=rad/60&&dist(ra,dec,r[10],r[11])<=rad)
 rows=rows.concat(remote.filter(r=>!updates[r[8]]),...Object.values(updates)).sort(order)
 let tl=new Map(),settings=new Map()
 for(let r of rows)if(test(r,p)){
  let [d,f,b,v]=r,id=[f,b,d].join('|'),m=f+'|'+b
  if(!tl.has(id))tl.set(id,[f,b,d,0]);tl.get(id)[3]++
  if(!settings.has(m))settings.set(m,[f,b,new Set()])
  settings.get(m)[2].add(v)
 }
 last={name,ra,dec,alias,how,rad,rows,q}
 return {name,ra,dec,how,loads,timeline:[...tl.values()].reverse(),settings:[...settings.values()].map(([f,b,v])=>[f,b,[...v]]),near:[]}
}
function test(r,p){
 return (!p.from||r[0]&&r[0]>=p.from)&&(!p.to||r[0]&&r[0]<=p.to)&&(!p.day||r[0]===p.day)&&(!p.facility||r[1]===p.facility)&&(!p.band||r[2].split(' + ').includes(p.band))
}
function detail(row){
 const r=Object.fromEntries(fields.map((k,i)=>[k,row[i]])),d=dist(last.ra,last.dec,r.ra,r.dec)
 delete r.alias
 r.distance=d==null?null:+d.toFixed(4)
 r.match=r.dr?(d==null||d>last.rad?'仅源名匹配':r.mode.startsWith('Tracking')?'指向候选':'参考位置候选'):r.note
 r.url=r.dr?catalog.dr.find(t=>t.dr===r.dr).url:loads[r.src].url
 return r
}
function csv(p){
 const quote=s=>'"'+String(s??'').replace(/^[=+@-]/,v=>typeof s==='string'?"'"+v:v).replaceAll('"','""')+'"'
 const keys=[...fields.slice(0,-1),'distance','match','url']
 const chunks=['\uFEFF'+keys.join(',')+'\r\n'];let buf=''
 for(let r of last.rows)if(test(r,p)){
  let x=detail(r);buf+=keys.map(k=>quote(x[k])).join(',')+'\r\n'
  if(buf.length>256000){chunks.push(buf);buf=''}
 }
 chunks.push(buf)
 const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(chunks,{type:'text/csv;charset=utf-8'}));a.download='observations.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
}
async function papers(body){
 let q=body.source
 if(!q){
  q=last.alias?last.name:Object.values(known).find(([n,x,y])=>Math.abs(last.ra-x)<1e-6&&Math.abs(last.dec-y)<1e-6)?.[0]
  if(!q){
   let set=new Set(fast.filter(r=>r[5].startsWith('Tracking')&&r[10]!=null&&dist(last.ra,last.dec,r[10],r[11])<=.05).map(r=>r[17]))
   if(set.size!==1)throw Error('请在文献栏输入目标源名。')
   q=[...set][0]
  }
 }
 const n=norm(q),prev=memo[n]||catalog.papers[n==='M1'?'Crab Nebula':known[n]?.[0]]
 if(prev&&!body.refresh)return {...prev,cached:true}
 try{
  const r=await (await read(API+'/papers?v=3&q='+encodeURIComponent(q)+(body.refresh?'&refresh=1':''))).json()
  if(prev&&(!r.papers?.length||r.warning))return {...prev,cached:true,warning:'本次未取得新分类，保留已有结果。'}
  return memo[n]=r
 }catch{if(prev)return {...prev,cached:true,warning:'在线更新失败，保留已有结果。'};throw Error('文献服务暂时不可用，请稍后重试。')}
}
async function request(path,opt){
 const url=new URL(path,location.href),p=Object.fromEntries(url.searchParams)
 if(path==='/api/sources'){
  catalog=await (await read('catalog.json')).json();fast=await unpack('fast');return catalog
 }
 if(path==='/api/papers')return papers(JSON.parse(opt.body))
 if(path.startsWith('/api/fetch/'))return fetchArchive(path.split('/').pop(),...JSON.parse(opt.body))
 if(!p.page)return query(p)
 return {rows:last.rows.filter(r=>test(r,p)).slice((p.page-1)*25,p.page*25).map(detail)}
}
const missions={nicermastr:['NICER','XTI','0.2–12 keV',3],swiftmastr:['Swift','XRT','0.3–10 keV',12],xmmmaster:['XMM-Newton','EPIC','0.15–12 keV',15],numaster:['NuSTAR','FPMA/B','3–79 keV',6.5],chanmaster:['Chandra','','0.1–10 keV',10]}
function spectrum(a,b){
 if(!(a>0&&b>0))return ['未标注','']
 const l=Math.min(a,b),h=Math.max(a,b),mid=Math.sqrt(h*l)
 const [band,x,y,u]=mid<1e-8?['X 射线',1.239842e-9/h,1.239842e-9/l,'keV']:mid<9e-7?[mid<3.8e-7?'紫外':'光学',l*1e9,h*1e9,'nm']:mid<1e-3?[mid<3e-4?'红外':'亚毫米',l*1e6,h*1e6,'μm']:['射电',.299792458/h,.299792458/l,'GHz']
 return [band,[...new Set([x,y].map(n=>Number(n.toPrecision(4))))].join('–')+' '+u]
}
function convert(src,row){
 const g=k=>row[k]?.trim()||'',v=k=>g(k)&&Number.isFinite(+g(k))?+g(k):null
 let target=g('target_name')||g('name'),obs=g('obs_id')||g('obsid'),ra=v('s_ra'),dec=v('s_dec'),mjd=v('t_min'),stop=v('t_max'),exp=v('t_exptime'),ref=g('obs_publisher_did'),note='档案足迹包含查询点'
 let f,ins,band,setting,mode
 if(missions[src]){
  ;[f,ins,setting]=missions[src];ra=v('ra');dec=v('dec');mjd=v('time')??v('start_time');stop=v('end_time')??v('stop_time');exp=v('exposure')??v('exposure_a')
  ins=g('detector')||ins;band='X 射线';note='中心距 ≤ '+missions[src][3]+'′ 候选 · 仪器标称能段'
  mode=['data_mode','observation_mode','instrument_mode'].map(g).filter(Boolean).join(' · ')
  if(src==='xmmmaster')mode=Object.keys(row).filter(k=>k.endsWith('_mode')&&g(k)).map(k=>k.slice(0,-5).toUpperCase()+' '+g(k)).join(' / ')
  if(src==='swiftmastr'){
   const x=v('xrt_exposure')>0,u=v('uvot_exposure')>0
   ins=[x?'XRT':'',u?'UVOT':''].filter(Boolean).join(' + ');exp=v('xrt_exposure')||v('uvot_exposure')
   mode=Object.keys(row).filter(k=>k.includes('_expo_')&&v(k)>0).map(k=>k.split('_').pop().toUpperCase()).join(' ')
   setting=[x?setting:'',u?'UVOT':''].filter(Boolean).join(' + ')
   band=[x?'X 射线':'',/M2|W1|W2|UU/.test(mode)?'紫外':'',/BB|VV/.test(mode)?'光学':''].filter(Boolean).join(' + ')||(u?'紫外 / 光学':'未标注')
  }
 }else if(src==='ZTF'||src==='NEOWISE'){
  f=ins=src;exp=v('exptime');note='IRSA 位置查询'
  if(src==='ZTF'){mode='sci';band='光学';setting=g('filtercode');obs=['filefracday','field','ccdid','qid'].map(g).join('/');mjd=v('obsjd')-2400000.5}
  else{mode='p1bm_frm';band='红外';setting=({'1':'W1 · 3.4 μm','2':'W2 · 4.6 μm'})[g('band')]||g('band');obs=g('scan_id')+'/'+g('frame_num');mjd=v('mjd_obs');ra=v('crval1');dec=v('crval2')}
 }else{
  ins=g('instrument_name');f=g('facility_name')
  if(!f||f==='None'||g('obs_collection')==='APASS')f=g('obs_collection')||src
  f=({'Chandra X-ray Observatory':'Chandra','ESO-VLT-U4':'VLT',SUBARU:'Subaru',EVLA:'VLA','APEX-12m':'APEX'})[f]||f
  if(src==='ESO'&&(ins==='ALMA'||f==='ELT-GSC'))return
  if(ins==='ALMA')f='ALMA'
  mode=(g('dataproduct_type')+' '+g('scan_intent')).trim()
  ;[band,setting]=spectrum(v('em_min'),v('em_max'))
  if(g('band_list'))setting='B'+g('band_list')+' · '+setting
  note+=' · '+g('obs_collection')+' · 产品类型'
 }
 const day=mjd==null?null:new Date((mjd-40587)*86400000).toISOString().slice(0,10)
 return [day,f,band,setting,ins,mode,target,obs,src,null,ra,dec,mjd,stop,exp,ref,note,'']
}
function parseVO(s,src){
 if(!s.includes('value="OK"')||/value="(ERROR|OVERFLOW)"/.test(s))throw Error('TAP')
 const keys=[...s.matchAll(/<FIELD\s+([^>]+)>/gi)].map(m=>[m[1].match(/name="([^"]+)"/)[1].toLowerCase(),m[1].match(/datatype="([^"]+)"/)[1]])
 let raw=s.match(/<STREAM[^>]*>([\s\S]*?)<\/STREAM>/)?.[1]||''
 if(!raw&&!s.includes('<BINARY>')&&!s.includes('<STREAM'))throw Error('无数据流')
 const b=Uint8Array.from(atob(raw.replace(/\s/g,'')),c=>c.charCodeAt(0)),view=new DataView(b.buffer),td=new TextDecoder(),rows=[]
 let i=0
 while(i<b.length){
  const obj={}
  for(const [k,t] of keys){
   if(t==='char'){let n=view.getInt32(i);i+=4;if(n<0||n>b.length-i)throw Error();obj[k]=td.decode(b.subarray(i,i+n));i+=n}
   else if(t==='double'){let n=view.getFloat64(i);i+=8;obj[k]=Number.isFinite(n)?String(n):''}
   else if(t==='int'){let n=view.getInt32(i);i+=4;obj[k]=n===-2147483648?'':String(n)}
   else throw Error(t)
  }
  rows.push(convert(src,obj))
 }
 return rows
}
function parseCSV(s,src){
 if(missions[src]&&s.includes("<VOTABLE"))return parseVO(s,src)
 let line=[],field='',quoted=false,header,rows=[]
 for(let i=0;i<=s.length;i++){
  let c=s[i]??'\n'
  if(c==='"'){if(quoted&&s[i+1]==='"'){field+='"';i++}else quoted=!quoted}
  else if(!quoted&&(c===','||c==='\n')){
   line.push(field.trim());field=''
   if(c==='\n'){
    if(!header){header=line.map(x=>x.toLowerCase());if(!header.some(x=>['obsid','obs_id','filefracday','scan_id'].includes(x)))throw Error('非 CSV')}
    else if(line.length>1){
     if(line.length!==header.length)throw Error('字段不全')
     let obj={};header.forEach((k,j)=>obj[k]=line[j])
     let r=convert(src,obj);if(r)rows.push(r)
    }
    line=[]
   }
  }else field+=c
 }
 return rows
}
async function fetchArchive(src,ra,dec){
 let url=catalog.urls[src].replace('293.732',ra).replace('21.8967',dec)
 if(missions[src])url=url.replace('0.05))',missions[src][3]/60+'))')
 const proxy=API+'/archive?v=3&'+new URLSearchParams({src,ra,dec})
 let rows
 for(let endpoint of [proxy,url]){
  try{rows=parseCSV(await (await read(endpoint)).text(),src);break}catch{}
 }
 if(!rows||point!==key(ra,dec))throw Error('联查未完成')
 updates[src]=rows
 loads[src]={n:rows.length,url,limit:({ALMA:3000,ESO:3000,TESS:150000,CADC_nonTESS:50000})[src]}
 return {n:rows.length}
}
return {request,csv,near:()=>firstSearch(last.ra,last.dec,last.rad),parseCSV}
})()
