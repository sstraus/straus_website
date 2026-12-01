import * as THREE from 'three/webgpu';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { engineState } from './physics.js';
import { createPipeline } from './post.js';

const $ = (id) => document.getElementById(id);
const WHITE = 0xd5edf5, CYAN = 0x8de7f5, ORANGE = 0xffae62;
const material = (color, opacity = 1, metalness = 0.2) => new THREE.MeshPhysicalMaterial({ color, metalness, roughness: 0.36, transparent: opacity < 1, opacity, depthWrite: opacity === 1, side: THREE.DoubleSide });
const glowMat = (color, opacity = 1) => new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide });
const parts = [];
const describe = {
  'Rocket fuel': ['ROCKET / FUEL', 'Fuel flows from this tank into the chamber. The rocket also carries a separate oxidizer tank.', (s) => `Tank capacity visualized · Isp ${s.rocket.isp} s`],
  'Rocket oxidizer': ['ROCKET / OXIDIZER', 'Oxygen travels with the vehicle. This makes the rocket independent of atmospheric air and able to work in vacuum.', (s) => `Ambient pressure ${Math.round(s.air.pressure).toLocaleString()} Pa`],
  'Rocket chamber': ['ROCKET / CHAMBER', 'Fuel and oxidizer burn together at high pressure. Hot gas accelerates through the bell nozzle.', (s) => `Representative Isp ${s.rocket.isp} s`],
  'Rocket nozzle': ['ROCKET / NOZZLE', 'The bell expands hot gas into a fast exhaust. The luminous diamonds are shock-cell artwork.', (s) => `Flight speed ${Math.round(s.speed / 1000 * 10) / 10} km/s`],
  'Inlet ramp': ['SCRAMJET / INLET', 'The ramp turns incoming air. Its oblique shock compresses and heats the flow; there is no rotating compressor.', (s) => s.scramjet.shockAngle === null ? 'No attached shock' : `Shock angle ${(s.scramjet.shockAngle * 180 / Math.PI).toFixed(1)}° · pressure ×${s.scramjet.pressureRatio.toFixed(1)}`],
  Isolator: ['SCRAMJET / ISOLATOR', 'A duct between inlet and burner helps protect the inlet from pressure rise during combustion.', (s) => `Inlet static T ${Math.round(s.scramjet.inletTemperature)} K`],
  Combustor: ['SCRAMJET / COMBUSTOR', 'Hydrogen injectors mix fuel with air that remains supersonic as it burns.', (s) => `Illustrative static T ${Math.round(s.scramjet.combustorTemperature)} K`],
  'Expansion nozzle': ['SCRAMJET / NOZZLE', 'The hot stream expands beneath the body and leaves faster, producing thrust.', (s) => s.scramjet.lit ? `Indicative fuel Isp ${s.scramjet.isp} s` : 'No thrust: inlet unstarted'],
};
function tag(mesh, name) { mesh.userData.part = name; parts.push(mesh); return mesh; }
function polygon(points, mat, z = 0) {
  const shape = new THREE.Shape(); shape.moveTo(...points[0]);
  points.slice(1).forEach((p) => shape.lineTo(...p)); shape.closePath();
  const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), mat);
  mesh.position.z = z; return mesh;
}
function line(points, color, opacity = 1, width = 0.012) {
  const group = new THREE.Group(); const mat = glowMat(color, opacity);
  for (let i = 0; i < points.length - 1; i++) {
    const a = new THREE.Vector3(...points[i]), b = new THREE.Vector3(...points[i + 1]);
    const cylinder = new THREE.Mesh(new THREE.CylinderGeometry(width, width, a.distanceTo(b), 5), mat);
    cylinder.position.copy(a).add(b).multiplyScalar(0.5);
    cylinder.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), b.sub(a).normalize());
    group.add(cylinder);
  }
  return group;
}
function tank(group, x, y, name, color) {
  const shell = tag(new THREE.Mesh(new THREE.CylinderGeometry(0.27, 0.27, 1.18, 24), material(0xacc1ca, 0.22, 0.7)), name);
  shell.rotation.z = Math.PI / 2; shell.position.set(x, y, 0.12); group.add(shell);
  const fluid = tag(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.22, 1.02, 20), material(color, 0.82, 0.1)), name);
  fluid.rotation.z = Math.PI / 2; fluid.position.set(x, y, 0.14); group.add(fluid);
  return { shell, fluid, x };
}
function buildVehicles(scene) {
  const rocket = new THREE.Group(); rocket.position.y = 1.2; scene.add(rocket);
  const hull = polygon([[-2.75,-.33],[1.55,-.33],[2.52,0],[1.55,.33],[-2.75,.33]],material(0xc7e2e9,.17,.7),-.18); rocket.add(hull);
  rocket.add(line([[-2.75,-.35,.25],[1.55,-.35,.25],[2.52,0,.25],[1.55,.35,.25],[-2.75,.35,.25]],WHITE,.75));
  const fuel = tank(rocket, .53, .01, 'Rocket fuel', 0x70dfff);
  const oxidizer = tank(rocket, 1.71, .01, 'Rocket oxidizer', 0xb5b7ff);
  const chamber = tag(new THREE.Mesh(new THREE.CylinderGeometry(.23,.23,.65,24),material(0xe67d58)), 'Rocket chamber'); chamber.rotation.z = Math.PI/2; chamber.position.set(-1.08,0,.13); rocket.add(chamber);
  const bell = tag(polygon([[-1.45,-.16],[-2.65,-.5],[-2.65,.5],[-1.45,.16]],material(0xbac9d0,.8,.8),.08),'Rocket nozzle'); rocket.add(bell);
  rocket.add(line([[-1.45,-.17,.29],[-2.65,-.5,.29]],0xffd0a3,.8));rocket.add(line([[-1.45,.17,.29],[-2.65,.5,.29]],0xffd0a3,.8));
  const rocketPlume = new THREE.Group(); rocket.add(rocketPlume);
  for(let i=0;i<5;i++){
    const x=-2.9-i*.53,w=.36-i*.045;
    rocketPlume.add(polygon([[x,0],[x-.3,w],[x-.53,0],[x-.3,-w]],glowMat(i%2?0x7eddfa:0xffb76b,.45),-.2));
    rocketPlume.add(line([[x,w*.75,.12],[x-.53,-w*.75,.12]],0xc7eaff,.7,.008));
  }
  const scram = new THREE.Group(); scram.position.y=-1.25; scene.add(scram);
  const shell = polygon([[-2.55,.33],[2.35,.33],[2.54,.11],[1.56,-.18],[.93,-.36],[-.94,-.36],[-1.68,-.54],[-2.55,-.54]],material(0xabbec8,.26,.7),-.13); scram.add(shell);
  scram.add(line([[-2.55,.34,.2],[2.35,.34,.2],[2.54,.11,.2]],WHITE,.9));
  const inlet = tag(polygon([[2.52,-.09],[1.48,-.18],[.95,-.34],[1.13,-.08],[2.52,.08]],material(0x91c5d2,.7,.75),.14),'Inlet ramp'); scram.add(inlet);
  const isolator = tag(polygon([[.9,-.07],[.9,-.33],[.12,-.33],[.12,-.07]],material(0x8ad0e0,.34),.13),'Isolator');scram.add(isolator);
  const burner = tag(polygon([[.11,-.07],[.11,-.33],[-1.12,-.33],[-1.12,-.07]],material(0xffb077,.3),.13),'Combustor');scram.add(burner);
  for(let i=0;i<7;i++){const x=-.03-i*.16;scram.add(line([[x,.04,.31],[x,-.14,.31]],0x7feafd,.9,.012));}
  const nozzle = tag(polygon([[-1.13,-.08],[-1.13,-.34],[-2.53,-.54],[-2.53,.09]],material(0xb5d9e2,.45,.8),.12),'Expansion nozzle');scram.add(nozzle);
  const flame = new THREE.Group();scram.add(flame);
  for(let i=0;i<7;i++){
    const x=-.15-i*.17;
    const f=polygon([[x,-.13],[x-.18,-.16+Math.sin(i*2)*.08],[x,-.27]],glowMat(i%2?0xff9e5e:0x91e9ff,.55),.32);
    flame.add(f);
  }
  const shock = line([[1.53,-.18,.4],[3.8,.95,.4]],0x9deeff,.85,.018);scram.add(shock);
  const spilled = new THREE.Group();scram.add(spilled);
  for(let i=0;i<8;i++)spilled.add(line([[2.8,-.3+i*.065,.35],[2.1,-.16+i*.075,.35],[1.3,.2+i*.09,.35]],0x92e8f3,.5,.008));
  const air = new THREE.Group();scram.add(air);
  const particles=[];
  for(let i=0;i<115;i++){
    const m=new THREE.Mesh(new THREE.SphereGeometry(i%8===0?.022:.012,6,6),glowMat(i%5===0?0xffffff:0x8de9ff,.8));air.add(m);
    particles.push({mesh:m, seed:i/115, lane:(i%13)/12, offset:Math.sin(i*49.3)*.1});
  }
  const flowLines=new THREE.Group();scram.add(flowLines);
  for(let i=0;i<8;i++)flowLines.add(line([[3.6,-.39+i*.09,.17],[1.65,-.39+i*.09,.17],[.95,-.27+i*.05,.17],[-1.1,-.27+i*.05,.17],[-2.6,-.3+i*.07,.17]],i<3?0x95ebf9:0xc8e9f1,.25,.004));
  return {rocket,scram,fuel,oxidizer,rocketPlume,shell,hull,flame,shock,spilled,particles,flowLines};
}
function explain(mach, alt, state){
  if(alt>=60)return 'Air is too thin here for this scramjet model. The rocket still burns because its oxidizer is on board.';
  if(mach<1)return 'The rocket fires; the scramjet is dark. Slow air cannot be compressed by the inlet ramp.';
  if(mach<4.5)return 'The scramjet inlet spills its flow: too little ram compression to light. A booster must accelerate it first.';
  if(mach>=8)return `At Mach ${mach.toFixed(1)}, the scramjet keeps its burner supersonic. A ramjet slowing this air to subsonic speed would face a ${Math.round(state.stagnationTemperature)} K ideal-gas stagnation temperature.`;
  return `The inlet shock bends and compresses air; hydrogen burns in the supersonic stream. The rocket carries its oxygen instead.`;
}
async function start(){
  const renderer=new THREE.WebGPURenderer({antialias:true,alpha:true,forceWebGL:new URLSearchParams(location.search).has('webgl')});
  renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.35;
  renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;
  $('stage').appendChild(renderer.domElement);
  const scene=new THREE.Scene();
  const camera=new THREE.PerspectiveCamera(39,1,.1,80);camera.position.set(0,.6,20);
  const controls=new OrbitControls(camera,renderer.domElement);controls.enableDamping=true;controls.enabled=false;controls.minDistance=6;controls.maxDistance=28;controls.maxPolarAngle=Math.PI*.72;controls.minPolarAngle=Math.PI*.28;controls.enablePan=true;
  scene.add(new THREE.HemisphereLight(0xa7e7ff,0x1b3150,2));
  const light=new THREE.DirectionalLight(0xffe8d5,2.5);light.position.set(2,5,9);scene.add(light);
  const vehicles=buildVehicles(scene);
  await renderer.init();$('backend').textContent=renderer.backend.isWebGPUBackend?'WEBGPU / LIVE':'WEBGL 2 / LIVE';
  const post=createPipeline(renderer,scene,camera);
  const state={mach:6,alt:25,cutaway:true,flight:null,selected:null};
  const ray=new THREE.Raycaster(), pointer=new THREE.Vector2();
  function resize(){const w=innerWidth,h=innerHeight;renderer.setSize(w,h);camera.aspect=w/h;camera.fov=w<700?52:39;camera.updateProjectionMatrix();}addEventListener('resize',resize);resize();
  function renderReadouts(){
    const data=engineState(state.mach,state.alt*1000);state.data=data;
    $('mach-readout').textContent=state.mach.toFixed(1);$('alt-readout').textContent=`${state.alt} km`;
    $('metric-mach').innerHTML=`${state.mach.toFixed(1)} <small>M</small>`;
    $('metric-temp').innerHTML=`${Math.round(data.scramjet.combustorTemperature).toLocaleString()} <small>K</small>`;
    $('metric-isp').innerHTML=`${data.scramjet.lit?data.scramjet.isp.toLocaleString():'0'} <small>s</small>`;
    $('metric-sub').textContent=`rocket ${data.rocket.isp} s`;
    $('narration').textContent=explain(state.mach,state.alt,data);
    $('status').textContent=data.scramjet.lit?'SCRAMJET LIT / SUPERSONIC COMBUSTION':'SCRAMJET UNSTARTED / ROCKET ACTIVE';
    document.documentElement.style.setProperty('--streak-opacity',Math.min(.65,.08+state.mach*.065));
    document.documentElement.style.setProperty('--streak-duration',`${Math.max(.35,3-state.mach*.25)}s`);
    $('sky').style.filter=`brightness(${Math.max(.42,1.28-state.alt*.012)}) saturate(${Math.max(.5,1.2-state.alt*.008)})`;
    document.querySelector('.planet').style.bottom=`${-43+(state.alt/70)*16}vw`;
    vehicles.flame.visible=state.cutaway&&data.scramjet.lit;vehicles.spilled.visible=!data.scramjet.lit;
    vehicles.shock.visible=data.scramjet.shockAngle!==null;
    if(data.scramjet.shockAngle!==null){
      vehicles.shock.clear();const beta=data.scramjet.shockAngle;
      vehicles.shock.add(line([[1.53,-.18,.4],[1.53+2.7*Math.cos(beta),-.18+2.7*Math.sin(beta),.4]],0x9deeff,.9,.018));
    }
    vehicles.flowLines.visible=state.cutaway&&data.scramjet.lit;
    vehicles.rocketPlume.scale.x=.55+state.mach*.04;
    if(state.selected)showCard(state.selected);
  }
  function showCard(name){const [kicker,titleText,data]=describe[name];$('card-kicker').textContent=kicker;$('card-title').textContent=name;$('card-text').textContent=titleText;$('card-data').textContent=data(state.data);$('card').hidden=false;}
  $('mach').addEventListener('input',e=>{state.mach=Number(e.target.value);document.querySelectorAll('[data-mach]').forEach(b=>b.classList.toggle('on',Number(b.dataset.mach)===state.mach));renderReadouts();});
  $('altitude').addEventListener('input',e=>{state.alt=Number(e.target.value);renderReadouts();});
  document.querySelectorAll('[data-mach]').forEach(b=>b.addEventListener('click',()=>{state.mach=Number(b.dataset.mach);$('mach').value=state.mach;document.querySelectorAll('[data-mach]').forEach(c=>c.classList.toggle('on',c===b));renderReadouts();}));
  $('cutaway').addEventListener('click',()=>{state.cutaway=!state.cutaway;$('cutaway').classList.toggle('on',state.cutaway);$('cutaway').lastElementChild.textContent=state.cutaway?'ON':'OFF';vehicles.hull.material.opacity=state.cutaway?.17:.8;vehicles.shell.material.opacity=state.cutaway?.26:.8;for(const p of parts)p.visible=state.cutaway;vehicles.flame.visible=state.cutaway&&state.data.scramjet.lit;});
  const toggleEssay=(open)=>{$('essay').hidden=!open};$('about').addEventListener('click',()=>toggleEssay(true));$('essay-close').addEventListener('click',()=>toggleEssay(false));$('card-close').addEventListener('click',()=>{state.selected=null;$('card').hidden=true;});
  addEventListener('keydown',e=>{if(e.key==='Escape'){toggleEssay(false);$('card').hidden=true;}if(e.key==='?')toggleEssay($('essay').hidden);});
  function intersect(event){const box=renderer.domElement.getBoundingClientRect();pointer.x=(event.clientX-box.left)/box.width*2-1;pointer.y=-(event.clientY-box.top)/box.height*2+1;ray.setFromCamera(pointer,camera);return ray.intersectObjects(parts.filter(p=>p.visible),false)[0];}
  const touchPointer=matchMedia('(pointer: coarse)').matches;
  let tappedPart=null;
  function showTip(name,x,y){
    const tip=$('tooltip');
    tip.textContent=`${name.toUpperCase()} · ${describe[name][2](state.data)}`;
    tip.hidden=false;
    tip.style.left=`${Math.max(12,Math.min(innerWidth-260,x+17))}px`;
    tip.style.top=`${Math.max(70,Math.min(innerHeight-80,y+13))}px`;
  }
  function focusPart(hit){
    state.selected=hit.object.userData.part;showCard(state.selected);$('tooltip').hidden=true;
    const target=hit.object.getWorldPosition(new THREE.Vector3());
    state.flight={start:camera.position.clone(),from:controls.target.clone(),target:new THREE.Vector3(target.x,target.y,0),time:0};
  }
  renderer.domElement.addEventListener('pointermove',e=>{
    if(e.pointerType!=='mouse')return;
    const hit=intersect(e);renderer.domElement.style.cursor=hit?'pointer':'grab';
    if(hit)showTip(hit.object.userData.part,e.clientX,e.clientY);else $('tooltip').hidden=true;
  });
  renderer.domElement.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse')$('tooltip').hidden=true;});
  renderer.domElement.addEventListener('click',e=>{
    const hit=intersect(e);
    if(!hit){tappedPart=null;$('tooltip').hidden=true;return;}
    const name=hit.object.userData.part;
    if((e.pointerType==='touch'||touchPointer)&&tappedPart!==name){tappedPart=name;showTip(name,e.clientX,e.clientY);return;}
    tappedPart=null;focusPart(hit);
  });
  renderer.domElement.addEventListener('dblclick',e=>{
    const hit=intersect(e);if(hit){tappedPart=null;focusPart(hit);}
  });
  renderReadouts();
  // Prime the real MRT/AO/DOF/bloom pipeline while the cover is fully opaque.
  // Both engine states must draw, or their first later appearance can compile mid-flight.
  vehicles.flame.visible=true;vehicles.spilled.visible=true;vehicles.flowLines.visible=true;vehicles.shock.visible=true;
  for(let i=0;i<3;i++){
    post.render();
    await new Promise(requestAnimationFrame);
  }
  vehicles.rocket.scale.x=.02;vehicles.scram.scale.x=.02;
  vehicles.spilled.visible=!state.data.scramjet.lit;
  $('loading').classList.add('loading-scene');
  let previous=performance.now(),elapsed=0,buildTime=0;
  const ease=(t)=>1-(1-Math.max(0,Math.min(1,t)))**3;
  function frame(now){
    const dt=Math.min(.05,(now-previous)/1000);previous=now;
    if(buildTime<3.2){
      buildTime=Math.min(3.2,buildTime+dt);
      const rocket=ease((buildTime-.15)/1.1),scram=ease((buildTime-1.05)/1.2);
      vehicles.rocket.scale.x=Math.max(.02,rocket);vehicles.scram.scale.x=Math.max(.02,scram);
      vehicles.rocket.position.x=(1-rocket)*-.7;vehicles.scram.position.x=(1-scram)*.7;
      const move=ease((buildTime-1.4)/1.7);camera.position.set(0,.6*(1-move),20-5*move);
      $('loading-copy').textContent=buildTime<1.1?'ASSEMBLING THE ROCKET':buildTime<2.3?'DRAWING THE SHOCK WAVES':'ENTERING THE STRATOSPHERE';
      $('loading-fill').style.width=`${Math.round(buildTime/3.2*100)}%`;
      $('loading-percent').textContent=`${String(Math.round(buildTime/3.2*100)).padStart(2,'0')}%`;
      if(buildTime===3.2){document.body.classList.remove('loading');$('loading').classList.add('done');controls.enabled=true;}
    }else elapsed+=dt;
    const drain=(elapsed*.018)%1;
    for(const tank of [vehicles.fuel,vehicles.oxidizer]){tank.fluid.scale.y=1-drain*.8;tank.fluid.position.x=tank.x+drain*.38;}
    vehicles.rocketPlume.scale.y=1+Math.sin(elapsed*17)*.09;
    vehicles.flame.children.forEach((f,i)=>{f.scale.y=.7+Math.sin(elapsed*22+i*2)*.22;});
    for(const p of vehicles.particles){
      const u=(p.seed+elapsed*(.055+state.mach*.028))%1;
      const x=3.8-u*7;
      let y=-.5+p.lane*.8+p.offset;
      if(x<1.7 && x>.8)y+=((1.7-x)/.9)*(.1-p.lane*.07);
      if(x<.8 && x>-2.5)y=-.29+p.lane*.22+p.offset*.3;
      if(!state.data.scramjet.lit&&x<1.7)y+=Math.sin((1.7-x)*1.2)*(.3+p.lane*.4);
      p.mesh.position.set(x,y,.38);p.mesh.material.color.setHex(x<-.9&&state.data.scramjet.lit?ORANGE:x<1.5?0xffd6a3:CYAN);
      p.mesh.visible=state.mach>.2;
    }
    if(state.flight){state.flight.time=Math.min(1,state.flight.time+dt/1.1);const k=1-(1-state.flight.time)**3;const target=state.flight.target;controls.target.lerpVectors(state.flight.from,target,k);camera.position.lerpVectors(state.flight.start,new THREE.Vector3(target.x,target.y,Math.max(7,state.flight.start.z*.64)),k);if(k===1)state.flight=null;}
    controls.update();post.render();
  }
  function setVisibility(){
    if(document.hidden){renderer.setAnimationLoop(null);document.body.classList.add('tab-paused');}
    else{previous=performance.now();document.body.classList.remove('tab-paused');renderer.setAnimationLoop(frame);}
  }
  document.addEventListener('visibilitychange',setVisibility);
  setVisibility();
}

start().catch(error=>{$('loading').textContent=`COULD NOT START: ${error.message}`;throw error;});
