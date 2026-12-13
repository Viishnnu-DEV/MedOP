import * as T from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';

// A racetrack centreline gives each link two straight sides and seamless bends.
class LinkPath extends T.Curve<T.Vector3> {
  constructor(){super();}
  getPoint(t: number, out = new T.Vector3()) {
    const r = 0.54, half = 0.4, straight = 2 * half, arc = Math.PI * r;
    let d = t * (2 * straight + 2 * arc);
    if (d < straight) return out.set(-half + d, r, 0);
    d -= straight;
    if (d < arc) return out.set(half + r * Math.sin(d / r), r * Math.cos(d / r), 0);
    d -= arc;
    if (d < straight) return out.set(half - d, -r, 0);
    d -= straight;
    return out.set(-half - r * Math.sin(d / r), -r * Math.cos(d / r), 0);
  }
}

export function mountChain(canvas: HTMLCanvasElement, onLost: () => void) {
  const renderer = new T.WebGLRenderer({canvas, antialias:true, alpha:true, powerPreference:'low-power'});
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.75));
  renderer.setClearColor(0, 0);
  renderer.toneMapping = T.ACESFilmicToneMapping;
  const scene = new T.Scene(), studio = new RoomEnvironment(), pmrem = new T.PMREMGenerator(renderer);
  // Broad white softboxes and blue reflection cards, captured once.
  for (const [color, x, y, z] of [[0x547aff,-3,1,2],[0x98dfff,3,-1,2]] as const) {
    const card = new T.Mesh(new T.PlaneGeometry(2, 6), new T.MeshBasicMaterial({color, side:T.DoubleSide}));
    card.position.set(x,y,z); card.lookAt(0,0,0); studio.add(card);
  }
  const env = pmrem.fromScene(studio, 0.025);
  scene.environment = env.texture; studio.dispose(); pmrem.dispose();
  const geometry = new T.TubeGeometry(new LinkPath(), 128, 0.17, 24, true);
  const silver = new T.MeshPhysicalMaterial({color:0xcbd8ff, metalness:1, roughness:0.13, clearcoat:1, clearcoatRoughness:0.08});
  const cobalt = silver.clone(); cobalt.color.set(0x809eff);
  const group = new T.Group();
  for (const i of [-1,0,1]) {
    const mesh = new T.Mesh(geometry, i === 0 ? cobalt : silver);
    mesh.position.x = i * 1.39;
    mesh.rotation.x = i === 0 ? -Math.PI / 3 : Math.PI / 6;
    group.add(mesh);
  }
  group.rotation.set(-0.12, -0.13, 0.43); scene.add(group);
  const camera = new T.PerspectiveCamera(32,1,0.1,50);
  camera.position.set(0.7,0.55,7.15);
  const controls = new OrbitControls(camera,canvas);
  controls.enablePan = controls.enableZoom = false;
  controls.minPolarAngle = 0.22; controls.maxPolarAngle = Math.PI - 0.22;
  controls.rotateSpeed = 0.65;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let paused = reduced.matches, dragging = false, visible = true, frame = 0, disposed = false;
  let lastTime = 0, lastAngle = controls.getAzimuthalAngle(), velocity = 0.09;
  const draw = () => renderer.render(scene,camera);
  const yaw = (angle:number) => {
    camera.position.applyAxisAngle(camera.up,angle);
    controls.update();
  };
  const tick = (now:number) => {
    frame = 0;
    if (disposed || !visible || document.hidden) return;
    const dt = lastTime ? Math.min((now-lastTime)/1000,0.05) : 0;
    lastTime = now;
    if (dragging && dt > 0) {
      const delta = controls.getAzimuthalAngle()-lastAngle;
      velocity = T.MathUtils.clamp(Math.atan2(Math.sin(delta),Math.cos(delta))/dt,-2.4,2.4);
    } else if (!paused) {
      velocity = T.MathUtils.damp(velocity,0.09,2.3,dt);
      yaw(velocity*dt);
    }
    lastAngle = controls.getAzimuthalAngle(); draw();
    if (!paused || dragging) frame=requestAnimationFrame(tick);
  };
  function schedule() {
    if (frame) cancelAnimationFrame(frame);
    frame=0; lastTime=0;
    if (!disposed && visible && !document.hidden) frame=requestAnimationFrame(tick);
  }
  const start = () => {dragging=true;lastAngle=controls.getAzimuthalAngle();schedule();};
  const end = () => {dragging=false;schedule();};
  controls.addEventListener('start',start); controls.addEventListener('end',end);
  const resize = new ResizeObserver(()=>{
    const w=canvas.clientWidth,h=canvas.clientHeight;
    if(w && h){renderer.setSize(w,h,false);camera.aspect=w/h;camera.updateProjectionMatrix();schedule();}
  });
  resize.observe(canvas);
  const intersection=new IntersectionObserver(([e])=>{visible=!!e?.isIntersecting;schedule();});
  intersection.observe(canvas); document.addEventListener('visibilitychange',schedule);
  const lost=(event:Event)=>{event.preventDefault();onLost();};
  canvas.addEventListener('webglcontextlost',lost);
  return {
    pause(value:boolean){paused=value;schedule();},
    turn(angle:number){yaw(angle);schedule();},
    dispose(){disposed=true;cancelAnimationFrame(frame);resize.disconnect();intersection.disconnect();
      document.removeEventListener('visibilitychange',schedule);canvas.removeEventListener('webglcontextlost',lost);
      controls.dispose();geometry.dispose();silver.dispose();cobalt.dispose();env.dispose();renderer.dispose();renderer.forceContextLoss();}
  };
}
