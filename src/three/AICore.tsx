import { Canvas, useFrame } from '@react-three/fiber'
import { Bloom, EffectComposer, Vignette } from '@react-three/postprocessing'
import { type MutableRefObject, useMemo, useRef } from 'react'
import * as THREE from 'three'
import type { Phase } from '../voice/useVoiceAgent'

// Palette per agent state: [base, rim]
const PALETTE: Record<Phase, [string, string]> = {
  idle: ['#0e7490', '#67e8f9'],
  connecting: ['#1e3a8a', '#60a5fa'],
  listening: ['#0891b2', '#a5f3fc'],
  thinking: ['#5b21b6', '#c4b5fd'],
  speaking: ['#a21caf', '#f0abfc'],
  ended: ['#164e63', '#67e8f9'],
  error: ['#9f1239', '#fda4af'],
}

const NOISE = /* glsl */ `
vec3 mod289(vec3 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 mod289(vec4 x){return x-floor(x*(1.0/289.0))*289.0;}
vec4 permute(vec4 x){return mod289(((x*34.0)+1.0)*x);}
vec4 taylorInvSqrt(vec4 r){return 1.79284291400159-0.85373472095314*r;}
float snoise(vec3 v){
  const vec2 C=vec2(1.0/6.0,1.0/3.0); const vec4 D=vec4(0.0,0.5,1.0,2.0);
  vec3 i=floor(v+dot(v,C.yyy)); vec3 x0=v-i+dot(i,C.xxx);
  vec3 g=step(x0.yzx,x0.xyz); vec3 l=1.0-g; vec3 i1=min(g.xyz,l.zxy); vec3 i2=max(g.xyz,l.zxy);
  vec3 x1=x0-i1+C.xxx; vec3 x2=x0-i2+C.yyy; vec3 x3=x0-D.yyy;
  i=mod289(i);
  vec4 p=permute(permute(permute(i.z+vec4(0.0,i1.z,i2.z,1.0))+i.y+vec4(0.0,i1.y,i2.y,1.0))+i.x+vec4(0.0,i1.x,i2.x,1.0));
  float n_=0.142857142857; vec3 ns=n_*D.wyz-D.xzx;
  vec4 j=p-49.0*floor(p*ns.z*ns.z); vec4 x_=floor(j*ns.z); vec4 y_=floor(j-7.0*x_);
  vec4 x=x_*ns.x+ns.yyyy; vec4 y=y_*ns.x+ns.yyyy; vec4 h=1.0-abs(x)-abs(y);
  vec4 b0=vec4(x.xy,y.xy); vec4 b1=vec4(x.zw,y.zw);
  vec4 s0=floor(b0)*2.0+1.0; vec4 s1=floor(b1)*2.0+1.0; vec4 sh=-step(h,vec4(0.0));
  vec4 a0=b0.xzyw+s0.xzyw*sh.xxyy; vec4 a1=b1.xzyw+s1.xzyw*sh.zzww;
  vec3 p0=vec3(a0.xy,h.x); vec3 p1=vec3(a0.zw,h.y); vec3 p2=vec3(a1.xy,h.z); vec3 p3=vec3(a1.zw,h.w);
  vec4 norm=taylorInvSqrt(vec4(dot(p0,p0),dot(p1,p1),dot(p2,p2),dot(p3,p3)));
  p0*=norm.x; p1*=norm.y; p2*=norm.z; p3*=norm.w;
  vec4 m=max(0.6-vec4(dot(x0,x0),dot(x1,x1),dot(x2,x2),dot(x3,x3)),0.0); m=m*m;
  return 42.0*dot(m*m,vec4(dot(p0,x0),dot(p1,x1),dot(p2,x2),dot(p3,x3)));
}`

