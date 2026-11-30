import surfaceUrl from '../assets/earth/earth-surface.jpg'
import cloudsUrl from '../assets/earth/earth-clouds.jpg'

/**
 * The HUD theme's planet: Earth as from orbit, in grey, with a red rim, drawn with WebGL under the markers. The
 * ground is NASA's Blue Marble (public domain) and the clouds Solar System Scope's cloud map (CC BY 4.0), both
 * turned to grey by `npm run earth`, which also works out the ground's tone and the red glow patches, so opening
 * the wall compiles only one small shader and bakes nothing. The two photos load only for this theme and decode
 * off the main thread; each frame reads them and lights the sphere. Without WebGL the caller keeps drawing the
 * flat globe.
 */
export interface PlanetView {
  /** CSS pixels of the canvas box. */
  width: number
  height: number
  ratio: number
  /** Centre and radius in CSS pixels, as the flat globe uses them. */
  cx: number
  cy: number
  radius: number
  /** d3's `rotate([λ, φ])`, degrees. */
  rotation: [number, number]
  /** Seconds, for the drifting clouds. */
  time: number
}
export interface Planet {
  /** True once the photos are in and the planet draws. */
  readonly ready: boolean
  render(view: PlanetView): void
  dispose(): void
}

export const glRatio = (dpr: number) => Math.min(1.5, dpr || 1)
/** Frames a second for the HUD wall: full rate while someone is there, the tour runs or the globe is held. */
export function fuiFps(state: { idleMs: number; touring: boolean; dragging: boolean }): 30 | 60 {
  return state.dragging || state.touring || state.idleMs < 180_000 ? 60 : 30
}

/** The surface texture: 4096 × 2048 where the GPU allows it, so coasts stay sharp when the globe comes close. */
export const textureSize = (max: number) =>
  max >= 4096 ? { width: 4096, height: 2048 } : { width: 2048, height: 1024 }

/** Fetches an image and decodes it off the main thread where the browser can, at most `width` × `height`. */
async function picture(url: string, width: number, height: number): Promise<TexImageSource> {
  const blob = await (await fetch(url)).blob()
  if (typeof createImageBitmap === 'function')
    return createImageBitmap(blob, { resizeWidth: width, resizeHeight: height, resizeQuality: 'high' })
  const img = new Image()
  img.src = URL.createObjectURL(blob)
  await img.decode()
  URL.revokeObjectURL(img.src)
  return img
}

const VERTEX = `
attribute vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }
`
const PLANET = `
precision highp float;
uniform vec2 uRes;
uniform vec2 uCenter;
uniform float uRadius;
uniform vec2 uRot;
uniform float uDrift;
uniform sampler2D uSurface;
uniform sampler2D uClouds;
const float PI = 3.14159265;
const vec3 RED = vec3(0.56, 0.08, 0.14);
const vec3 HOT = vec3(1.0, 0.17, 0.23);
void main() {
  vec2 p = vec2(gl_FragCoord.x, uRes.y - gl_FragCoord.y);
  vec2 d = (p - uCenter) / uRadius;
  d.y = -d.y;
  float r = length(d);
  vec2 sun2 = normalize(vec2(-0.62, 0.52));
  float side = max(0.0, dot(d / max(r, 1e-4), sun2));
  if (r > 1.0) {
    // Thin red air on the lit upper left only; the night side fades straight into the sky.
    float halo = exp(-(r - 1.0) * 30.0) * pow(side, 1.6);
    if (halo < 0.004) discard;
    gl_FragColor = vec4(RED * halo * 1.3, halo);
    return;
  }
  float z = sqrt(1.0 - r * r);
  // Back through d3's rotation: the point under this pixel, in the map's longitude and latitude.
  float latp = asin(clamp(d.y, -1.0, 1.0)), lonp = atan(d.x, z);
  vec3 q = vec3(cos(latp) * cos(lonp), cos(latp) * sin(lonp), sin(latp));
  float cp = cos(uRot.y), sp = sin(uRot.y);
  float lon = atan(q.y, q.x * cp + q.z * sp) - uRot.x;
  float lat = asin(clamp(q.z * cp - q.x * sp, -1.0, 1.0));
  vec2 uv = vec2(fract(lon / (2.0 * PI) + 0.5), 0.5 - lat / PI);
  vec4 ground = texture2D(uSurface, uv);
  // Only the brighter cloud shows: thin haze is dropped, so the ground stays clear between the clouds.
  float cloud = smoothstep(0.36, 0.88, texture2D(uClouds, vec2(fract(uv.x - uDrift), uv.y)).r);
  vec3 col = vec3(ground.r) * vec3(0.97, 0.97, 1.0);
  col = mix(col, vec3(1.0), cloud * 0.9);
  // Sun from the upper left: a soft terminator leaves the lower right in deep shadow.
  vec3 n = vec3(d, z);
  float sun = smoothstep(-0.18, 0.95, dot(n, normalize(vec3(-0.62, 0.55, 0.42))));
  col *= 0.015 + 1.3 * pow(sun, 1.35);
  // The red patches (blue channel) glow on their own, even on the night side, under the clouds.
  col += HOT * ground.b * 0.9 * (1.0 - cloud * 0.85);
  // Red light washing over the lit limb, as in the reference look.
  float limb = pow(1.0 - z, 2.2) * pow(side, 1.3);
  col = mix(col, vec3(0.75, 0.1, 0.16), clamp(limb * 1.1, 0.0, 0.85));
  float edge = 1.0 - smoothstep(1.0 - 1.5 / uRadius, 1.0, r);
  gl_FragColor = vec4(col * edge, edge);
}
`

