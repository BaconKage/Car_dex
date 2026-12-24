"use client";

import type { Rarity } from "../dex/types";
import { hexToRgb, pearlTurn, shade } from "./paint";

/**
 * The card is a pressed-steel panel in a photo studio. It has a rolled edge and
 * one body crease, and two strip lights hang above it. Tilting the card moves
 * the lights across the paint, so each finish behaves the way it does on a car.
 */
const FRAG = `
precision highp float;
uniform vec2 uRes; uniform vec2 uTilt; uniform vec3 uBase; uniform vec3 uFlip;
uniform float uFinish; uniform float uSeed; uniform float uPx;
varying vec2 vUv;

float hash(vec2 p){ p = fract(p * vec2(233.34, 851.73) + uSeed); p += dot(p, p + 23.45); return fract(p.x * p.y); }
vec2 hash2(vec2 p){ float n = hash(p); return vec2(n, hash(p + n * 7.1)); }
float noise(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f);
  return mix(mix(hash(i), hash(i+vec2(1,0)), f.x), mix(hash(i+vec2(0,1)), hash(i+vec2(1,1)), f.x), f.y); }
float box(vec2 p, vec2 b, float r){ vec2 q = abs(p) - b + r; return length(max(q, 0.)) + min(max(q.x, q.y), 0.) - r; }

// The studio: a pale ceiling, a darker floor, two long strip lights.
vec3 studio(vec3 r, float blur){
  float sky = smoothstep(-.35 - blur, .5 + blur, r.y);
  vec3 c = mix(vec3(.055,.062,.066), vec3(.42,.46,.48), sky);
  float a = r.x * .55 + r.y;
  float w = .045 + blur * .35;
  c += vec3(1.,.985,.95) * 2.6 / (1. + blur * 5.) * (1. - smoothstep(.02, w, abs(a - .34) - .055));
  c += vec3(.86,.94,1.) * 1.5 / (1. + blur * 5.) * (1. - smoothstep(.02, w, abs(a - .68) - .025));
  return c;
}

void main(){
  vec2 asp = vec2(1., uRes.y / uRes.x);
  vec2 p = (vUv - .5) * asp;
  float d = box(p, asp * .5, .052);

  // Panel shape: rolled edge plus a crease that kicks up towards one side.
  vec2 e = vec2(.0015, 0.);
  vec2 g = vec2(box(p + e.xy, asp*.5, .052) - box(p - e.xy, asp*.5, .052), box(p + e.yx, asp*.5, .052) - box(p - e.yx, asp*.5, .052)) / (2. * e.x);
  float edge = smoothstep(-.045, 0., d);
  vec3 n = vec3(g * edge * .85, 0.);
  float cy = -.30 + p.x * .16;
  float k = p.y - cy;
  n.y += .34 * exp(-pow(max(k, 0.) / .05, 1.)) * step(0., k) - .20 * exp(-pow(max(-k, 0.) / .16, 1.)) * step(k, 0.);
  n.xy += vec2(p.x * .25, p.y * .3);
  // Orange peel: real paint is never perfectly flat.
  vec2 q = vUv * asp * 34.;
  n.xy += (vec2(noise(q), noise(q + 40.)) - .5) * .0045;
  n.xy += uTilt * vec2(.55, .5);
  n = normalize(vec3(n.xy, 1.));

  vec3 v = vec3(0., 0., 1.);
  vec3 r = reflect(-v, n);
  float facing = clamp(n.z, 0., 1.);
  float fres = pow(1. - facing, 3.);
  vec3 light = normalize(vec3(.25, .75, .75));
  float diff = clamp(dot(n, light), 0., 1.);

  // Flakes: little mirrors at random angles, one per cell.
  float size = uFinish < 2.5 ? 1.15 : 1.5;
  vec2 at = vUv * uRes / (size * uPx);
  vec2 cell = floor(at);
  vec2 h = hash2(cell);
  vec3 fn = normalize(vec3(n.xy + (h - .5) * .95, 1.));
  float spark = pow(clamp(dot(reflect(-v, fn), normalize(vec3(.2, .62, .8))), 0., 1.), 42.);
  spark *= smoothstep(.62, .2, length(fract(at) - .5)) * step(.35, hash(cell + 9.));

  vec3 col;
  float coat = .05 + .5 * fres;

  if (uFinish < 1.5) {                       // Solid
    col = uBase * (.42 + .72 * diff);
    col += studio(r, .06) * coat * .85;
  } else if (uFinish < 2.5) {                // Metallic
    col = uBase * (.26 + 1.02 * pow(diff, 1.5));
    col += (uBase * .8 + .28) * spark * .95;
    col += studio(r, .045) * coat;
  } else if (uFinish < 3.5) {                // Pearl
    float t = clamp(.5 + r.x * .85 + r.y * .75, 0., 1.);
    vec3 b = mix(uFlip, uBase, smoothstep(.12, .62, t));
    b = mix(b, uFlip.gbr * .55 + uBase * .5, smoothstep(.72, 1., t) * .55);
    col = b * (.34 + .95 * pow(diff, 1.3));
    col += (b * .9 + .18) * spark * .8;
    col += studio(r, .03) * coat;
  } else if (uFinish < 4.5) {                // Candy: tinted lacquer over bright metal
    vec3 deep = uBase * uBase * .75 + uBase * .16;
    vec3 metal = studio(r, .22);
    col = deep * .35 + uBase * metal * 1.4;
    col = mix(col, deep * .4, fres * .8);
    col += (uBase * 1.6 + .12) * spark * 1.35;
    col += studio(r, .012) * (coat + .02);
  } else {                                   // Chrome
    vec3 rr = r;
    rr.y += (noise(vUv * asp * 2.3 + 3.) - .5) * .5 + n.x * .22;
    float y = rr.y * 1.5 + rr.x * .25;
    vec3 sky = mix(vec3(.74,.80,.84), vec3(.20,.29,.36), smoothstep(.02, .85, y));
    vec3 ground = mix(vec3(.05,.045,.04), vec3(.56,.52,.47), smoothstep(-.02, -.75, y));
    col = mix(ground, sky, smoothstep(-.012, .012, y));
    col += vec3(1.) * exp(-abs(y - .03) * 26.) * .55;
    col += studio(rr, .0) * .32;
    vec3 tint = uBase / max(max(uBase.r, max(uBase.g, uBase.b)), .06);
    col *= mix(vec3(1.), tint, .42);
  }

  col *= 1. - .35 * smoothstep(-.012, 0., d);
  col = col / (1. + max(max(col.r, col.g), col.b) * .12);
  gl_FragColor = vec4(pow(clamp(col, 0., 1.), vec3(1. / 2.2)), 1.);
}`;

