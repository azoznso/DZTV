const el=Object.fromEntries([...document.querySelectorAll('[id]')].map(e=>[e.id,e]))
const video=document.querySelector('video')
let db,items=[],current,hls,controller
const proxy='http://127.0.0.1:17891/stream/'
el.relay.checked=new URLSearchParams(location.search).get('relay')==='1'||localStorage.dztvRelay==='1'
function route(url){
 return el.relay.checked?proxy+encodeURIComponent(url):String(url)
}
el.relay.onchange=()=>{
 localStorage.dztvRelay=el.relay.checked?'1':'0'
 el.status.textContent='Relais '+(el.relay.checked?'activé':'désactivé')+' pour les prochaines connexions.'
}
if(el.relay.checked)localStorage.dztvRelay='1'
const pref=()=>current?.filters||{}
function write(remove=false){
 const tx=db.transaction('lists','readwrite')
 const store=tx.objectStore('lists')
 if(remove)store.delete(current.id)
 else store.put(current)
 tx.onabort=()=>el.status.textContent="Échec de la sauvegarde locale."
}
const openDB=indexedDB.open('onde',1)
openDB.onupgradeneeded=()=>openDB.result.createObjectStore('lists',{keyPath:'id'})
openDB.onerror=()=>el.status.textContent="Stockage local indisponible."
openDB.onsuccess=async()=>{
 db=openDB.result
 const get=db.transaction('lists').objectStore('lists').getAll()
 get.onsuccess=()=>{
 items=get.result
 choose(items.find(i=>i.id===localStorage.onde)||items[0])
 }
}
function stop(){
 el.vlc.hidden=true
 hls?.destroy()
 video.onerror=null
 video.removeAttribute('src')
 video.load()
 video.hidden=true
 el.welcome.hidden=false
}
function choose(item){
 stop()
 current=item
 if(item&&localStorage["filters"+item.id])item.filters=JSON.parse(localStorage["filters"+item.id])
 localStorage.onde=item?.id||''
 el.lists.replaceChildren(...items.map(i=>new Option(i.name,i.id)))
 if(!item)el.lists.add(new Option('Aucune liste',''))
 el.lists.value=item?.id||''
 for(const key of ['lists','group','del','query','fav'])el[key].disabled=!item
 el.group.replaceChildren(new Option('Toutes les catégories',''),...[...new Set(item?.channels.map(c=>c.group))].sort().map(g=>new Option(g,g)))
 el.group.value=pref().group||''
 el.query.value=pref().q||''
 el.now.textContent='Aucune chaîne sélectionnée'
 el.status.textContent='Le lecteur est en attente.'
 el.welcome.querySelector('p').textContent=item?'Sélectionnez une chaîne.':'Ajoutez une liste pour commencer.'
 el.start.hidden=!!item
 render()
}
function render(){
 const f=pref()
 el.fav.classList.toggle('active',!!f.fav)
 el.fav.textContent=f.fav?'★':'☆'
 const rows=current?.channels.filter(c=>(!f.group||c.group===f.group)&&(!f.fav||c.star)&&c.name.toLowerCase().includes(f.q.toLowerCase()))||[]
 el.count.textContent=rows.length
 const box=el.results
 box.replaceChildren()
 if(!rows.length)box.innerHTML=current?'<div class="empty">Aucun résultat<p>Modifiez vos filtres.</p></div>':'<div class="empty"><b>≋</b>Aucune chaîne<p>Xtream Codes · M3U</p></div>'
 let index=0
 function more(){
 const batch=rows.slice(index,index+100)
 index+=batch.length
 for(const c of batch){
 const row=document.createElement('div'),btn=document.createElement('button'),star=document.createElement('button')
 row.className='row'
 btn.className='channel'
 btn.textContent=c.name
 btn.title=c.name+' · '+c.group
 btn.onclick=()=>play(c)
 star.textContent=c.star?'★':'☆'
 star.title='Favori'
 star.onclick=()=>{c.star=!c.star;write();render()}
 row.append(btn,star)
 box.append(row)
 }
 if(index<rows.length){
 const next=document.createElement('button')
 next.textContent='Afficher plus'
 next.onclick=()=>{next.remove();more()}
 box.append(next)
 }
 }
 more()
}
function play(c){
 stop()
 el.welcome.hidden=true
 video.hidden=false
 el.now.textContent=c.name
 el.status.textContent='Connexion…'
 el.vlc.hidden=false
 el.vlc.onclick=()=>{
 const link=document.createElement('a')
 link.href=URL.createObjectURL(new Blob(['#EXTM3U\n'+c.url+'\n'],{type:'audio/x-mpegurl'}))
 link.download='DZTV.m3u'
 link.click()
 setTimeout(()=>URL.revokeObjectURL(link.href),30000)
 }
 const fail=()=>el.status.textContent='Flux inaccessible. Vérifiez le serveur ou essayez le relais PC ou VLC.'
 video.onerror=fail
 video.onplaying=()=>el.status.textContent=c.group
 const start=()=>video.play().catch(e=>{if(e.name==='NotAllowedError')el.status.textContent='Appuyez sur Lecture.'})
 if(/\.m3u8(?:[?#]|$)/i.test(c.url)&&window.Hls?.isSupported()){
 hls=new Hls()
 hls.on(Hls.Events.ERROR,(_,data)=>{if(data.fatal)fail()})
 hls.on(Hls.Events.MANIFEST_PARSED,start)
 hls.loadSource(route(c.url))
 hls.attachMedia(video)
 }else{if(el.relay.checked)video.crossOrigin="anonymous";else video.removeAttribute("crossorigin");video.src=route(c.url);start()}
}
el.lists.onchange=()=>choose(items.find(i=>i.id===el.lists.value))
el.del.onclick=()=>{
 if(confirm('Supprimer cette liste et ses favoris ?')){
 write(true)
 localStorage.removeItem("filters"+current.id)
 items=items.filter(i=>i!==current)
 choose(items[0])
 }
}
function filter(){
 Object.assign(pref(),{q:el.query.value,group:el.group.value})
 localStorage['filters'+current.id]=JSON.stringify(pref())
 render()
}
el.query.oninput=el.group.onchange=filter
el.fav.onclick=()=>{pref().fav=!pref().fav;filter()}
el.add.onclick=el.start.onclick=()=>el.modal.showModal()
el.closeBtn.onclick=()=>el.modal.close()
el.modal.onclose=()=>{controller?.abort();el.form.reset();el.type.onchange();el.error.textContent=''}
el.type.onchange=()=>{
 const t=el.type.selectedIndex
 for(const key of ['user','pass','url','file']){
 const hide=key==='file'?t!==2:key==='url'?t===2:t!==0
 el[key].hidden=el[key].disabled=hide
 }
 el.url.placeholder=t?'http://serveur/liste.m3u':'http://serveur:port'
}
function parse(text,base){
 const channels=[]
 let meta=''
 for(let line of text.split(/\r?\n/)){
 line=line.trim()
 if(line.startsWith('#EXTINF'))meta=line
 if(!line||line.startsWith('#'))continue
 try{
 const u=new URL(line,base)
 if(/^https?:$/.test(u.protocol))channels.push({url:u.href,name:meta.slice(meta.indexOf(',')+1).trim()||u.pathname.split('/').pop()||u.hostname,group:meta.match(/group-title="([^"]+)"/i)?.[1]||'Autres'})
 }catch{}
 meta=''
 }
 return channels
}
el.form.onsubmit=async e=>{
 e.preventDefault()
 el.submitBtn.disabled=true
 el.error.textContent='Import en cours…'
 controller=new AbortController()
 const signal=controller.signal
 async function request(url){
 const r=await fetch(route(url),{signal,cache:'no-store',referrerPolicy:'no-referrer'})
 if(!r.ok)throw Error()
 return r
 }
 try{
 const t=el.type.selectedIndex
 const url=t===2?null:new URL(/^https?:\/\//i.test(el.url.value.trim())?el.url.value.trim():'http://'+el.url.value.trim())
 if(url&&!/^https?:$/.test(url.protocol))throw Error()
 let channels
 if(t===0){
 const base=url.origin+url.pathname.replace(/(\/player_api\.php)?\/?$/,'')
 const username=el.user.value.trim(),password=el.pass.value
 const api=async action=>(await request(base+'/player_api.php?'+new URLSearchParams({username,password,action}))).json()
 const [cats,streams]=await Promise.all([api('get_live_categories').catch(()=>[]),api('get_live_streams')])
 const groups=new Map(Array.isArray(cats)?cats.map(x=>[String(x.category_id),x.category_name]):[])
 channels=streams.filter(x=>/^\d+$/.test(x.stream_id)).map(x=>({name:String(x.name||x.stream_id),group:groups.get(String(x.category_id))||'Autres',url:base+'/live/'+encodeURIComponent(username)+'/'+encodeURIComponent(password)+'/'+x.stream_id+'.m3u8'}))
 }else if(t===1){
 const res=await request(url)
 channels=parse(await res.text(),decodeURIComponent(res.headers.get("X-Source")||"")||res.url)
 }else channels=parse(await el.file.files[0].text())
 if(signal.aborted)return
 if(!channels.length){el.error.textContent='Aucune chaîne trouvée. Vérifiez la liste ou vos identifiants.';return}
 const item={id:crypto.randomUUID(),name:el.label.value.trim()||url?.hostname||el.file.files[0].name,channels,filters:{q:'',group:'',fav:false}}
 items.push(item)
 choose(item)
 write()
 el.modal.close()
 }catch{if(!signal.aborted)el.error.textContent='Import impossible. Vérifiez le serveur et les identifiants. Pour HTTP ou CORS, lancez le relais PC et autorisez le réseau local.'}
 finally{el.submitBtn.disabled=false}
}
window.addEventListener('beforeinstallprompt',e=>{
 e.preventDefault()
 el.install.hidden=false
 el.install.onclick=()=>{e.prompt();el.install.hidden=true}
})
navigator.serviceWorker?.register('./sw.js')