const vertex = /* glsl */ `
uniform float uTime; uniform float uLevel; uniform float uChurn;
varying vec3 vNormal; varying vec3 vView; varying float vDisp;
${NOISE}
void main(){
  float t = uTime * (0.35 + uChurn * 0.9);
  float n = snoise(normal * 1.6 + vec3(t)) * 0.55 + snoise(normal * 4.2 - vec3(t * 1.7)) * 0.25 * (0.4 + uLevel);
  float disp = n * (0.08 + uLevel * 0.42 + uChurn * 0.12);
  vDisp = disp;
  vec3 pos = position + normal * disp;
  vec4 mv = modelViewMatrix * vec4(pos, 1.0);
  vNormal = normalize(normalMatrix * normal);
  vView = normalize(-mv.xyz);
  gl_Position = projectionMatrix * mv;
}`

const fragment = /* glsl */ `
uniform vec3 uBase; uniform vec3 uRim; uniform float uLevel; uniform float uTime;
varying vec3 vNormal; varying vec3 vView; varying float vDisp;
void main(){
  float fres = pow(1.0 - max(dot(vNormal, vView), 0.0), 2.2);
  float bands = 0.5 + 0.5 * sin(vDisp * 38.0 + uTime * 2.0);
  vec3 col = mix(uBase * 0.55, uRim, fres);
  col += uRim * bands * 0.18 * (0.5 + uLevel);
  col += uRim * smoothstep(0.12, 0.4, vDisp) * 0.9;
  float alpha = 0.55 + fres * 0.45;
  gl_FragColor = vec4(col * (1.15 + uLevel * 1.4), alpha);
}`

interface Props { phase: Phase; levels: MutableRefObject<{ mic: number; agent: number }> }

function Plasma({ phase, levels }: Props) {
  const mesh = useRef<THREE.Mesh>(null)
  const uniforms = useMemo(() => ({
    uTime: { value: 0 }, uLevel: { value: 0 }, uChurn: { value: 0 },
    uBase: { value: new THREE.Color(PALETTE.idle[0]) }, uRim: { value: new THREE.Color(PALETTE.idle[1]) },
  }), [])
  const target = useMemo(() => ({ base: new THREE.Color(), rim: new THREE.Color() }), [])

  useFrame((state, dt) => {
    const { mic, agent } = levels.current
    const lvl = Math.max(mic, agent)
    uniforms.uTime.value += dt
    uniforms.uLevel.value += (lvl - uniforms.uLevel.value) * 0.2
    uniforms.uChurn.value += ((phase === 'thinking' ? 1 : 0) - uniforms.uChurn.value) * 0.05
    const [b, r] = PALETTE[phase]
    target.base.set(b); target.rim.set(r)
    uniforms.uBase.value.lerp(target.base, 0.06)
    uniforms.uRim.value.lerp(target.rim, 0.06)
    if (mesh.current) {
      mesh.current.rotation.y += dt * (0.15 + uniforms.uChurn.value * 0.8)
      mesh.current.rotation.x = Math.sin(state.clock.elapsedTime * 0.3) * 0.15
      const s = 1 + uniforms.uLevel.value * 0.12
      mesh.current.scale.setScalar(s)
    }
  })

  return (
    <mesh ref={mesh}>
      <icosahedronGeometry args={[1.15, 64]} />
      <shaderMaterial vertexShader={vertex} fragmentShader={fragment} uniforms={uniforms} transparent depthWrite={false} blending={THREE.AdditiveBlending} />
    </mesh>
  )
}

function Nucleus({ phase, levels }: Props) {
  const ref = useRef<THREE.Mesh>(null)
  const mat = useRef<THREE.MeshBasicMaterial>(null)
  useFrame((state) => {
    const l = Math.max(levels.current.mic, levels.current.agent)
    if (ref.current) ref.current.scale.setScalar(0.24 + l * 0.18 + Math.sin(state.clock.elapsedTime * 3) * 0.02)
    mat.current?.color.lerp(new THREE.Color(PALETTE[phase][1]), 0.08)
  })
  return (
    <mesh ref={ref}>
      <sphereGeometry args={[1, 32, 32]} />
      <meshBasicMaterial ref={mat} color="#a5f3fc" transparent opacity={0.55} blending={THREE.AdditiveBlending} />
    </mesh>
  )
}

