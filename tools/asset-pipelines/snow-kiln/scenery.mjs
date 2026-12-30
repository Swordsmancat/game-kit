import skyPlate from './scene-sky.png'
import farPlate from './scene-far.png'
import floorPlate from './scene-floor.png'
import frontPlate from './scene-front.png'

async function layer(src) {
  const image = new Image()
  image.src = src
  await image.decode()
  const canvas = document.createElement('canvas')
  canvas.width = image.naturalWidth
  canvas.height = image.naturalHeight
  canvas.getContext('2d').drawImage(image, 0, 0)
  return canvas
}

export async function scenery() {
  const [sky, far, floor, front] = await Promise.all(
    [skyPlate, farPlate, floorPlate, frontPlate].map(layer)
  )
  return { sky, far, floor, front }
}
