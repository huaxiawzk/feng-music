(() => {
'use strict';
const $ = id => document.getElementById(id);
const audio=$('audio'), lyrics=$('lyrics'), seek=$('seek'), tracks=$('tracks'), filter=$('filter');
const songs=window.SONGS, small=matchMedia('(max-width:1080px)'), reduced=matchMedia('(prefers-reduced-motion:reduce)');
const icons=window.ICONS;
const remember=(k,v)=>{try{localStorage.setItem('ailian:'+k,JSON.stringify(v))}catch{}};
const recall=(k,d)=>{try{return JSON.parse(localStorage.getItem('ailian:'+k))??d}catch{return d}};
const fav=new Set(recall('likes',[])), last=recall('last',{}), params=new URLSearchParams(location.search);
let song,queue=songs,mode=recall('mode',0),follow=recall('lrc-follow',true),active=-1,times=[],rows=[],saving=-1,timer,version=0;
const modes=[['repeat','列表循环'],['repeat-once','单曲循环'],['arrows-shuffle','随机播放']];
const time=t=>Math.floor(t/60)+':'+String(Math.floor(t%60)).padStart(2,'0');
const art=s=>'covers/'+s.cover+'.webp';
const label=(id,icon,name)=>{const b=$(id);b.innerHTML=icons[icon];b.title=name;b.setAttribute('aria-label',name)};
document.querySelectorAll('[data-icon]').forEach(e=>{e.innerHTML=icons[e.dataset.icon];if(e.ariaLabel)e.title=e.ariaLabel});
function note(s,delay=2400){
 clearTimeout(timer);$('msg').textContent=s;$('msg').hidden=false;
 timer=setTimeout(()=>$('msg').hidden=true,delay);
}
function library(on){
 $('library').hidden=!on;$('shade').hidden=!on||!small.matches;
 document.querySelector('main').classList.toggle('wide',!on);
 $('open').setAttribute('aria-expanded',on);
 for(const el of document.querySelectorAll('header,.stage,.transport'))el.inert=on&&small.matches;
 if(on){reveal();if(small.matches)$('close').focus()}
}
function reveal(){
 const b=tracks.querySelector('[aria-current]');
 if(b)tracks.scrollTop+=b.getBoundingClientRect().top-tracks.getBoundingClientRect().top-tracks.clientHeight/2+32;
}
$('open').onclick=()=>library($('library').hidden);
$('miniList').onclick=()=>library(true);
$('close').onclick=$('shade').onclick=()=>library(false);
small.onchange=()=>library(!small.matches);
for(const v of new Set(songs.map(s=>s.album)))filter.add(new Option(v,v));
filter.add(new Option('我的收藏','liked'));
function results(){
 const q=$('query').value.trim().toLowerCase();
 return songs.filter(t=>(!filter.value||(filter.value==='liked'?fav.has(t.id):t.album===filter.value))&&
 (t.title+' '+t.album).toLowerCase().includes(q));
}
function render(){
 const list=results();
 $('count').textContent=list.length+' 首';tracks.replaceChildren();
 if(!list.length){const p=document.createElement('p');p.textContent=filter.value==='liked'&&!fav.size?'点歌曲旁的爱心来收藏':'没有找到歌曲';tracks.append(p)}
 for(const t of list){
  const b=document.createElement('button');b.className='track';b.dataset.id=t.id;
  const img=new Image();img.alt='';img.loading='lazy';img.src=art(t);
  const text=document.createElement('span'),name=document.createElement('strong'),sub=document.createElement('small'),d=document.createElement('time');
  name.textContent=t.title;sub.textContent=t.album;d.textContent=time(t.duration);text.append(name,sub);b.append(img,text,d);
  b.onclick=()=>{queue=list;if(small.matches)library(false);if(t===song)toggle();else select(t)};
  tracks.append(b)
 }
 highlight()
}
function highlight(){
 for(const b of tracks.querySelectorAll('.track')){
  const on=b.dataset.id===song?.id;
  if(on){b.setAttribute('aria-current','true');if(!b.querySelector('svg'))b.querySelector('time').insertAdjacentHTML('beforebegin',icons.music)}
  else{b.removeAttribute('aria-current');b.querySelector('svg')?.remove()}
 }
}
filter.onchange=()=>{render();tracks.scrollTop=0;const list=results();queue=list.length?list:songs};
$('query').oninput=()=>{render();tracks.scrollTop=0;if(!$('query').value.trim())queue=results().length?results():songs};
function likes(){
 const on=fav.has(song.id);label('heart',on?'heart-filled':'heart',on?'取消收藏':'收藏');$('heart').setAttribute('aria-pressed',on)
}
$('heart').onclick=()=>{
 if(fav.has(song.id))fav.delete(song.id);else fav.add(song.id);
 remember('likes',[...fav]);likes();if(filter.value==='liked')filter.onchange()
};
function scrollMode(){
 $('follow').setAttribute('aria-pressed',follow);
 $('follow').title=follow?'按 LRC 时间同步，点击暂停滚动':'点击继续跟随播放进度';
}
function center(smooth=false){
 if(!rows[active]){lyrics.scrollTo({top:0,behavior:'instant'});return}
 const delta=rows[active].getBoundingClientRect().top-lyrics.getBoundingClientRect().top;
 lyrics.scrollTo({top:Math.max(0,lyrics.scrollTop+delta-lyrics.clientHeight*.36),behavior:smooth&&!reduced.matches?'smooth':'instant'})
}
function setFollow(on,save=false){
 follow=on;scrollMode();if(on)center();if(save)remember('lrc-follow',on)
}
$('follow').onclick=()=>setFollow(!follow,true);
for(const evt of ['wheel','touchmove'])lyrics.addEventListener(evt,()=>setFollow(false),{passive:true});
lyrics.onkeydown=e=>{if(['ArrowDown','ArrowUp','PageDown','PageUp'].includes(e.key))setFollow(false)};
function lines(){
 active=-1;lyrics.replaceChildren();lyrics.scrollTo({top:0,behavior:'instant'});
 const timed=[];
 const shift=Number(song.lyrics.match(/\[offset:\s*([+-]?\d+)\]/i)?.[1]||0);
 for(const line of song.lyrics.split(/\r?\n/)){
  const tags=[...line.matchAll(/\[(\d+):([0-5]\d)(?:\.(\d{1,3}))?\]/g)];
  if(!tags.length)continue;
  const last=tags[tags.length-1];
  const body=line.slice(last.index+last[0].length).trim();
  if(!body)continue;
  for(const tag of tags){
   const ms=Number(tag[1])*60000+Number(tag[2])*1000+Number((tag[3]||'').padEnd(3,'0'));
   timed.push({ms:Math.max(0,ms-shift),body})
  }
 }
 timed.sort((a,b)=>a.ms-b.ms);
 times=timed.map(x=>x.ms);
 rows=timed.map(({ms,body})=>{
  const b=document.createElement('button');
  b.textContent=body;b.dataset.ms=String(ms);
  b.title='跳转至 '+time(ms/1000)+'.'+String(ms%1000).padStart(3,'0');
  b.onclick=()=>{audio.currentTime=ms/1000;syncLine(false);setFollow(true);start()};
  lyrics.append(b);return b
 });
 $('follow').disabled=!rows.length;
 if(!rows.length)lyrics.textContent='暂无同步歌词';
 setFollow(recall('lrc-follow',true))
}
function syncLine(smooth=true){
 const ms=Math.floor(audio.currentTime*1000+.0001);
 if((active<0||ms>=times[active])&&(active+1>=times.length||ms<times[active+1]))return;
 let lo=0,hi=times.length;
 while(lo<hi){
  const mid=(lo+hi)>>>1;
  if(times[mid]<=ms)lo=mid+1;else hi=mid
 }
 rows[active]?.classList.remove('current');
 rows[active]?.removeAttribute('aria-current');
 active=lo-1;
 rows[active]?.classList.add('current');
 rows[active]?.setAttribute('aria-current','true');
 if(follow)center(smooth&&!audio.seeking)
}
let frame=0;
function stopFrames(){cancelAnimationFrame(frame);frame=0}
function watchLyrics(){
 frame=0;
 syncLine();
 if(!audio.paused&&!audio.ended&&!document.hidden)frame=requestAnimationFrame(watchLyrics)
}
function resumeFrames(){
 stopFrames();
 watchLyrics()
}
audio.addEventListener('playing',resumeFrames);
for(const ev of ['pause','ended','emptied','waiting'])audio.addEventListener(ev,stopFrames);
audio.addEventListener('seeking',()=>syncLine(false));
audio.addEventListener('seeked',()=>{syncLine(false);if(follow)center(false)});
document.addEventListener('visibilitychange',resumeFrames);
function save(){
 if(song&&audio.readyState>=1)remember('last',{id:song.id,pos:audio.ended?0:audio.currentTime})
}
const paint=el=>el.style.setProperty('--fill',100*el.value/el.max+'%');
function tick(){
 const t=audio.currentTime||0;
 seek.value=t;paint(seek);$('elapsed').textContent=time(t);
 syncLine();
 if(Math.floor(t/3)!==saving){saving=Math.floor(t/3);save()}
}
function playback(){
 const playing=!audio.paused&&!audio.ended;
 document.body.classList.toggle('playing',playing);
 if(playing)label('play','player-pause','暂停');else label('play','player-play','播放');
 if('mediaSession' in navigator)navigator.mediaSession.playbackState=playing?'playing':'paused'
}
async function start(){
 const v=version;
 try{await audio.play();if(v===version)$('msg').hidden=true}
 catch(e){if(e.name==='AbortError'||v!==version)return;
  note(e.name==='NotAllowedError'?'点击播放键，开始听歌':'音频加载失败，请再次点击播放或切换歌曲',4000);playback()}
}
function toggle(){if(audio.paused){if(audio.error)audio.load();start()}else audio.pause()}
function select(s,pos=0){
 version++;song=s;saving=-1;
 $('title').textContent=s.title;$('album').textContent='爱恋　·　'+s.album;
 document.title=s.title+' - 爱恋 | 冯先生的音乐空间';
 $('art').src=art(s);$('art').alt=s.title+'封面';$('glow').style.backgroundImage='url("'+art(s)+'")';
 audio.src='music/'+s.id+'.mp3';
 if(pos>0&&pos<s.duration-2)audio.currentTime=pos;
 seek.max=s.duration;$('duration').textContent=time(s.duration);
 lines();tick();highlight();likes();reveal();
 if('mediaSession' in navigator&&window.MediaMetadata){
  navigator.mediaSession.metadata=new MediaMetadata({title:s.title,artist:'爱恋',album:s.album,artwork:[{src:new URL(art(s),location.href).href,type:'image/webp'}]})
 }
 if(location.protocol!=='file:'&&params.has('song'))history.replaceState(null,'',location.pathname+'?song='+s.id+'&v=lrc-47ab4e8c');
 start()
}
function move(delta,ended=false){
 if(ended&&mode===1){audio.currentTime=0;start();return}
 const i=queue.indexOf(song),len=queue.length;
 if(mode===2&&len>1)delta=1+Math.floor(Math.random()*(len-1));
 select(queue[i<0?(delta<0?len-1:0):(i+delta+len)%len])
}
function setMode(){label('mode',...modes[mode]);remember('mode',mode)}
$('mode').onclick=()=>{mode=(mode+1)%3;setMode();note(modes[mode][1])};
$('play').onclick=toggle;$('prev').onclick=()=>move(-1);$('next').onclick=()=>move(1);
audio.onended=()=>move(1,true);
audio.onplay=audio.onplaying=playback;audio.onpause=()=>{playback();save()};
audio.ontimeupdate=tick;
audio.onloadedmetadata=()=>{if(Number.isFinite(audio.duration)){seek.max=audio.duration;$('duration').textContent=time(audio.duration)}tick()};
audio.onerror=()=>{note('暂时无法播放，请重试或换一首',5000);playback()};
seek.oninput=()=>{audio.currentTime=+seek.value;tick()};
function volume(){
 const v=audio.muted?0:audio.volume;$('vol').value=v;paint($('vol'));label('mute',v?'volume':'volume-3',v?'静音':'取消静音')
}
$('vol').oninput=()=>{audio.volume=+$('vol').value;audio.muted=false;remember('volume',audio.volume);volume()};
$('mute').onclick=()=>{if(!audio.volume)audio.volume=.8;else audio.muted=!audio.muted;volume()};
audio.volume=recall('volume',.8);
$('share').onclick=async()=>{
 const u=new URL(location.protocol==='file:'?'https://huaxiawzk.github.io/feng-music/':location.href);u.search='?song='+song.id+'&v=lrc-47ab4e8c';u.hash='';
 try{if(navigator.share&&small.matches)await navigator.share({title:document.title,url:u.href});
 else{await navigator.clipboard.writeText(u.href);note('歌曲链接已复制')}}
 catch(e){if(e.name!=='AbortError')window.prompt('复制歌曲链接',u.href)}
};
if('mediaSession' in navigator){
 for(const [name,fn] of Object.entries({play:start,pause:()=>audio.pause(),nexttrack:()=>move(1),previoustrack:()=>move(-1),seekto:e=>audio.currentTime=e.seekTime})){
  try{navigator.mediaSession.setActionHandler(name,fn)}catch{}
 }
}
window.addEventListener('pagehide',()=>{save();audio.pause()});
window.addEventListener('resize',()=>{if(follow)center()});
document.addEventListener('keydown',e=>{
 if(e.key==='Escape')library(false);
 if(e.target.closest('input,select,button,a'))return;
 if(e.code==='Space'){e.preventDefault();toggle()}
 if(e.key==='ArrowRight'||e.key==='ArrowLeft')audio.currentTime=Math.max(0,Math.min(+seek.max,audio.currentTime+(e.key==='ArrowRight'?5:-5)))
});
render();library(!small.matches);setMode();volume();
const id=params.get('song')||last.id;
select(songs.find(t=>t.id===id)||songs[0],params.has('song')?0:last.pos)
})();
