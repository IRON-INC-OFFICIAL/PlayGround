(() => {
  'use strict';
  const canvas = document.getElementById('world');
  const ctx = canvas.getContext('2d');
  const ui = {
    mic: document.getElementById('mic-btn'), micLabel: document.getElementById('mic-label'), micNotice: document.getElementById('mic-notice'), micText: document.getElementById('mic-notice-text'),
    help: document.getElementById('help-modal'), toast: document.getElementById('toast'), count: document.getElementById('orb-count'), fill: document.getElementById('progress-fill'), quest: document.getElementById('quest-status'), location: document.getElementById('location-label'), coords: document.getElementById('coords-label')
  };
  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));
  const rand = (a,b) => a + Math.random()*(b-a);
  let W=0,H=0,dpr=1,time=0,last=0,toastTimer=0;
  const player = {x:0,z:0,vx:0,vz:0,y:0,vy:0,yaw:0,pitch:-.08,armSwing:0};
  const keys = new Set(), touch = new Set();
  const camera = {x:0,y:0,z:0,yaw:0,pitch:0};
  const orbs = [], particles = [];
  let collected=0, micOn=false, stream=null, audioCtx=null, soundOn=true, pointer=null, pointerHeld=false, hopCooldown=0;
  const landmarks = [
    {x:0,z:0,type:'fountain',name:'FOUNTAIN PLAZA'}, {x:-8,z:-7,type:'tree',name:'CLOUD MEADOW'}, {x:9,z:-9,type:'arch',name:'RAINBOW WALK'}, {x:-12,z:7,type:'island',name:'FLOATING ISLES'}, {x:12,z:8,type:'tree',name:'CLOUD MEADOW'}
  ];
  for(let i=0;i<5;i++){const a=i*1.256+0.4;orbs.push({x:Math.cos(a)*(8+Math.random()*5),z:Math.sin(a)*(8+Math.random()*5),y:1.55+Math.random()*.55,phase:Math.random()*7,got:false});}
  const clouds=[]; for(let i=0;i<22;i++) clouds.push({x:rand(-38,38),y:rand(-4,7),z:rand(-32,5),s:rand(.8,2.4),speed:rand(.15,.55),tone:i%3});
  const keyLight={x:-.4,y:.85,z:-.35};
  function resize(){dpr=Math.min(devicePixelRatio||1,2);W=innerWidth;H=innerHeight;canvas.width=Math.floor(W*dpr);canvas.height=Math.floor(H*dpr);canvas.style.width=W+'px';canvas.style.height=H+'px';ctx.setTransform(dpr,0,0,dpr,0,0);}
  addEventListener('resize',resize);resize();
  function project(x,y,z){
    const dx=x-camera.x,dy=y-camera.y,dz=z-camera.z,cy=Math.cos(camera.yaw),sy=Math.sin(camera.yaw),cp=Math.cos(camera.pitch),sp=Math.sin(camera.pitch);
    const rx=dx*cy-dz*sy, rz=dx*sy+dz*cy, ry=dy*cp-rz*sp, depth=dy*sp+rz*cp;
    if(depth<.18)return null;
    const focal=Math.min(W,H)*.8, scale=focal/depth;
    return {x:W*.5+rx*scale,y:H*.47-ry*scale,scale,depth};
  }
  function poly(points,fill,stroke=null,width=1){ctx.beginPath();points.forEach((p,i)=>i?ctx.lineTo(p.x,p.y):ctx.moveTo(p.x,p.y));ctx.closePath();ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=width;ctx.stroke();}}
  function ellipseAt(p,rx,ry,fill,stroke){if(!p)return;ctx.beginPath();ctx.ellipse(p.x,p.y,Math.max(.5,rx),Math.max(.5,ry),0,0,Math.PI*2);ctx.fillStyle=fill;ctx.fill();if(stroke){ctx.strokeStyle=stroke;ctx.lineWidth=1;ctx.stroke();}}
  function line(a,b,color,width=1){if(!a||!b)return;ctx.beginPath();ctx.moveTo(a.x,a.y);ctx.lineTo(b.x,b.y);ctx.strokeStyle=color;ctx.lineWidth=width;ctx.lineCap='round';ctx.stroke();}
  function gradientSky(){const g=ctx.createLinearGradient(0,0,0,H);g.addColorStop(0,'#a9e5e7');g.addColorStop(.33,'#c7eff0');g.addColorStop(.62,'#e1f8eb');g.addColorStop(1,'#c6eadc');ctx.fillStyle=g;ctx.fillRect(0,0,W,H);
    const sun=ctx.createRadialGradient(W*.71,H*.22,0,W*.71,H*.22,Math.min(W,H)*.44);sun.addColorStop(0,'rgba(255,255,225,.7)');sun.addColorStop(.22,'rgba(255,255,227,.24)');sun.addColorStop(1,'rgba(255,255,255,0)');ctx.fillStyle=sun;ctx.fillRect(0,0,W,H);
    const h=H*.49;let g2=ctx.createLinearGradient(0,h-50,0,h+110);g2.addColorStop(0,'rgba(232,251,238,0)');g2.addColorStop(.5,'rgba(233,250,231,.54)');g2.addColorStop(1,'rgba(234,250,232,0)');ctx.fillStyle=g2;ctx.fillRect(0,h-50,W,160);
  }
  function drawCloud(c){const p=project(c.x,c.y,c.z);if(!p)return;const s=p.scale*c.s*.55;if(s<1)return;ctx.save();ctx.globalAlpha=clamp(1-p.depth/55,.12,.58);ctx.fillStyle=c.tone===0?'#f7ffef':c.tone===1?'#edfaff':'#f6f5ff';ctx.shadowColor='#fff';ctx.shadowBlur=s*.5;ctx.beginPath();ctx.ellipse(p.x,p.y,s*1.15,s*.34,0,0,Math.PI*2);ctx.ellipse(p.x-s*.48,p.y+s*.02,s*.55,s*.34,0,0,Math.PI*2);ctx.ellipse(p.x+s*.34,p.y-s*.1,s*.6,s*.4,0,0,Math.PI*2);ctx.fill();ctx.restore();}
  function ground(){
    const horizon=H*.49; const g=ctx.createLinearGradient(0,horizon,0,H);g.addColorStop(0,'#d7f0dc');g.addColorStop(.4,'#a7dec9');g.addColorStop(1,'#84cdbf');ctx.fillStyle=g;ctx.fillRect(0,horizon,W,H-horizon);
    const near=project(-500,0,60),far=project(500,0,60);if(near&&far){ctx.fillStyle='rgba(137,206,182,.18)';ctx.fillRect(0,horizon,W,H-horizon);}
    // Wide soft stepping-stone paths.
    for(let i=0;i<16;i++){const a=i*Math.PI*2/16, r=7.6;const x=Math.cos(a)*r,z=Math.sin(a)*r;const p=project(x,.015,z);if(!p)continue;const s=p.scale*.56;ellipseAt(p,s*.72,s*.26,'rgba(245,255,231,.62)','rgba(255,255,255,.32)');}
    // quiet garden grid glimmers
    ctx.save();ctx.globalAlpha=.16;for(let i=-16;i<=16;i+=2){line(project(i,.01,-18),project(i,.01,18),'#eaffea',1);line(project(-18,.01,i),project(18,.01,i),'#eaffea',1);}ctx.restore();
  }
  function drawTree(x,z,scale=1){const base=project(x,0,z),top=project(x,2.5*scale,z);if(!base||!top)return;const s=base.scale;line(base,top,'#70bca7',Math.max(2,s*.085));for(let i=0;i<5;i++){const y=1.1+i*.36;const p=project(x+(i%2?.13:-.13)*scale,y*scale,z);if(p)ellipseAt(p,s*(.42-i*.035),s*(.22-i*.018),['#a8e7c7','#c7efcd','#83d5c1'][i%3],'rgba(255,255,255,.52)');}for(let i=0;i<3;i++){const p=project(x+Math.sin(i*2)*.28*scale,2.3*scale,z+Math.cos(i*2)*.23*scale);if(p)ellipseAt(p,s*.15,s*.09,'#f3d9ac');}}
  function drawFountain(x,z){const p=project(x,.05,z), rim=project(x,1.05,z);if(!p||!rim)return;const s=p.scale;ellipseAt(p,s*2.15,s*.63,'#8bcfc6','#f5fff0');ellipseAt(p,s*1.78,s*.49,'#b3ece2','#e8fff3');const top=project(x,.9,z);line(p,top,'#74beb7',s*.18);ellipseAt(top,s*.53,s*.23,'#d7f5e8','#fff');for(let i=0;i<5;i++){const side=project(x+Math.sin(i*1.25)*.43,.5+Math.cos(i)*.1,z+Math.cos(i*1.25)*.33);line(top,side,'rgba(223,255,241,.8)',Math.max(1,s*.035));}}
  function drawArch(x,z,scale=1){const p1=project(x-.7*scale,0,z),p2=project(x-.7*scale,1.7*scale,z),p3=project(x,2.5*scale,z),p4=project(x+.7*scale,1.7*scale,z),p5=project(x+.7*scale,0,z);if(!p1||!p2||!p3||!p4||!p5)return;line(p1,p2,'#83d8c6',Math.max(3,p1.scale*.17));line(p2,p3,'#a7e8d2',Math.max(3,p2.scale*.17));line(p3,p4,'#f0cadf',Math.max(3,p3.scale*.16));line(p4,p5,'#8dd8d0',Math.max(3,p5.scale*.17));}
  function drawFlower(x,z,hue=0){const p=project(x,.14,z);if(!p)return;const r=Math.max(2,p.scale*.11);for(let i=0;i<5;i++){ctx.beginPath();ctx.ellipse(p.x+Math.cos(i*1.256)*r*.55,p.y+Math.sin(i*1.256)*r*.45,r*.36,r*.23,i*1.256,0,Math.PI*2);ctx.fillStyle=['#ffd6db','#fff1bb','#d8ccff'][hue%3];ctx.fill();}ellipseAt({x:p.x,y:p.y},r*.15,r*.1,'#fff8d8');}
  function drawOrb(o){if(o.got)return;const y=o.y+Math.sin(time*1.7+o.phase)*.15,p=project(o.x,y,o.z);if(!p)return;const r=clamp(p.scale*.105,2,40);ctx.save();ctx.shadowColor='#fff5ab';ctx.shadowBlur=r*1.6;const g=ctx.createRadialGradient(p.x-r*.25,p.y-r*.3,1,p.x,p.y,r);g.addColorStop(0,'#fff');g.addColorStop(.25,'#fff4bd');g.addColorStop(.7,'#ffe294');g.addColorStop(1,'#ffc980');ellipseAt(p,r,r,'#ffe7a0');ctx.fillStyle=g;ctx.beginPath();ctx.arc(p.x,p.y,r,0,Math.PI*2);ctx.fill();ctx.restore();ctx.strokeStyle='rgba(255,255,255,.72)';ctx.lineWidth=1;ctx.beginPath();ctx.arc(p.x,p.y,r*1.45,time+o.phase,time+o.phase+Math.PI*1.35);ctx.stroke();}
  function drawBot(){let head=project(player.x,1.35+player.y,player.z),body=project(player.x,0.92+player.y,player.z),shadow=project(player.x,.025,player.z);if(!head||!body)return;const s=Math.max(Math.min(head.scale, Math.min(W,H)*.16), Math.min(W,H)*.08);head={...head,x:W*.5,y:H*.67-s*.55};body={...body,x:W*.5,y:H*.67};shadow={...shadow,x:W*.5,y:H*.67+s*.38};ellipseAt(shadow,s*.48,s*.14,'rgba(79,142,126,.2)');
    // Tiny rounded body, no legs!
    const bw=s*.31,bh=s*.31;ctx.save();ctx.translate(body.x,body.y);ctx.rotate(-player.vx*.12);ctx.fillStyle='#f8ffed';ctx.strokeStyle='#b8e4d7';ctx.lineWidth=Math.max(1,s*.025);ctx.beginPath();ctx.roundRect(-bw*.74,-bh*.42,bw*1.48,bh*1.3,bw*.38);ctx.fill();ctx.stroke();ctx.fillStyle='#9ce1d2';ctx.beginPath();ctx.roundRect(-bw*.48,bh*.32,bw*.96,bh*.18,bh*.09);ctx.fill();ctx.restore();
    // Arms swing/extend forward, ending in soft mitts.
    const swing=Math.sin(time*4+player.armSwing)*.06+(pointerHeld?.17:0), armY=.98+player.y;
    for(const side of [-1,1]){const shoulder=project(player.x+side*.24,.99+player.y,player.z),elbow=project(player.x+side*(.42+swing),armY+.12,player.z-.02),hand=project(player.x+side*(.58+swing*1.7),armY+.04,player.z-.12-(pointerHeld?.18:0));if(!shoulder||!elbow||!hand)continue;line(shoulder,elbow,'#e5fff0',Math.max(3,s*.08));line(elbow,hand,'#d7f7e9',Math.max(3,s*.075));ellipseAt(hand,s*.095,s*.075,'#f7ffed','#b8e7d8');}
    // Head, antenna and glass faceplate
    ctx.save();ctx.shadowColor='rgba(52,142,146,.18)';ctx.shadowBlur=s*.08;ellipseAt(head,s*.36,s*.32,'#f9fff0','#acdccc');ctx.restore();const face={x:head.x,y:head.y+s*.015};ellipseAt(face,s*.248,s*.195,'#78c9c4','#d8fff1');for(const off of [-.085,.085]){const blink=(Math.sin(time*1.6+off*20)>0.994);ellipseAt({x:face.x+off*s, y:face.y-(blink?0:s*.008)},s*.029,blink?s*.009:s*.046,'#f7fff0');}ctx.beginPath();ctx.arc(face.x,face.y+s*.075,s*.032,0,Math.PI);ctx.strokeStyle='#f7fff0';ctx.lineWidth=Math.max(1,s*.014);ctx.stroke();const ant=project(player.x,1.75+player.y,player.z);line(head,ant,'#b1e6d4',Math.max(1,s*.026));ellipseAt(ant,s*.055,s*.055,'#ffb8c5');
  }
  function drawWorld(){gradientSky();clouds.forEach(drawCloud);ground();const things=[];landmarks.forEach(l=>things.push({d:Math.hypot(l.x-camera.x,l.z-camera.z),fn:()=>{if(l.type==='fountain')drawFountain(l.x,l.z);else if(l.type==='tree')drawTree(l.x,l.z,1.2);else if(l.type==='arch')drawArch(l.x,l.z,1.3);else{drawTree(l.x,l.z,.8);drawArch(l.x+2,l.z-1,.8);}}}));
    for(let i=0;i<34;i++){const a=i*2.399,r=3.2+(i%9)*1.6,x=Math.cos(a)*r,z=Math.sin(a)*r;things.push({d:Math.hypot(x-camera.x,z-camera.z),fn:()=>drawFlower(x,z,i%3)});}
    orbs.forEach(o=>things.push({d:Math.hypot(o.x-camera.x,o.z-camera.z)-.1,fn:()=>drawOrb(o)}));things.sort((a,b)=>b.d-a.d).forEach(t=>t.fn());drawBot();
    for(let i=particles.length-1;i>=0;i--){const p=particles[i];p.life-=.016;p.y+=p.vy*.016;p.vy-=.7*.016;if(p.life<=0){particles.splice(i,1);continue;}const q=project(p.x,p.y,p.z);if(q)ellipseAt(q,q.scale*.024,q.scale*.024,`rgba(255,245,196,${clamp(p.life,0,1)})`);}
  }
  function input(dt){let forward=0,side=0;if(keys.has('KeyW')||keys.has('ArrowUp')||touch.has('forward'))forward++;if(keys.has('KeyS')||keys.has('ArrowDown')||touch.has('back'))forward--;if(keys.has('KeyA')||keys.has('ArrowLeft')||touch.has('left'))side--;if(keys.has('KeyD')||keys.has('ArrowRight')||touch.has('right'))side++;if(pointerHeld){forward+=.28;player.armSwing+=dt*8;}
    const speed=4.2, c=Math.cos(player.yaw),s=Math.sin(player.yaw);const dx=(side*c+forward*s),dz=(-side*s+forward*c),len=Math.hypot(dx,dz)||1;player.vx+=dx/len*speed*dt;player.vz+=dz/len*speed*dt;
    // Gorilla-tag inspired hand pushes: movement is momentum + arm push, not walking.
    const friction=Math.pow(.84,dt*60);player.vx*=friction;player.vz*=friction;player.x+=player.vx*dt;player.z+=player.vz*dt;
    if(Math.hypot(player.x,player.z)>24){const d=Math.hypot(player.x,player.z);player.x*=24/d;player.z*=24/d;player.vx*=-.28;player.vz*=-.28;}
    hopCooldown-=dt;if((keys.has('Space')||touch.has('hop'))&&hopCooldown<=0){player.vy=5;hopCooldown=.45;player.armSwing+=1.2;}
    player.vy-=9.5*dt;player.y+=player.vy*dt;if(player.y<0){if(player.vy< -2){player.vy=-player.vy*.23;}else player.vy=0;player.y=0;}
    camera.x+=(player.x-camera.x)*Math.min(1,dt*5);camera.z+=(player.z+4.1-camera.z)*Math.min(1,dt*5);camera.y+=(1.22+player.y-camera.y)*Math.min(1,dt*5);camera.yaw+=((player.yaw-camera.yaw))*Math.min(1,dt*6);camera.pitch+=((player.pitch-camera.pitch))*Math.min(1,dt*6);
    clouds.forEach(c=>{c.x+=c.speed*dt;if(c.x>40)c.x=-40;});time+=dt;
    for(const o of orbs){if(o.got)continue;if(Math.hypot(player.x-o.x,player.z-o.z)<.72&&Math.abs(player.y+1-o.y)<1.15){o.got=true;collected++;ui.count.textContent=collected;ui.fill.style.width=(collected/5*100)+'%';ui.quest.textContent=collected===5?'All the daydreams are home! ☁':'A daydream found! Keep wandering ✨';popToast(collected===5?'All 5 daydreams found! You made the garden glow ✨':'Daydream found! '+collected+' / 5 ✨');for(let i=0;i<15;i++)particles.push({x:o.x,y:o.y,z:o.z,vx:rand(-1,1),vy:rand(.2,2),life:rand(.4,1)});playPing();}}
    const near=landmarks.find(l=>Math.hypot(player.x-l.x,player.z-l.z)<2.5);ui.location.textContent=near?near.name:'CLOUD MEADOW';ui.coords.textContent='N '+String(Math.round(player.z+24)).padStart(2,'0')+' · E '+String(Math.round(player.x+24)).padStart(2,'0');
  }
  function loop(now){const dt=Math.min(.04,(now-last)/1000||.016);last=now;input(dt);ctx.clearRect(0,0,W,H);drawWorld();requestAnimationFrame(loop);}requestAnimationFrame(loop);
  function popToast(text){ui.toast.textContent=text;ui.toast.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>ui.toast.classList.remove('show'),2300);}
  function playPing(){if(!soundOn)return;try{audioCtx ||= new (window.AudioContext||window.webkitAudioContext)();const osc=audioCtx.createOscillator(),gain=audioCtx.createGain();osc.type='sine';osc.frequency.setValueAtTime(660,audioCtx.currentTime);osc.frequency.exponentialRampToValueAtTime(1050,audioCtx.currentTime+.12);gain.gain.setValueAtTime(.08,audioCtx.currentTime);gain.gain.exponentialRampToValueAtTime(.001,audioCtx.currentTime+.34);osc.connect(gain);gain.connect(audioCtx.destination);osc.start();osc.stop(audioCtx.currentTime+.35);}catch(_){}}
  addEventListener('keydown',e=>{if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();keys.add(e.code);if(e.code==='Escape'){ui.help.classList.remove('show');ui.micNotice.classList.remove('show');}});addEventListener('keyup',e=>keys.delete(e.code));
  canvas.addEventListener('pointerdown',e=>{if(e.pointerType==='mouse'&&e.button===0){pointerHeld=true;canvas.setPointerCapture(e.pointerId);}else{pointer={x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);}});
  canvas.addEventListener('pointermove',e=>{if(pointer){player.yaw=clamp(player.yaw-(e.clientX-pointer.x)*.004,-2.5,2.5);player.pitch=clamp(player.pitch-(e.clientY-pointer.y)*.002,-.5,.4);pointer={x:e.clientX,y:e.clientY};}});
  function endPointer(){pointer=null;pointerHeld=false;}canvas.addEventListener('pointerup',endPointer);canvas.addEventListener('pointercancel',endPointer);
  document.querySelectorAll('[data-move]').forEach(btn=>{const val=btn.dataset.move;btn.addEventListener('pointerdown',e=>{e.preventDefault();touch.add(val);btn.setPointerCapture(e.pointerId);});['pointerup','pointercancel','lostpointercapture'].forEach(ev=>btn.addEventListener(ev,()=>touch.delete(val)));});
  document.getElementById('touch-hop').addEventListener('pointerdown',e=>{e.preventDefault();touch.add('hop');});document.getElementById('touch-hop').addEventListener('pointerup',()=>touch.delete('hop'));document.getElementById('touch-hop').addEventListener('pointercancel',()=>touch.delete('hop'));
  const push=document.getElementById('touch-push');push.addEventListener('pointerdown',e=>{e.preventDefault();pointerHeld=true;});['pointerup','pointercancel','lostpointercapture'].forEach(ev=>push.addEventListener(ev,()=>pointerHeld=false));
  ui.mic.addEventListener('click',async()=>{if(micOn){if(stream)stream.getTracks().forEach(t=>t.stop());stream=null;micOn=false;ui.mic.classList.remove('is-on');ui.micLabel.textContent='MIC OFF';ui.micText.textContent='Your mic is off. Turn it on to check your device.';ui.micNotice.classList.add('show');return;}if(!navigator.mediaDevices?.getUserMedia){ui.micText.textContent='Microphone access needs HTTPS and a supported browser.';ui.micNotice.classList.add('show');return;}try{stream=await navigator.mediaDevices.getUserMedia({audio:true});micOn=true;ui.mic.classList.add('is-on');ui.micLabel.textContent='MIC ON';ui.micText.textContent='Mic ready on this device. Voice chat is a preview in this solo garden.';ui.micNotice.classList.add('show');}catch(e){ui.micText.textContent=e.name==='NotAllowedError'?'Mic permission was not granted. You can change this in browser settings.':'Could not access a microphone on this device.';ui.micNotice.classList.add('show');}});
  document.getElementById('notice-close').addEventListener('click',()=>ui.micNotice.classList.remove('show'));document.getElementById('help-btn').addEventListener('click',()=>ui.help.classList.add('show'));document.getElementById('close-help').addEventListener('click',()=>ui.help.classList.remove('show'));ui.help.addEventListener('click',e=>{if(e.target===ui.help)ui.help.classList.remove('show');});document.getElementById('sound-btn').addEventListener('click',e=>{soundOn=!soundOn;e.currentTarget.textContent=soundOn?'♫':'♪';e.currentTarget.style.opacity=soundOn?'1':'.55';if(soundOn)playPing();});
})();
