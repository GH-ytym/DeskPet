const fs=require("fs"), read=f=>fs.readFileSync(f,"utf8");
const asset=ext=>"dist/assets/"+fs.readdirSync("dist/assets").find(n=>n.endsWith(ext));
const photo="data:image/png;base64,"+fs.readFileSync("visit.png").toString("base64");
const js=read(asset(".js")).replace(/new URL\("visit-[^"]+.png",import.meta.url\).href/,JSON.stringify(photo));
const css=read(asset(".css"));
const page=`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="referrer" content="no-referrer"><title>隔壁 · 双人体验</title>
<style>${css}
body{height:100dvh;display:grid;place-items:center;background:radial-gradient(ellipse at 35% 30%,#fff3df,transparent 50%),#eee8fb}
#app{width:424px;height:604px;max-width:98vw;max-height:calc(100dvh - 88px);position:relative}
main{height:100%;box-shadow:0 20px 65px #533c7922}
main.mini{box-shadow:none}
#tools{position:fixed;bottom:8px;left:0;right:0;display:flex;justify-content:center;flex-wrap:wrap}
#tools button{background:#fff;color:#453368;padding:6px 10px;box-shadow:0 2px 8px #57418311}
#tools button:hover{color:white;background:#6242b8}
#tools button:first-child{background:#6b4ac3;color:white}
</style>
<div id="app"></div><div id="tools"></div>
<script>
const box=document.querySelector("#app"), tools=document.querySelector("#tools");
let cmd,armed=false;
const timing={first:8,gap:30}, actions=["cuddle","yarn","glow","nap","hug","photo","nest","pause","reset","judge","album"];
const key="gebi-web-"+location.pathname;
const token=location.hash.slice(1);
let saved=JSON.parse(localStorage.getItem(key)||"null");
if(/^[a-f0-9]{32}$/.test(token)&&!saved?.room)saved={...saved,room:token,url:"wss://124.220.23.245/gebi",name:"访客",pet:{id:crypto.randomUUID(),name:"橘子",coat:"#ffb477",wear:"围巾"}};
history.replaceState(null,"",location.pathname);
window.onPetCommand=f=>cmd=f;
const run=i=>cmd({action:actions[i],timing,armed});
["配对与设置","串门","玩球","萤火虫","打盹","抱抱","送图","猫窝","暂停 / 继续","复位","现在判断","回忆录"].forEach((s,i)=>{
 const b=document.createElement("button");b.textContent=s;b.onclick=()=>i?run(i-1):cmd("settings");tools.append(b);
});
addEventListener("keydown",e=>{const i=Number(e.key.slice(1));if(armed&&/^F([1-9]|10|11)$/.test(e.key)){e.preventDefault();if(!e.repeat)run(i-1)}});
window.desk=async(op,a,b)=>{
 if(op==="load"){setTimeout(()=>cmd("settings"),120);return {id:"home",json:saved?JSON.stringify(saved):null,home:true,timing}}
 if(op==="store"){localStorage.setItem(key,a);return}
 if(op==="interfaces")return [];
 if(op==="sense")return {state:"浏览",ready:true,locked:false};
 if(op==="menu")return cmd("settings");
 if(op==="booth"){armed=a;cmd({action:"armed",armed,timing});return}
 if(op==="pauseStatus")tools.children[8].textContent=a?"继续":"暂停";
 if(op==="size"){
 const [w,h]=({hint:[Math.max(264,b||0),188],chat:[326,438],bar:[326,201],arc:[310,310],popup:[330,442],nest:[392,510],full:[424,604]})[a]||[b||132,132];
 box.style.width=w+"px";box.style.height=h+"px";box.style.zoom=h<=201?1.6:1;return false;
 }
 if(op==="sample"){const data="${photo}".split(",")[1];return {data,name:"隔壁.png",mime:"image/png",size:atob(data).length}}
 if(op==="link"&&/^https?:/i.test(a))window.open(a,"_blank","noopener,noreferrer");
 if(op==="save"){const link=document.createElement("a");link.download=a;link.href="data:application/octet-stream;base64,"+b;link.click()}
};
</script><script type="module">${js.replaceAll("</script","<\\/script")}</script></html>`;
fs.writeFileSync("release/play.html",page);
