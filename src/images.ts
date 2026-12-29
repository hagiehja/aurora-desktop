export async function compressPicture(file:File) {
  if(!['image/jpeg','image/png','image/webp'].includes(file.type) || file.size>16*1024*1024) {
    throw Error('请选择不超过 16 MB 的 PNG、JPEG 或 WebP 图片。')
  }
  const bitmap=await createImageBitmap(file).catch(()=>{throw Error('无法读取图片。')})
  try {
    const canvas = document.createElement('canvas')
    const ratio = Math.min(1,1920/Math.max(bitmap.width,bitmap.height))
    canvas.width = Math.max(1,Math.round(bitmap.width*ratio))
    canvas.height = Math.max(1,Math.round(bitmap.height*ratio))
    const ctx=canvas.getContext('2d')!
    ctx.fillStyle='#ffffff'
    ctx.fillRect(0,0,canvas.width,canvas.height)
    ctx.drawImage(bitmap,0,0,canvas.width,canvas.height)
    return canvas.toDataURL('image/jpeg',0.9)
  } finally { bitmap.close() }
}