function Ring({ radius, tilt, speed, color, dash = false }: { radius: number; tilt: [number, number]; speed: number; color: string; dash?: boolean }) {
  const ref = useRef<THREE.Group>(null)
  useFrame((_, dt) => { if (ref.current) ref.current.rotation.z += dt * speed })
  const geom = useMemo(() => {
    const pts: THREE.Vector3[] = []
    const segs = 256
    for (let i = 0; i <= segs; i++) {
      if (dash && Math.floor(i / 6) % 2 === 1) continue
      const a = (i / segs) * Math.PI * 2
      pts.push(new THREE.Vector3(Math.cos(a) * radius, Math.sin(a) * radius, 0))
    }
    return new THREE.BufferGeometry().setFromPoints(pts)
  }, [radius, dash])
  return (
    <group rotation={[tilt[0], tilt[1], 0]}>
      <group ref={ref}>
        {dash
          ? <points geometry={geom}><pointsMaterial color={color} size={0.035} transparent opacity={0.9} blending={THREE.AdditiveBlending} /></points>
          : <lineLoop geometry={geom}><lineBasicMaterial color={color} transparent opacity={0.55} blending={THREE.AdditiveBlending} /></lineLoop>}
        <mesh position={[radius, 0, 0]}>
          <sphereGeometry args={[0.035, 12, 12]} />
          <meshBasicMaterial color={color} />
        </mesh>
      </group>
    </group>
  )
}

function Halo({ levels }: { levels: Props['levels'] }) {
  const ref = useRef<THREE.Points>(null)
  const geom = useMemo(() => {
    const n = 1400
    const pos = new Float32Array(n * 3)
    for (let i = 0; i < n; i++) {
      const r = 1.9 + Math.random() * 1.6
      const th = Math.random() * Math.PI * 2
      const ph = Math.acos(2 * Math.random() - 1)
      pos.set([r * Math.sin(ph) * Math.cos(th), r * Math.sin(ph) * Math.sin(th) * 0.55, r * Math.cos(ph)], i * 3)
    }
    const g = new THREE.BufferGeometry()
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3))
    return g
  }, [])
  useFrame((_, dt) => {
    if (!ref.current) return
    const l = Math.max(levels.current.mic, levels.current.agent)
    ref.current.rotation.y += dt * (0.05 + l * 0.6)
    ;(ref.current.material as THREE.PointsMaterial).size = 0.018 + l * 0.03
  })
  return (
    <points ref={ref} geometry={geom}>
      <pointsMaterial color="#7dd3fc" size={0.02} transparent opacity={0.7} blending={THREE.AdditiveBlending} depthWrite={false} />
    </points>
  )
}

export default function AICore(props: Props) {
  return (
    <Canvas camera={{ position: [0, 0, 6.3], fov: 45 }} dpr={[1, 2]} gl={{ antialias: true, alpha: true }}>
      <Plasma {...props} />
      <Nucleus {...props} />
      <Ring radius={1.75} tilt={[1.25, 0.2]} speed={0.35} color="#22d3ee" />
      <Ring radius={2.05} tilt={[1.1, -0.5]} speed={-0.22} color="#a78bfa" dash />
      <Ring radius={2.4} tilt={[1.4, 0.7]} speed={0.15} color="#e879f9" />
      <Halo levels={props.levels} />
      <EffectComposer>
        <Bloom intensity={1.0} luminanceThreshold={0.18} luminanceSmoothing={0.6} mipmapBlur />
        <Vignette eskil={false} offset={0.25} darkness={0.75} />
      </EffectComposer>
    </Canvas>
  )
}
