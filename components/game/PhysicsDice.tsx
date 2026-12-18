'use client';

import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { FACE_NORMALS, simulateDice, DICE_ROLL_MS } from '@/lib/dice-physics';
import { Die3D } from '@/components/Die3D';
import { diceImpact } from '@/lib/game-audio';

const PIPS = [
  [[0,0]],
  [[-.22,-.22],[.22,.22]],
  [[-.22,-.22],[0,0],[.22,.22]],
  [[-.22,-.22],[-.22,.22],[.22,-.22],[.22,.22]],
  [[-.22,-.22],[-.22,.22],[0,0],[.22,-.22],[.22,.22]],
  [[-.22,-.22],[-.22,0],[-.22,.22],[.22,-.22],[.22,0],[.22,.22]],
];

function createDie() {
  const geometry=new THREE.BoxGeometry(1,1,1,64,64,64);
  const positions=geometry.getAttribute('position');
  const colors=new Float32Array(positions.count*3);
  const base=new THREE.Color('#e7dfcf');
  const ink=new THREE.Color('#14202b');
  const originalNormals:THREE.Vector3[]=[];
  const bevels:boolean[]=[];
  for(let index=0;index<positions.count;index++) {
    const position=new THREE.Vector3().fromBufferAttribute(positions,index);
    const normal=new THREE.Vector3().fromBufferAttribute(geometry.getAttribute('normal'),index);
    const center=position.clone().clampScalar(-.42,.42);
    const roundedNormal=position.clone().sub(center).normalize();
    position.copy(center).addScaledVector(roundedNormal,.08);
    const face=FACE_NORMALS.findIndex(direction=>new THREE.Vector3(...direction).dot(normal)>.99);
    const axis=Math.abs(normal.x)>.5?'x':Math.abs(normal.y)>.5?'y':'z';
    const coordinates=axis==='x'?[position.z,position.y]:axis==='y'?[position.x,position.z]:[position.x,position.y];
    const distance=Math.min(...PIPS[face].map(([x,y])=>Math.hypot(coordinates[0]-x,coordinates[1]-y)));
    const radius=.084;
    if(distance<radius) position[axis]-=Math.sign(position[axis])*.052*(1-(distance/radius)**2)**2;
    positions.setXYZ(index,position.x,position.y,position.z);
    const color=base.clone().lerp(ink,1-THREE.MathUtils.smoothstep(distance,.060,.076));
    colors.set([color.r,color.g,color.b],index*3);
    originalNormals.push(roundedNormal);
    bevels.push(coordinates.some(value=>Math.abs(value)>.42));
  }
  geometry.setAttribute('color',new THREE.BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  const normals=geometry.getAttribute('normal');
  for(let index=0;index<positions.count;index++) if(bevels[index]) normals.setXYZ(index,...originalNormals[index].toArray());
  const material=new THREE.MeshPhysicalMaterial({vertexColors:true,roughness:.3,metalness:0,clearcoat:.28,clearcoatRoughness:.2});
  const die=new THREE.Mesh(geometry,material);die.castShadow=true;die.receiveShadow=true;
  return die;
}

export default function PhysicsDice({ value, sequence, onComplete }: { value: number; sequence: number; onComplete: (sequence:number)=>void }) {
  const host = useRef<HTMLDivElement>(null);
  const [fallback, setFallback] = useState(false);
  const [fallbackRolling,setFallbackRolling]=useState(true);
  useEffect(()=>{
    if(!fallback) return;
    const reduced=window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    setFallbackRolling(!reduced);
    const timer=window.setTimeout(()=>{setFallbackRolling(false);onComplete(sequence);},reduced?0:DICE_ROLL_MS);
    return ()=>window.clearTimeout(timer);
  },[fallback,sequence,onComplete]);
  useEffect(() => {
    if (!host.current) return;
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (reduced || ((navigator as Navigator & { deviceMemory?: number }).deviceMemory ?? 8) <= 2) { setFallback(true); return; }
    let renderer: THREE.WebGLRenderer;
    try { renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'low-power' }); }
    catch { setFallback(true); return; }
    const target = host.current;
    const scene = new THREE.Scene();
    const camera = new THREE.PerspectiveCamera(33, 1, .1, 30);
    camera.position.set(0,6,4.5);
    camera.lookAt(0,.65,0);
    renderer.setPixelRatio(Math.min(devicePixelRatio,1.5));
    renderer.setSize(260,260);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.1;
    scene.add(new THREE.HemisphereLight('#e5f0ff','#384557',1.8));
    const light = new THREE.DirectionalLight('#ffffff',3);
    light.position.set(-3,6,3); light.castShadow = true;
    light.shadow.mapSize.set(512,512); light.shadow.normalBias = .03;
    scene.add(light);
    const floor = new THREE.Mesh(new THREE.PlaneGeometry(20,20),new THREE.ShadowMaterial({ opacity: .2 }));
    floor.rotation.x = -Math.PI/2; floor.receiveShadow = true; scene.add(floor);
    const body = new THREE.Group();
    const die = createDie();
    body.add(die); scene.add(body);
    const frames = simulateDice(sequence);
    const last = frames[frames.length-1];
    const finalRotation = new THREE.Quaternion(...last.rotation);
    const top = FACE_NORMALS.reduce((best,normal,index) => {
      const height = new THREE.Vector3(...normal).applyQuaternion(finalRotation).y;
      return height > best.height ? { index, height } : best;
    }, { index: 0, height: -Infinity }).index;
    // Rotate the numbered model by a cube symmetry before playback. The physics
    // trajectory then lands on the server's face without a visible correction.
    die.quaternion.setFromUnitVectors(new THREE.Vector3(...FACE_NORMALS[value-1]),new THREE.Vector3(...FACE_NORMALS[top]));
    target.appendChild(renderer.domElement);
    const started = performance.now();
    let animation = 0;
    let lastImpact=0;
    let previousHeight=frames[0].position[1];
    let descending=false;
    const draw = () => {
      const progress = Math.min(1,(performance.now()-started)/DICE_ROLL_MS);
      const cursor = progress*(frames.length-1);
      const index = Math.floor(cursor);
      const next = frames[Math.min(index+1,frames.length-1)];
      body.position.fromArray(frames[index].position).lerp(new THREE.Vector3(...next.position),cursor-index);
      body.quaternion.fromArray(frames[index].rotation).slerp(new THREE.Quaternion(...next.rotation),cursor-index);
      renderer.render(scene,camera);
      if(descending && body.position.y>previousHeight && performance.now()-lastImpact>90) { diceImpact(Math.max(.2,1-progress));lastImpact=performance.now(); }
      descending=body.position.y<previousHeight;previousHeight=body.position.y;
      if (progress<1) animation=requestAnimationFrame(draw);
      else onComplete(sequence);
    };
    const lost = (event: Event) => { event.preventDefault(); cancelAnimationFrame(animation); setFallback(true); };
    renderer.domElement.addEventListener('webglcontextlost',lost);
    draw();
    return () => {
      cancelAnimationFrame(animation);
      renderer.domElement.removeEventListener('webglcontextlost',lost);
      const materials = new Set<THREE.Material>();
      scene.traverse(object => { if (object instanceof THREE.Mesh) { object.geometry.dispose(); for (const material of [object.material].flat()) materials.add(material); } });
      materials.forEach(material=>material.dispose());
      renderer.dispose(); renderer.forceContextLoss(); renderer.domElement.remove();
    };
  },[value,sequence,onComplete]);
  return <div ref={host} className="physics-dice" aria-hidden="true">{fallback && <Die3D value={value} rolling={fallbackRolling} />}</div>;
}
