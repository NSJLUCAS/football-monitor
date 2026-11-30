// Turns the NASA Blue Marble land image and the Solar System Scope cloud map (design/earth) into the HUD planet's
// two textures in src/assets/earth:
// - earth-surface.jpg, 4096 × 2048, ready to light: red = the ground in grey (the photo toned like rock, the sea
//   lifted off black with a faint grain), green = where there is land (the photo's sea is a deep, strongly blue
//   navy; ice counts as land), blue = the red glow patches. Everything the page used to bake on the GPU at start is
//   worked out here, so opening the wall compiles no heavy shader. Saved without chroma subsampling so the channels
//   stay apart.
// - earth-clouds.jpg, 2048 × 1024: cloud cover in grey.
// Both are power-of-two sizes so WebGL 1 can repeat them round the globe and build mipmaps.
import { mkdirSync } from 'node:fs'
import sharp from 'sharp'

mkdirSync('src/assets/earth', { recursive: true })

// Value noise on the sphere (as the shader had it), so nothing has a seam at the date line.
const fract = (x) => x - Math.floor(x)
function hash(x, y, z) {
  x = fract(x * 0.3183099 + 0.1) * 17
  y = fract(y * 0.3183099 + 0.1) * 17
  z = fract(z * 0.3183099 + 0.1) * 17
  return fract(x * y * z * (x + y + z))
}
const mix = (a, b, t) => a + (b - a) * t
function noise(x, y, z) {
  const ix = Math.floor(x),
    iy = Math.floor(y),
    iz = Math.floor(z)
  let fx = x - ix,
    fy = y - iy,
    fz = z - iz
  fx = fx * fx * (3 - 2 * fx)
  fy = fy * fy * (3 - 2 * fy)
  fz = fz * fz * (3 - 2 * fz)
  return mix(
    mix(
      mix(hash(ix, iy, iz), hash(ix + 1, iy, iz), fx),
      mix(hash(ix, iy + 1, iz), hash(ix + 1, iy + 1, iz), fx),
      fy,
    ),
    mix(
      mix(hash(ix, iy, iz + 1), hash(ix + 1, iy, iz + 1), fx),
      mix(hash(ix, iy + 1, iz + 1), hash(ix + 1, iy + 1, iz + 1), fx),
      fy,
    ),
    fz,
  )
}
function fbm(x, y, z) {
  let v = 0,
    a = 0.5
  for (let i = 0; i < 5; i++) {
    v += a * noise(x, y, z)
    x = x * 2.03 + 17.1
    y = y * 2.03 + 17.1
    z = z * 2.03 + 17.1
    a *= 0.5
  }
  return v
}
const smoothstep = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)))
  return t * t * (3 - 2 * t)
}

const SURFACE = { width: 4096, height: 2048 }
const { data, info } = await sharp('design/earth/land-3840.jpg')
  .resize(SURFACE.width, SURFACE.height, { fit: 'fill', kernel: 'lanczos3' })
  .removeAlpha()
  .raw()
  .toBuffer({ resolveWithObject: true })
const { width, height } = info
const out = Buffer.alloc(width * height * 3)
const cosLon = new Float64Array(width),
  sinLon = new Float64Array(width)
for (let x = 0; x < width; x++) {
  const lon = (((x + 0.5) / width) * 2 - 1) * Math.PI
  cosLon[x] = Math.cos(lon)
  sinLon[x] = Math.sin(lon)
}
for (let y = 0; y < height; y++) {
  const lat = (0.5 - (y + 0.5) / height) * Math.PI,
    cl = Math.cos(lat),
    sz = Math.sin(lat)
  for (let x = 0; x < width; x++) {
    const i = (y * width + x) * info.channels,
      o = (y * width + x) * 3
    const r = data[i],
      g = data[i + 1],
      b = data[i + 2]
    const grey = (0.299 * r + 0.587 * g + 0.114 * b) / 255
    const land = b - Math.max(r, g) > 22 && b < 140 ? 0 : 1
    const sx = cl * cosLon[x],
      sy = cl * sinLon[x]
    let shade, spark
    if (land) {
      // Land a little darker and harder, like rock.
      shade = 0.05 + Math.pow(grey, 1.45) * 0.72
      // Red: patches of glow, ragged at the edge, gathered in a few regions of the land.
      const zone = smoothstep(0.46, 0.6, fbm(sx * 4 + 11, sy * 4 + 11, sz * 4 + 11))
      if (zone > 0) {
        const dots =
          smoothstep(0.72, 0.86, noise(sx * 150, sy * 150, sz * 150)) *
          smoothstep(0.4, 0.58, fbm(sx * 22, sy * 22, sz * 22))
        const patches =
          smoothstep(0.6, 0.72, fbm(sx * 34 + 5, sy * 34 + 5, sz * 34 + 5)) *
          (0.6 + 0.4 * fbm(sx * 120, sy * 120, sz * 120))
        spark = zone * Math.min(1, dots * 0.6 + patches)
      } else spark = 0
    } else {
      // The sea lifted off black with a faint grain, so it reads as water.
      shade = 0.07 + grey * 0.6 + 0.04 * fbm(sx * 40, sy * 40, sz * 40)
      spark = 0
    }
    out[o] = Math.round(Math.min(1, shade) * 255)
    out[o + 1] = land * 255
    out[o + 2] = Math.round(spark * 255)
  }
}
const surface = await sharp(out, { raw: { width, height, channels: 3 } })
  .jpeg({ quality: 84, chromaSubsampling: '4:4:4', mozjpeg: true })
  .toFile('src/assets/earth/earth-surface.jpg')
console.log(`src/assets/earth/earth-surface.jpg ${surface.width}x${surface.height} ${surface.size} bytes`)

const clouds = await sharp('design/earth/clouds-2048.jpg')
  .resize(2048, 1024, { fit: 'fill' })
  .greyscale()
  .jpeg({ quality: 82, mozjpeg: true })
  .toFile('src/assets/earth/earth-clouds.jpg')
console.log(`src/assets/earth/earth-clouds.jpg ${clouds.width}x${clouds.height} ${clouds.size} bytes`)
