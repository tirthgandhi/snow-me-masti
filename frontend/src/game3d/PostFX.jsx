// Post-processing and adaptive performance for SNOW ME MASTI.
//
// Uses three.js' bundled addons (no extra dependencies):
//   RenderPass -> UnrealBloomPass -> OutputPass (ACES + sRGB) -> GradePass
// GradePass adds cinematic split-toning, mild contrast/saturation, boost
// chromatic fringe, a soft vignette and animated film grain.

import { useEffect, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { ShaderPass } from "three/addons/postprocessing/ShaderPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

const GradeShader = {
  name: "SnowGradeShader",
  uniforms: {
    tDiffuse: { value: null },
    uTime: { value: 0 },
    uBoost: { value: 0 },
    uSpeed: { value: 0 },
    uNight: { value: 0 },
    uVignette: { value: 0.3 },
    uSaturation: { value: 1.12 },
    uContrast: { value: 1.085 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float uTime;
    uniform float uBoost;
    uniform float uSpeed;
    uniform float uNight;
    uniform float uVignette;
    uniform float uSaturation;
    uniform float uContrast;
    varying vec2 vUv;

    float grainHash(vec2 p) {
      return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453);
    }

    void main() {
      vec2 uv = vUv;
      vec2 dir = uv - 0.5;
      float r2 = dot(dir, dir);
      // subtle radial chromatic fringe while boosting
      float ca = uBoost * 0.0042 * r2;
      vec3 col;
      col.r = texture2D(tDiffuse, uv + dir * ca).r;
      col.g = texture2D(tDiffuse, uv).g;
      col.b = texture2D(tDiffuse, uv - dir * ca).b;

      // Speed-scaled radial motion blur (subtle, edges only, skipped at low speed).
      if (uSpeed > 0.01) {
        float blur = uSpeed * 0.06 * r2 * smoothstep(0.015, 0.2, r2);
        vec3 smear = vec3(0.0);
        float weightSum = 0.0;
        for (int i = 1; i <= 4; i++) {
          float f = float(i) / 4.0;
          float w = 1.0 - f * 0.6;
          smear += texture2D(tDiffuse, uv - dir * blur * f).rgb * w;
          weightSum += w;
        }
        float mixAmt = clamp(uSpeed * 0.55 * smoothstep(0.03, 0.22, r2), 0.0, 0.5);
        col = mix(col, smear / weightSum, mixAmt);
      }

      // split tone: cool shadows, warm highlights
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      vec3 shadowTint = vec3(0.9, 0.98, 1.1);
      vec3 highTint = vec3(1.055, 1.012, 0.955);
      col *= mix(shadowTint, highTint, smoothstep(0.12, 0.9, luma));

      // night grade leans cooler and slightly desaturated
      col = mix(col, col * vec3(0.88, 0.95, 1.08), uNight * 0.32);

      col = (col - 0.5) * uContrast + 0.5;
      luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, uSaturation - uNight * 0.05);

      // boost heat: warm luminous edge push
      col += vec3(1.0, 0.58, 0.24) * uBoost * 0.05 * smoothstep(0.3, 0.95, luma);

      // soft vignette
      float vig = smoothstep(1.02, 0.3, length(dir * vec2(1.0, 0.86)));
      col *= mix(1.0 - uVignette, 1.0, vig);

      // animated film grain
      float g = grainHash(uv * vec2(1920.0, 1080.0) + fract(uTime) * 91.7) - 0.5;
      col += g * 0.016;

      gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
    }
  `,
};

/** Full-screen post chain. Only installs the manual render loop when enabled. */
export function PostProcessing({ quality, net, map }) {
  const gl = useThree((state) => state.gl);
  const scene = useThree((state) => state.scene);
  const camera = useThree((state) => state.camera);
  const size = useThree((state) => state.size);
  const composerRef = useRef(null);
  const gradeRef = useRef(null);
  const lastDprRef = useRef(0);
  const enabled = Boolean(quality.postprocessing);

  useEffect(() => {
    if (!enabled) return undefined;
    const dpr = gl.getPixelRatio();
    const width = Math.max(1, Math.floor(size.width * dpr));
    const height = Math.max(1, Math.floor(size.height * dpr));
    const samples = quality.antialias ? Math.max(0, Math.min(4, quality.msaa ?? 4)) : 0;
    const target = new THREE.WebGLRenderTarget(width, height, {
      type: THREE.HalfFloatType,
      minFilter: THREE.LinearFilter,
      magFilter: THREE.LinearFilter,
      depthBuffer: true,
      stencilBuffer: false,
      samples,
    });
    const composer = new EffectComposer(gl, target);
    composer.setPixelRatio(dpr);
    composer.setSize(size.width, size.height);
    composer.addPass(new RenderPass(scene, camera));
    if ((quality.bloom ?? 0) > 0) {
      const bloom = new UnrealBloomPass(
        new THREE.Vector2(width, height),
        quality.bloom,
        0.5,
        1.08,
      );
      composer.addPass(bloom);
    }
    composer.addPass(new OutputPass());
    const grade = new ShaderPass(GradeShader);
    composer.addPass(grade);
    composerRef.current = composer;
    gradeRef.current = grade;
    lastDprRef.current = dpr;
    return () => {
      composerRef.current = null;
      gradeRef.current = null;
      composer.dispose();
      target.dispose();
    };
  }, [enabled, gl, scene, camera, size.width, size.height, quality.bloom, quality.antialias, quality.msaa]);

  useFrame((state, delta) => {
    const composer = composerRef.current;
    if (!composer) return;
    const dpr = gl.getPixelRatio();
    if (dpr !== lastDprRef.current) {
      lastDprRef.current = dpr;
      composer.setPixelRatio(dpr);
      composer.setSize(state.size.width, state.size.height);
    }
    const grade = gradeRef.current;
    if (grade) {
      const uniforms = grade.uniforms;
      uniforms.uTime.value = state.clock.elapsedTime;
      const boost = Math.max(0, Math.min(1, Number(net?.boostFx) || 0));
      uniforms.uBoost.value = boost;
      uniforms.uNight.value = map?.weather?.night ? 1 : 0;
      const local = net?.predictor?.visual?.();
      const reduced = Boolean(net?.getSettings?.().reducedMotion);
      const rawSpeed = Math.min(1.2, Math.abs(Number(local?.speed) || 0) / 350);
      const speedTarget = reduced ? 0 : Math.max(0, rawSpeed - 0.28) / 0.72;
      uniforms.uSpeed.value += (speedTarget - uniforms.uSpeed.value) * (1 - Math.exp(-6 * Math.min(0.05, delta)));
    }
    composer.render(delta);
  }, enabled ? 1 : 0);

  return null;
}

/**
 * Dynamic resolution governor: watches frame time and gently scales the DPR
 * down on slower GPUs (and back up when there is headroom) without touching
 * shared physics, network or HUD state.
 */
export function AdaptiveQuality({ baseDpr, active = true, paused = false }) {
  const setDpr = useThree((state) => state.setDpr);
  const stateRef = useRef({ scale: 1, frames: 0, time: 0, lowStreak: 0, highStreak: 0, cooldown: 2.2 });

  useEffect(() => {
    stateRef.current.scale = 1;
    stateRef.current.frames = 0;
    stateRef.current.time = 0;
    stateRef.current.lowStreak = 0;
    stateRef.current.highStreak = 0;
    stateRef.current.cooldown = 2.2;
  }, [baseDpr]);

  useFrame((_, delta) => {
    if (!active || paused) return;
    const s = stateRef.current;
    const dt = Math.min(0.1, delta);
    s.time += dt;
    s.frames += 1;
    if (s.cooldown > 0) s.cooldown -= dt;
    if (s.time < 1.5) return;
    const fps = s.frames / s.time;
    s.time = 0;
    s.frames = 0;

    let next = s.scale;
    if (fps < 46) {
      s.lowStreak += 1;
      s.highStreak = 0;
      if (s.cooldown <= 0) next = Math.max(0.55, s.scale * 0.86);
    } else if (fps > 57) {
      s.highStreak += 1;
      s.lowStreak = 0;
      if (s.cooldown <= 0 && s.highStreak >= 3 && s.scale < 1) next = Math.min(1, s.scale * 1.06);
    } else {
      s.lowStreak = 0;
    }

    if (next !== s.scale) {
      s.scale = next;
      s.highStreak = 0;
      s.cooldown = next < s.scale ? 1.2 : 5.0;
      setDpr(Math.max(0.5, baseDpr * s.scale));
    } else if (fps < 40 && s.lowStreak >= 2 && s.scale > 0.56) {
      // sustained low frame rate: step down even during cooldown
      s.scale = Math.max(0.55, s.scale * 0.88);
      s.lowStreak = 0;
      s.cooldown = 1.6;
      setDpr(Math.max(0.5, baseDpr * s.scale));
    }
  });

  return null;
}
