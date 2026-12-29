// 由应用的 A 形标志生成透明 PNG，保持系统小图标可辨认。
const {deflateSync,crc32}=require('node:zlib')
const path=require('node:path')
const fs=require('node:fs')
function int(n){const b=Buffer.alloc(4);b.writeUInt32BE(n);return b}
function chunk(type,data){
  const bytes=Buffer.concat([Buffer.from(type),data])
  return Buffer.concat([int(data.length),bytes,int(crc32(bytes))])
}
const n=256, stride=4*n+1, pixels=Buffer.alloc(stride*n)
for(let i=0;i<n;i++)for(let j=0;j<n;j++){
  const x=(j-127.5)/6.4, y=i/6.4
  const mask=Math.hypot(Math.max(0,Math.abs(x)-10),Math.max(0,Math.abs(y-20)-10))
  const alpha=Math.min(1,Math.max(0,(8.8-mask)*6))
  const a=y>=6&&y<=31&&Math.abs(x)<=(y-6)*.48+2.2&&Math.abs(x)>=Math.max(0,(y-14)*.48-1)
  const star=Math.pow(Math.abs(x)/8,.58)+Math.pow(Math.abs(y-27)/8.4,.58)<=1
  const t=(x+y+15)/68
  const bg=[10+8*t,24+9*t,44+22*t]
  const color=star?[208,245,255]:a?[106+65*t,260-113*t,255]:bg
  pixels.set([...color.map(v=>Math.min(255,Math.round(v))),Math.round(255*alpha)],stride*i+1+j*4)
}
const header=Buffer.concat([int(n),int(n),Buffer.from([8,6,0,0,0])])
const image=Buffer.concat([Buffer.from('89504e470d0a1a0a','hex'),chunk('IHDR',header),chunk('IDAT',deflateSync(pixels)),chunk('IEND',Buffer.alloc(0))])
fs.writeFileSync(path.join(__dirname,'..','electron','icon.png'),image)