function program(gl: WebGLRenderingContext, fragment: string): WebGLProgram | null {
  const build = (type: number, source: string) => {
    const shader = gl.createShader(type)
    if (!shader) return null
    gl.shaderSource(shader, source)
    gl.compileShader(shader)
    return gl.getShaderParameter(shader, gl.COMPILE_STATUS) ? shader : null
  }
  const vs = build(gl.VERTEX_SHADER, VERTEX),
    fs = build(gl.FRAGMENT_SHADER, fragment),
    p = gl.createProgram()
  if (!vs || !fs || !p) return null
  gl.attachShader(p, vs)
  gl.attachShader(p, fs)
  gl.bindAttribLocation(p, 0, 'aPos')
  gl.linkProgram(p)
  return gl.getProgramParameter(p, gl.LINK_STATUS) ? p : null
}

export function createPlanet(canvas: HTMLCanvasElement): Planet | null {
  let gl: WebGLRenderingContext | null = null
  try {
    gl = canvas.getContext('webgl', {
      alpha: true,
      premultipliedAlpha: true,
      antialias: false,
    }) as WebGLRenderingContext | null
  } catch {
    gl = null
  }
  if (!gl) return null
  const size = textureSize(Number(gl.getParameter(gl.MAX_TEXTURE_SIZE)) || 2048)
  const planet = program(gl, PLANET)
  if (!planet) return null

  // One triangle that covers the screen.
  const buffer = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  gl.enableVertexAttribArray(0)
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0)

  const texture = (source: TexImageSource) => {
    const t = gl!.createTexture()
    gl!.bindTexture(gl!.TEXTURE_2D, t)
    gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGBA, gl!.RGBA, gl!.UNSIGNED_BYTE, source)
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_S, gl!.REPEAT)
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_T, gl!.CLAMP_TO_EDGE)
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MAG_FILTER, gl!.LINEAR)
    gl!.generateMipmap(gl!.TEXTURE_2D)
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MIN_FILTER, gl!.LINEAR_MIPMAP_LINEAR)
    return t
  }
  let surface: WebGLTexture | null = null,
    clouds: WebGLTexture | null = null,
    ready = false,
    lost = false,
    gone = false

  void Promise.all([
    picture(surfaceUrl, size.width, size.height),
    picture(cloudsUrl, Math.min(2048, size.width), Math.min(1024, size.height)),
  ]).then(
    ([photo, cover]) => {
      if (gone || lost || !gl) return
      surface = texture(photo)
      clouds = texture(cover)
      if ('close' in photo) photo.close()
      if ('close' in cover) cover.close()
      ready = true
    },
    () => undefined,
  )

  gl.useProgram(planet)
  gl.uniform1i(gl.getUniformLocation(planet, 'uSurface'), 0)
  gl.uniform1i(gl.getUniformLocation(planet, 'uClouds'), 1)
  const at = (name: string) => gl!.getUniformLocation(planet, name)
  const u = {
    res: at('uRes'),
    center: at('uCenter'),
    radius: at('uRadius'),
    rot: at('uRot'),
    drift: at('uDrift'),
  }
  gl.disable(gl.DEPTH_TEST)
  gl.clearColor(0, 0, 0, 0)

  const onLost = (e: Event) => {
    e.preventDefault()
    lost = true
  }
  canvas.addEventListener('webglcontextlost', onLost)
  const rad = Math.PI / 180

  return {
    get ready() {
      return ready && !lost
    },
    render(view) {
      if (lost || !gl) return
      const w = Math.round(view.width * view.ratio),
        h = Math.round(view.height * view.ratio)
      if (canvas.width !== w) canvas.width = w
      if (canvas.height !== h) canvas.height = h
      gl.viewport(0, 0, w, h)
      gl.clear(gl.COLOR_BUFFER_BIT)
      if (!ready) return
      gl.activeTexture(gl.TEXTURE0)
      gl.bindTexture(gl.TEXTURE_2D, surface)
      gl.activeTexture(gl.TEXTURE1)
      gl.bindTexture(gl.TEXTURE_2D, clouds)
      gl.uniform2f(u.res, w, h)
      gl.uniform2f(u.center, view.cx * view.ratio, view.cy * view.ratio)
      gl.uniform1f(u.radius, view.radius * view.ratio)
      gl.uniform2f(u.rot, view.rotation[0] * rad, view.rotation[1] * rad)
      // The clouds go round about once in six minutes on their own, so they visibly drift over the ground.
      gl.uniform1f(u.drift, (view.time / 360) % 1)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    },
    dispose() {
      gone = true
      canvas.removeEventListener('webglcontextlost', onLost)
      if (!gl || lost) return
      if (surface) gl.deleteTexture(surface)
      if (clouds) gl.deleteTexture(clouds)
      gl.deleteBuffer(buffer)
      gl.deleteProgram(planet)
      gl.getExtension('WEBGL_lose_context')?.loseContext()
      gl = null
    },
  }
}
