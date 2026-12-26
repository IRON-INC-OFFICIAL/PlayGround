import * as THREE from 'https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js';
import { Reflector } from 'https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/objects/Reflector.js';

(() => {
  'use strict';
  const el = (id) => document.getElementById(id);
  const ui = {room:el('room-name'),loc:el('location-label'),depth:el('coords-label'),objective:el('objective-text'),sub:el('objective-sub'),prompt:el('interact-prompt'),promptLabel:el('interact-label'),count:el('orb-count'),fill:el('progress-fill'),quest:el('quest-status'),toast:el('toast'),help:el('help-modal'),mic:el('mic-btn'),micLabel:el('mic-label'),micNotice:el('mic-notice'),micText:el('mic-notice-text')};
  const renderer = new THREE.WebGLRenderer({canvas:el('world'),antialias:true,powerPreference:'high-performance'});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.75)); renderer.setSize(innerWidth,innerHeight); renderer.shadowMap.enabled=true; renderer.shadowMap.type=THREE.PCFSoftShadowMap;
  renderer.toneMapping=THREE.ACESFilmicToneMapping; renderer.toneMappingExposure=1.08; renderer.outputColorSpace=THREE.SRGBColorSpace;
  const scene=new THREE.Scene(); scene.background=new THREE.Color(0x081317); scene.fog=new THREE.FogExp2(0x09191b,.012);
  const camera=new THREE.PerspectiveCamera(74,innerWidth/innerHeight,.08,180); camera.position.set(0,1.62,2.5); scene.add(camera);
  const clock=new THREE.Clock(); const mat=(color,roughness=.7,metalness=.05,extra={})=>new THREE.MeshStandardMaterial({color,roughness,metalness,...extra});
  const M={wall:mat(0x253436,.82),wall2:mat(0x182629,.8),floor:mat(0x293b39,.3,.45),dark:mat(0x10191b,.65,.35),trim:mat(0x78958a,.38,.55),white:mat(0xb7c9b9,.32,.35),teal:mat(0x45d2af,.22,.3,{emissive:0x1a7554,emissiveIntensity:1.4}),amber:mat(0xffa94f,.25,.2,{emissive:0xb24713,emissiveIntensity:1.4}),red:mat(0xff5353,.25,.15,{emissive:0x9f1018,emissiveIntensity:1.2}),glass:mat(0x6bc4bf,.18,.15,{transparent:true,opacity:.23,side:THREE.DoubleSide}),plant:mat(0x3d8c68,.8),purple:mat(0x7b69b0,.4,.4,{emissive:0x28204b,emissiveIntensity:.5}),rust:mat(0x80533c,.8,.3),water:mat(0x326f78,.18,.35,{transparent:true,opacity:.78})};
  const player={x:0,z:2.5,yaw:0,pitch:0,vx:0,vz:0,vy:0,grounded:true}; const keys=new Set(),touch=new Set();
  let started=false,doorOpen=false,collected=0,held=false,drag=null,toastTimer=0,micStream=null,audio=null,soundOn=true,lastTime=0; const interactables=[];const cores=[];const materialsToFlicker=[];
  const boxGeo=new THREE.BoxGeometry(1,1,1), sphereGeo=new THREE.SphereGeometry(1,20,14), cylGeo=new THREE.CylinderGeometry(1,1,1,20), rnd=(a,b)=>a+Math.random()*(b-a), clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
  function box(parent,x,y,z,sx,sy,sz,material,cast=true){const o=new THREE.Mesh(boxGeo,material);o.position.set(x,y,z);o.scale.set(sx,sy,sz);o.castShadow=cast;o.receiveShadow=true;parent.add(o);return o;}
  function sphere(parent,x,y,z,s,material){const o=new THREE.Mesh(sphereGeo,material);o.position.set(x,y,z);o.scale.setScalar(s);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o;}
  function cylinder(parent,x,y,z,r1,r2,h,material,segments=20){const o=new THREE.Mesh(new THREE.CylinderGeometry(r1,r2,h,segments),material);o.position.set(x,y,z);o.castShadow=true;o.receiveShadow=true;parent.add(o);return o;}
  function pointLight(x,y,z,color,intensity,distance){const l=new THREE.PointLight(color,intensity,distance,2);l.position.set(x,y,z);scene.add(l);return l;}
  function areaBase(x,z,w,d,floorMat=M.floor){box(scene,x,-.18,z,w,.36,d,floorMat);for(let a=-w/2+1;a<w/2;a+=2)box(scene,x+a,-.005,z,.035,.012,d-.4,M.trim,false);for(let b=-d/2+1;b<d/2;b+=2)box(scene,x,-.004,z+b,w-.4,.012,.035,M.trim,false);}
  function strip(x,y,z,length,axis='z',color=0x75edc3){const m=new THREE.MeshStandardMaterial({color,emissive:color,emissiveIntensity:2,roughness:.25});const o=box(scene,x,y,z,axis==='x'?length:.08,.045,axis==='z'?length:.08,m,false);return o;}
  function wallRun(x,z,len,axis='z',height=5,material=M.wall){return box(scene,x,height/2,z,axis==='x'?len:.35,height,axis==='z'?len:.35,material);}
  function ceilingLight(x,y,z,color=0x8effd0,scale=1){const m=new THREE.MeshStandardMaterial({color,emissive:color,emissiveIntensity:3});box(scene,x,y,z,1.1*scale,.045,.13*scale,m,false);const l=pointLight(x,y-.3,z,color,1.2*scale,7*scale);materialsToFlicker.push({light:l,base:l.intensity,phase:rnd(0,8)});}
  function archway(x,z,width=4,height=4.2,material=M.trim){box(scene,x-width/2,.5,z,.3,1,.35,material);box(scene,x+width/2,.5,z,.3,1,.35,material);box(scene,x,height,z,.32,.35,.35,material);box(scene,x-width/2,height/2,z,.35,height,.35,material);box(scene,x+width/2,height/2,z,.35,height,.35,material);}
  function makeLobby(){
    areaBase(0,-2,18,28);wallRun(-9,-2,28,'z',6);wallRun(9,-2,28,'z',6);box(scene,0,3,12,18,6,.5,M.wall);box(scene,-5,3,-12,8,6,.5,M.wall);box(scene,5,3,-12,8,6,.5,M.wall);
    box(scene,0,6,-2,18,.45,28,M.wall2);for(let z=-12;z<=8;z+=4){box(scene,-8.45,3,z,.7,6,.7,M.wall2);box(scene,8.45,3,z,.7,6,.7,M.wall2);}
    for(let x=-7;x<=7;x+=2)strip(x,.08,-2,25,'z',x%4===0?0x32574c:0x2d4944);
    for(let z=-10;z<=7;z+=4){ceilingLight(-4.5,5.55,z,0x8effce,1.1);ceilingLight(4.5,5.55,z,0x8effce,1.1);}
    // Arrival desk and a dead system terminal.
    box(scene,-2.7,.62,2.4,4,.95,1.25,M.dark);box(scene,-2.7,1.15,2.4,4,.12,1.25,M.trim);box(scene,-2.7,1.23,1.95,2.1,.035,.035,M.teal,false);
    const terminal=box(scene,-2.7,1.7,1.82,1.25,.9,.13,M.dark);terminal.rotation.x=-.16;box(scene,-2.7,1.7,1.73,1.05,.62,.025,M.teal,false);
    const sign=box(scene,0,4.85,-11.62,5.2,1.25,.18,M.dark);box(scene,0,4.85,-11.5,4.7,.055,.035,M.teal,false);
    // Mirror wall: live planar reflection, framed in oxidized brass.
    box(scene,7.12,2.2,-1,.18,4.15,3.5,M.trim);const mirror=new Reflector(new THREE.PlaneGeometry(3.25,3.85),{clipBias:.003,textureWidth:Math.min(innerWidth*1.5,1600),textureHeight:Math.min(innerHeight*1.5,1200),color:0x82958a});mirror.position.set(7.01,2.2,-1);mirror.rotation.y=-Math.PI/2;scene.add(mirror);
    for(const x of [6.9,7.14])for(const y of [.45,3.95])sphere(scene,x,y,-1,0.07,M.amber);
    box(scene,6.93,4.47,-1,.15,.5,3.4,M.wall2);box(scene,6.92,.03,-1,.15,.12,3.4,M.wall2);
    // Heavy segmented blast door and illuminated access switch.
    box(scene,-2.25,2.4,-12.13,3.35,4.8,.65,M.dark);box(scene,2.25,2.4,-12.13,3.35,4.8,.65,M.dark);
    const panels=[];for(const side of [-1,1]){const panel=box(scene,side*.96,2.15,-12.18,1.87,4.3,.62,M.wall2);box(scene,side*.96,2.15,-11.84,1.58,3.95,.12,M.white);box(scene,side*.96,2.15,-11.76,.07,3.5,.06,M.trim,false);box(scene,side*.96,3.9,-11.74,1.4,.045,.06,M.teal,false);panels.push({mesh:panel,side,closed:side*.96});}
    for(let y=.4;y<4.3;y+=.65)box(scene,0,y,-11.82,.15,.12,.09,M.amber,false);
    box(scene,3.65,1.42,-10.8,.45,1.2,.35,M.dark);box(scene,3.65,2.1,-10.59,.24,.19,.08,M.amber,false);box(scene,3.65,1.63,-10.58,.25,.2,.07,M.white,false);
    interactables.push({x:3.65,z:-10.8,r:2.35,label:'Open the blast door',action:()=>{if(!doorOpen){doorOpen=true;ui.objective.textContent='Enter the lower facility';ui.sub.textContent='The emergency corridor is open.';toast('ACCESS GRANTED · DOOR MOTOR ENGAGED');}else toast('The blast door is already open.');}});
    return panels;
  }
  function makeCorridors(){
    areaBase(0,-57,9,90);wallRun(-4.65,-57,90,'z',5,M.wall2);wallRun(4.65,-57,90,'z',5,M.wall2);box(scene,0,5,-57,9,.35,90,M.wall2);
    for(let z=-16;z>-101;z-=5){strip(-3.9,.08,z,3,'z',0x33534a);strip(3.9,.08,z,3,'z',0x33534a);ceilingLight(0,4.65,z,0x6ad6ae,.72);}
    // Cross passageways connect the spine to four enormous chambers.
    for(const [x,z,w] of [[-10,-29,20],[11,-44,22],[-10,-65,20],[11,-82,22]]){areaBase(x,z,w,5);wallRun(x,z-2.5,w,'x',4,M.wall2);wallRun(x,z+2.5,w,'x',4,M.wall2);}
    for(const [x,z] of [[-3,-29],[3,-29],[-3,-65],[3,-65]])ceilingLight(x,3.8,z,0x87dcb9,.55);
    // Observation windows imply more building beyond the playable wings.
    for(const z of [-35,-51,-72,-91]){box(scene,-4.42,2.1,z, .045,1.6,2.5,M.glass);box(scene,4.42,2.1,z,.045,1.6,2.5,M.glass);}
  }
  const zones=[];
  function roomShell(x,z,w,d,color){areaBase(x,z,w,d,M.dark);for(const side of [-1,1]){const edge=x+side*w/2;box(scene,edge,2.9,z-d/2+1.5,.35,5.8,3,M.wall2);box(scene,edge,2.9,z+d/2-1.5,.35,5.8,3,M.wall2);box(scene,edge,5.25,z,.4,1.1,4.4,M.wall2);for(let zz=z-d/2+1;zz<z+d/2;zz+=4)box(scene,edge-side*.18,2.9,zz,.12,5.8,.18,M.trim);}box(scene,x,5.8,z,w,.35,d,M.wall2);for(let xx=x-w/2+2;xx<x+w/2;xx+=4)ceilingLight(xx,5.55,z,color,.8);}
  function createCore(x,y,z,index){const group=new THREE.Group();group.position.set(x,y,z);scene.add(group);const coreMat=new THREE.MeshStandardMaterial({color:0xa9ffe2,emissive:0x42ffc4,emissiveIntensity:2.8,metalness:.3,roughness:.2});const core=new THREE.Mesh(new THREE.OctahedronGeometry(.48,1),coreMat);core.castShadow=true;group.add(core);const ring=new THREE.Mesh(new THREE.TorusGeometry(.7,.025,8,40),M.teal);ring.rotation.x=Math.PI/2;group.add(ring);const base=cylinder(group,0,-.55,0,.6,.42,.35,M.dark);base.position.y=-.72;const l=new THREE.PointLight(0x69ffcf,2,6);group.add(l);cores.push({group,core,ring,x,y,z,got:false,index});interactables.push({x,z,r:2.2,label:'Recover memory core',action:()=>{const c=cores[index];if(!c||c.got)return;c.got=true;c.group.visible=false;collected++;ui.count.textContent=collected;ui.fill.style.width=`${collected/3*100}%`;ui.quest.textContent=collected===3?'Signal restored. Something answered.':'Recovered memory core '+collected+' of 3';if(collected===3){ui.objective.textContent='Reach the observation deck';ui.sub.textContent='A signal is coming from above.';}toast(collected===3?'SIGNAL RESTORED · UNKNOWN SOURCE DETECTED':'MEMORY CORE RECOVERED · '+collected+' / 3');ping(collected===3?880:660);}});}
  function makeGreenhouse(){const x=-17,z=-29,w=19,d=17;roomShell(x,z,w,d,0x76e9ba);zones.push({x,z,r:11,name:'OVERGROWN BIODOME',room:'BIODOME / EAST WING',objective:'Search the greenhouse',sub:'Something has grown through the glass.'});
    // Broken glass dome ribs and alien maintenance garden.
    const domeMat=new THREE.MeshStandardMaterial({color:0x9be9cf,roughness:.15,metalness:.15,transparent:true,opacity:.14,side:THREE.DoubleSide});const dome=new THREE.Mesh(new THREE.SphereGeometry(11,24,14,0,Math.PI*2,0,Math.PI/2),domeMat);dome.position.set(x,0,z);scene.add(dome);
    for(let i=0;i<12;i++){const a=i*Math.PI/6;const rib=new THREE.Mesh(new THREE.TorusGeometry(10.95,.055,6,48,Math.PI),M.trim);rib.position.set(x,0,z);rib.rotation.y=a;rib.rotation.x=Math.PI;scene.add(rib);}
    for(let i=0;i<45;i++){const px=x+rnd(-8,8),pz=z+rnd(-7,7),h=rnd(.5,2);cylinder(scene,px,h/2,pz,.08,.12,h,M.plant,8);for(let j=0;j<4;j++){const leaf=sphere(scene,px+rnd(-.5,.5),h*rnd(.45,1),pz+rnd(-.4,.4),rnd(.22,.5),i%4?M.plant:M.teal);leaf.scale.set(.18,.55,.14);}}
    for(let i=0;i<6;i++){const px=x+rnd(-7,7),pz=z+rnd(-6,6);cylinder(scene,px,.45,pz,.35,.46,.9,M.rust);sphere(scene,px,.95,pz,.31,M.teal);pointLight(px,1.1,pz,0x4bdb9e,.7,3);}
    createCore(x-4,1.3,z+2,0);
  }
  function makeArchive(){const x=18,z=-44,w=21,d=18;roomShell(x,z,w,d,0x6dc9df);zones.push({x,z,r:12,name:'FLOODED ARCHIVE',room:'ARCHIVE / SUBLEVEL B',objective:'Search the flooded archive',sub:'Water level is rising, though the pumps are dead.'});
    const water=new THREE.Mesh(new THREE.PlaneGeometry(w-1,d-1),M.water);water.rotation.x=-Math.PI/2;water.position.set(x,.12,z);scene.add(water);for(let i=0;i<7;i++){const px=x-7+i*2.2,pz=z+rnd(-6,6);box(scene,px,1.65,pz,.28,3.3,.35,M.rust);for(let y=.55;y<3;y+=.72)box(scene,px+.26,y,pz,1.55,.08,.65,i%2?M.trim:M.wall);for(let j=0;j<3;j++)box(scene,px+.2,.5+j*.4,pz+.1,.55,.32,.3,M.dark);}
    for(let i=0;i<14;i++){const r=new THREE.Mesh(new THREE.TorusGeometry(rnd(.15,.65),.018,5,28),M.teal);r.rotation.x=Math.PI/2;r.position.set(x+rnd(-8,8),.2,z+rnd(-7,7));scene.add(r);}for(let i=0;i<4;i++)pointLight(x-6+i*4,3,z-5,0x40cce8,.9,8);createCore(x+5,.95,z+4,1);
  }
  function makeReactor(){const x=-18,z=-65,w=20,d=18;roomShell(x,z,w,d,0xff7658);zones.push({x,z,r:12,name:'COLD REACTOR',room:'REACTOR / LOWER LEVEL',objective:'Find the reactor memory',sub:'Core temperature reads: impossible.'});
    cylinder(scene,x,2.4,z,3.2,3.8,4.8,M.dark,12);cylinder(scene,x,2.45,z,2.8,3,4.3,M.trim,12);cylinder(scene,x,2.5,z,2.35,2.35,3.7,M.dark,12);const ring=cylinder(scene,x,.9,z,3.4,3.4,.2,M.amber,32);ring.rotation.x=Math.PI/2;
    for(let i=0;i<8;i++){const a=i*Math.PI/4,px=x+Math.cos(a)*4,pz=z+Math.sin(a)*4;box(scene,px,2.5,pz,.65,5,.65,M.rust);strip(px,3.8,pz,3,'z',0xff5e42);const pipe=cylinder(scene,x+Math.cos(a)*5.7,2.1,z+Math.sin(a)*5.7,.2,.2,5,M.trim);pipe.rotation.z=Math.PI/2;}
    for(let i=0;i<4;i++){const l=pointLight(x+rnd(-6,6),rnd(2,4),z+rnd(-6,6),0xff472e,1.8,6);materialsToFlicker.push({light:l,base:1.8,phase:rnd(0,10)});}createCore(x-4,1.5,z-4,2);
  }
  function makeObservatory(){const x=18,z=-82,w=22,d=19;roomShell(x,z,w,d,0xb99cff);zones.push({x,z,r:13,name:'OBSERVATION DECK',room:'OBSERVATORY / ROOFTOP',objective:'Find where the signal came from',sub:'The stars are not moving correctly.'});
    const domeMat=new THREE.MeshStandardMaterial({color:0x6574a2,roughness:.12,metalness:.5,transparent:true,opacity:.22,side:THREE.DoubleSide});const dome=new THREE.Mesh(new THREE.SphereGeometry(11,32,20,0,Math.PI*2,0,Math.PI/2),domeMat);dome.position.set(x,0,z);scene.add(dome);
    cylinder(scene,x,.2,z,5.3,5.6,.4,M.dark,32);const base=cylinder(scene,x,2,z,2.2,3.4,3.4,M.dark,20);for(let i=0;i<12;i++){const a=i*Math.PI/6;const bar=box(scene,x+Math.cos(a)*5,2,z+Math.sin(a)*5,.08,4,.08,M.trim);bar.rotation.y=-a;}
    const telescope=new THREE.Group();telescope.position.set(x-4,1.2,z+1);telescope.rotation.x=-.4;telescope.rotation.z=.25;cylinder(telescope,0,0,0,.35,.55,4,M.trim);cylinder(telescope,0,0,-2,.58,.38,.35,M.dark);cylinder(telescope,0,0,2,.23,.32,.4,M.teal);scene.add(telescope);for(let i=0;i<16;i++){const star=sphere(scene,x+rnd(-9,9),rnd(2,5),z+rnd(-8,8),rnd(.04,.1),M.white);}
    const end=box(scene,x,2,z-7,2.5,3,.15,M.dark);box(scene,x,2.1,z-6.88,1.9,.08,.03,M.red,false);interactables.push({x,z:z-7,r:3,label:'Answer the signal',action:()=>{if(collected<3){toast('The console needs all three memory cores.');return;}ui.objective.textContent='Signal acknowledged';ui.sub.textContent='Something on the other side said your name.';toast('INCOMING SIGNAL · "HELLO, LITTLE ONE."');ping(330);}});
    // A distant non-aggressive silhouette watches from the glass, then vanishes.
    const watcher=new THREE.Group();const shadowMat=mat(0x070b10,.95,0);sphere(watcher,0,1.8,0,.54,shadowMat);cylinder(watcher,0,.8,0,.26,.42,1.4,shadowMat);for(const s of [-1,1]){cylinder(watcher,s*.48,.86,0,.12,.08,1.4,shadowMat);sphere(watcher,s*.17,1.9,-.43,.045,M.red);}watcher.position.set(x+7,0,z+4);scene.add(watcher);zones[zones.length-1].watcher=watcher;
  }

  const doorPanels=makeLobby(); makeCorridors(); makeGreenhouse(); makeArchive(); makeReactor(); makeObservatory();

  // Cute legless maintenance bot. It remains in-world so the lobby mirror and first-person view agree.
  const avatar=new THREE.Group();scene.add(avatar);
  const body=sphere(avatar,0,.78,0,.48,M.white);body.scale.set(.82,1.05,.72);
  const face=sphere(avatar,0,.83,.42,.28,M.dark);face.scale.set(.72,.55,.08);
  for(const s of [-1,1]){const eye=sphere(avatar,s*.11,.87,.68,.035,M.teal);eye.scale.set(.8,1.2,.35);}
  cylinder(avatar,0,1.28,0,.11,.16,.24,M.trim,12);
  const leftArm=cylinder(avatar,-.58,.78,0,.11,.14,.75,M.white,12);leftArm.rotation.z=.25;const rightArm=cylinder(avatar,.58,.78,0,.11,.14,.75,M.white,12);rightArm.rotation.z=-.25;
  const glow=sphere(avatar,0,.48,-.36,.12,M.teal);glow.scale.set(.7,.7,.35);

  const ambient=new THREE.HemisphereLight(0x91cbb7,0x071011,1.15);scene.add(ambient);pointLight(0,4,2,0xbaf8e0,1.25,14);pointLight(0,4,-10,0x78d6b2,.9,12);

  function ping(freq){if(!soundOn)return;try{audio ||= new (window.AudioContext||window.webkitAudioContext)();const o=audio.createOscillator(),g=audio.createGain();o.type='sine';o.frequency.value=freq;g.gain.setValueAtTime(.0001,audio.currentTime);g.gain.exponentialRampToValueAtTime(.08,audio.currentTime+.02);g.gain.exponentialRampToValueAtTime(.0001,audio.currentTime+.35);o.connect(g).connect(audio.destination);o.start();o.stop(audio.currentTime+.36);}catch(_){}}
  function toast(text){ui.toast.textContent=text;ui.toast.classList.add('show');clearTimeout(toastTimer);toastTimer=setTimeout(()=>ui.toast.classList.remove('show'),2600);}
  function isBlocked(x,z){
    // Lobby walls and the sealed blast door.
    if(x < -8.55 || x > 8.55 || z > 12) return true;
    if(!doorOpen && z < -11.2 && z > -12.8 && Math.abs(x)<3.8) return true;
    if(z < -101 || z > 12) return true;
    // Corridor walls leave four side passages open at the entrance hall intersections.
    if(z < -12 && z > -102 && (x < -4.25 || x > 4.25)){
      const inGreenhousePassage=z>-31.5&&z<-26.5&&x>-20&&x<-4.25;
      const inArchivePassage=z>-46&&z<-42&&x>4.25&&x<19;
      const inReactorPassage=z>-67&&z<-63&&x>-20&&x<-4.25;
      const inObservatoryPassage=z>-84&&z<-80&&x>4.25&&x<19;
      if(!inGreenhousePassage&&!inArchivePassage&&!inReactorPassage&&!inObservatoryPassage)return true;
    }
    if(z > -37.5 && z < -20.5 && x < -7.5 && x > -27){}
    return false;
  }
  function interact(){for(const item of interactables){const d=Math.hypot(player.x-item.x,player.z-item.z);if(d<item.r){item.action();return;}}}
  function updateZone(){let found=null;for(const z of zones)if(Math.hypot(player.x-z.x,player.z-z.z)<z.r)found=z;
    if(found){ui.loc.textContent=found.name;ui.room.textContent=found.room;ui.depth.textContent='DEPTH '+Math.abs(Math.round(player.z*1.7)).toString().padStart(2,'0')+'M';}
    else if(player.z>-12){ui.loc.textContent='ARRIVAL LOBBY';ui.room.textContent='LOBBY / SAFE ZONE';ui.depth.textContent='DEPTH 00M';}
    else{ui.loc.textContent='EMERGENCY CORRIDOR';ui.room.textContent='CORRIDOR / LOWER ACCESS';ui.depth.textContent='DEPTH '+Math.abs(Math.round(player.z*1.7)).toString().padStart(2,'0')+'M';}
  }
  function updateInteraction(){let nearest=null,best=99;for(const item of interactables){if(item.r===undefined)continue;const d=Math.hypot(player.x-item.x,player.z-item.z);if(d<item.r&&d<best){best=d;nearest=item;}}ui.prompt.classList.toggle('show',!!nearest);if(nearest)ui.promptLabel.textContent=nearest.label;}

  function hop(){if(player.grounded){player.vy=4.1;player.grounded=false;ping(220);}}
  addEventListener('keydown',(e)=>{keys.add(e.code);if(e.code==='KeyE')interact();if(e.code==='Space'){e.preventDefault();hop();}if(e.code==='Escape'&&document.pointerLockElement===el('world'))document.exitPointerLock();});
  addEventListener('keyup',(e)=>keys.delete(e.code));
  el('world').addEventListener('click',(e)=>{if(started&&!el('help-modal').classList.contains('show')){el('world').requestPointerLock?.();if(held)interact();}});
  addEventListener('mousemove',(e)=>{if(document.pointerLockElement===el('world')||started&&e.buttons){player.yaw-=e.movementX*.0021;player.pitch=clamp(player.pitch-e.movementY*.0018,-1.35,1.35);}});
  el('start-btn').addEventListener('click',()=>{started=true;el('start-card').classList.add('hide');el('world').requestPointerLock?.();ping(440);});
  el('help-btn').addEventListener('click',()=>ui.help.classList.toggle('show'));
  el('close-help').addEventListener('click',()=>ui.help.classList.remove('show'));
  el('notice-close').addEventListener('click',()=>ui.micNotice.classList.remove('show'));
  el('sound-btn').addEventListener('click',(e)=>{soundOn=!soundOn;e.currentTarget.textContent=soundOn?'♫':'×';});
  ui.mic.addEventListener('click',async()=>{if(micStream){micStream.getTracks().forEach(t=>t.stop());micStream=null;ui.mic.classList.remove('is-on');ui.micLabel.textContent='MIC OFF';ui.micText.textContent='Microphone is off.';ui.micNotice.classList.add('show');return;}try{micStream=await navigator.mediaDevices.getUserMedia({audio:true});ui.mic.classList.add('is-on');ui.micLabel.textContent='MIC ON';ui.micText.textContent='Microphone access is active.';ui.micNotice.classList.add('show');setTimeout(()=>ui.micNotice.classList.remove('show'),3000);}catch(_){ui.micText.textContent='Microphone permission denied.';ui.micNotice.classList.add('show');}});

  for(const button of document.querySelectorAll('[data-move]')){const move=button.dataset.move;button.addEventListener('pointerdown',(e)=>{e.preventDefault();touch.add(move);button.setPointerCapture(e.pointerId);});button.addEventListener('pointerup',()=>touch.delete(move));button.addEventListener('pointercancel',()=>touch.delete(move));}
  el('touch-interact').addEventListener('pointerdown',(e)=>{e.preventDefault();interact();});el('touch-hop').addEventListener('pointerdown',(e)=>{e.preventDefault();hop();});el('touch-push').addEventListener('pointerdown',(e)=>{e.preventDefault();held=true;setTimeout(()=>held=false,250);});
  let lookStart=null;el('world').addEventListener('touchstart',(e)=>{if(e.touches.length===1)lookStart={x:e.touches[0].clientX,y:e.touches[0].clientY};},{passive:true});el('world').addEventListener('touchmove',(e)=>{if(!lookStart||e.touches.length!==1)return;const t=e.touches[0];player.yaw-=((t.clientX-lookStart.x)*.008);player.pitch=clamp(player.pitch-((t.clientY-lookStart.y)*.006),-1.35,1.35);lookStart={x:t.clientX,y:t.clientY};},{passive:true});

  addEventListener('resize',()=>{camera.aspect=innerWidth/innerHeight;camera.updateProjectionMatrix();renderer.setSize(innerWidth,innerHeight);renderer.setPixelRatio(Math.min(devicePixelRatio,1.75));});

  let botHop=0;function animate(){requestAnimationFrame(animate);const dt=Math.min(clock.getDelta(),.05),t=clock.elapsedTime;if(!started){camera.position.set(Math.sin(t*.12)*.18,1.62,2.5);camera.lookAt(0,1.1,-3);}
    if(started){const forward=(keys.has('KeyW')||touch.has('forward')?1:0)-(keys.has('KeyS')||touch.has('back')?1:0);const side=(keys.has('KeyD')||touch.has('right')?1:0)-(keys.has('KeyA')||touch.has('left')?1:0);const speed=held?3.1:4.1,fx=-Math.sin(player.yaw),fz=-Math.cos(player.yaw),rx=Math.cos(player.yaw),rz=-Math.sin(player.yaw);let mx=(fx*forward+rx*side)*speed,mz=(fz*forward+rz*side)*speed;if(forward||side){player.vx+= (mx-player.vx)*Math.min(1,dt*12);player.vz+=(mz-player.vz)*Math.min(1,dt*12);}else{player.vx*=Math.pow(.04,dt);player.vz*=Math.pow(.04,dt);}let nx=player.x+player.vx*dt,nz=player.z+player.vz*dt;if(!isBlocked(nx,player.z))player.x=nx;if(!isBlocked(player.x,nz))player.z=nz;
      player.vy-=11*dt;let y=player.grounded?0:botHop;if(!player.grounded){botHop+=player.vy*dt;if(botHop<=0){botHop=0;player.grounded=true;player.vy=0;} }
      player.grounded=botHop===0&&player.vy<=0;camera.position.set(player.x,1.62+y,player.z);camera.rotation.set(player.pitch,player.yaw,0,'YXZ');avatar.position.set(player.x,botHop,player.z);avatar.rotation.y=player.yaw+Math.PI;leftArm.rotation.z=.25+Math.sin(t*7)*.12*Math.min(1,Math.hypot(player.vx,player.vz)/2);rightArm.rotation.z=-.25-Math.sin(t*7)*.12*Math.min(1,Math.hypot(player.vx,player.vz)/2);}
    if(doorOpen){for(const p of doorPanels){const target=p.side>0?2.2:-2.2;p.mesh.position.x+= (target-p.mesh.position.x)*Math.min(1,dt*1.7);}}
    for(const c of cores){if(!c.got){c.core.rotation.y=t*1.4;c.core.position.y=Math.sin(t*2+c.index)*.12;c.ring.rotation.z=t*.8;}}
    for(const f of materialsToFlicker){const n=.7+Math.random()*.3;if(Math.random()<.015)n=.08;f.light.intensity=f.base*n;}
    updateInteraction();updateZone();renderer.render(scene,camera);
  }
  animate();
})();