const VERT = `attribute vec2 a; varying vec2 vUv; void main(){ vUv = a * .5 + .5; gl_Position = vec4(a, 0., 1.); }`;

export interface PaintJob { hex: string; rarity: Rarity; seed?: number }

let gl: WebGLRenderingContext | null = null;
let canvas: HTMLCanvasElement | null = null;
let uni: Record<string, WebGLUniformLocation | null> = {};
let failed = false;

function setup(): boolean {
  if (gl && !gl.isContextLost()) return true;
  if (failed) return false;
  canvas = document.createElement("canvas");
  gl = canvas.getContext("webgl", { antialias: false, alpha: false, preserveDrawingBuffer: true });
  if (!gl) { failed = true; return false; }
  const g = gl;
  const make = (type: number, src: string) => {
    const s = g.createShader(type)!;
    g.shaderSource(s, src);
    g.compileShader(s);
    return s;
  };
  const prog = g.createProgram()!;
  g.attachShader(prog, make(g.VERTEX_SHADER, VERT));
  g.attachShader(prog, make(g.FRAGMENT_SHADER, FRAG));
  g.linkProgram(prog);
  if (!g.getProgramParameter(prog, g.LINK_STATUS)) {
    console.error("paint shader:", g.getProgramInfoLog(prog));
    failed = true;
    gl = null;
    return false;
  }
  g.useProgram(prog);
  g.bindBuffer(g.ARRAY_BUFFER, g.createBuffer());
  g.bufferData(g.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), g.STATIC_DRAW);
  const at = g.getAttribLocation(prog, "a");
  g.enableVertexAttribArray(at);
  g.vertexAttribPointer(at, 2, g.FLOAT, false, 0, 0);
  uni = Object.fromEntries(["uRes", "uTilt", "uBase", "uFlip", "uFinish", "uSeed", "uPx"].map((u) => [u, g.getUniformLocation(prog, u)]));
  return true;
}

const linear = (hex: string) => hexToRgb(hex).map((v) => v ** 2.2) as [number, number, number];

/** Paint a panel into a 2D canvas. One WebGL context is shared by every card on the page. */
export function sprayPanel(target: CanvasRenderingContext2D, job: PaintJob, tilt: [number, number], px = 1, x = 0, y = 0, w = target.canvas.width, h = target.canvas.height) {
  if (!setup() || !gl || !canvas) {
    const g = target.createLinearGradient(x, y, x + w * 0.4, y + h);
    g.addColorStop(0, shade(job.hex, 0.14));
    g.addColorStop(0.45, job.hex);
    g.addColorStop(1, shade(job.hex, -0.16));
    target.fillStyle = g;
    target.fillRect(x, y, w, h);
    return;
  }
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  gl.viewport(0, 0, w, h);
  gl.uniform2f(uni.uRes, w, h);
  gl.uniform2f(uni.uTilt, tilt[0], tilt[1]);
  gl.uniform3f(uni.uBase, ...linear(job.hex));
  gl.uniform3f(uni.uFlip, ...linear(shade(job.hex, 0.02, 1.15, pearlTurn(job.hex) * 75)));
  gl.uniform1f(uni.uFinish, job.rarity);
  gl.uniform1f(uni.uSeed, job.seed ?? 0.37);
  gl.uniform1f(uni.uPx, px);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  target.drawImage(canvas, x, y, w, h);
}
