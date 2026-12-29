import { useEffect, useLayoutEffect, useRef } from 'react'

export type Phase = 'idle' | 'listening' | 'thinking' | 'speaking'

// The field is sampled on a sphere. Each ribbon follows a different travelling
// wave so the silhouette stays still while the apparent depth changes.
const TAU=Math.PI*2
function draw(ctx:CanvasRenderingContext2D,t:number,phase:Phase,mini:boolean){
  const {width,height}=ctx.canvas
  const R=Math.min(height*.344,width*.258)
  const talk=phase==='speaking', hear=phase==='listening', work=phase==='thinking'
  const breath = 1+.018*Math.sin(t*1.6)+(talk?.035*Math.sin(t*8)*Math.sin(t*4.5):0)
  ctx.resetTransform()
  ctx.clearRect(0,0,width,height)
  ctx.translate(width/2,height/2)
  ctx.scale(R/100,R/100)
  function glow(x:number,y:number,r:number,color:string){
    const g=ctx.createRadialGradient(x,y,0,x,y,r)
    g.addColorStop(0,color)
    g.addColorStop(1,'transparent')
    ctx.fillStyle=g
    ctx.fillRect(x-r,y-r,r*2,r*2)
  }
  function circle(radius:number,x=0,y=0){
    ctx.beginPath()
    ctx.arc(x,y,radius,0,TAU)
  }
  const teal=hear?'#5bffd2':'#51f3ff'
  const violet=work?'#ffac67':'#b49aff'
  glow(0,0,146,'#2758f982')
  glow(-50,-34,103,teal+'52')
  glow(51,36,105,violet+'5f')
  ctx.save()
  ctx.rotate(-.29)
  for(let j=0;j<2;j++){
    ctx.beginPath()
    ctx.ellipse(0,0,149-j*14,49+j*12,0,0,TAU)
    ctx.lineWidth=.56
    ctx.strokeStyle=j?'#abaaff39':'#67d8ff56'
    ctx.stroke()
  }
  ctx.restore()
  ctx.save()
  ctx.rotate(t*.032)
  circle(118)
  ctx.setLineDash([.55,3])
  ctx.lineWidth=.85
  ctx.strokeStyle='#97cfff80'
  ctx.stroke()
  ctx.restore()
  const a=t*(work?1.7:.24)
  for(let j=0;j<5;j++){
    const phi=j*2.4+a, x=Math.cos(phi)*118, y=Math.sin(phi)*118
    glow(x,y,j===0?16:7,j%2?violet:teal)
    circle(j===0?1.75:.98,x,y)
    ctx.fillStyle='#eeffff'
    ctx.fill()
  }
  ctx.save()
  ctx.scale(breath,breath)
  const sphere=ctx.createRadialGradient(-17,-24,3,0,0,100)
  sphere.addColorStop(0,'#172d74')
  sphere.addColorStop(.45,'#142358')
  sphere.addColorStop(.78,'#102469')
  sphere.addColorStop(.92,'#1b4c9b')
  sphere.addColorStop(.99,'#5195f1')
  sphere.addColorStop(1,'#a0f4ff')
  ctx.fillStyle=sphere
  circle(100)
  ctx.fill()
  ctx.clip()
  ctx.globalCompositeOperation='lighter'
  glow(-64,-57,82,teal+'c0')
  glow(60,52,105,violet+'94')
  glow(-10,73,65,'#036dff7a')
  glow(42,-70,85,'#6262ff77')
  const step=mini?3:1
  for(let k=0;k<4;k++){
    const n=52
    ctx.save()
    ctx.rotate([-.48,.52,-.05,-.73][k]+.22*Math.sin(t*.45+k))
    const g=ctx.createLinearGradient(-100,0,100,0)
    g.addColorStop(0,teal)
    g.addColorStop(.32,['#72fcff','#1b88f2','#25bdff','#75c1ff'][k])
    g.addColorStop(.68,['#346aff','#8499fd','#9884f0','#b994ff'][k])
    g.addColorStop(1,violet)
    ctx.strokeStyle=g
    for(let j=0;j<n;j+=step){
      const q=j/(n-1)-.5
      ctx.globalAlpha=(.055+.31*Math.pow(Math.abs(q*2),6))*(mini?1.7:1)
      ctx.lineWidth=.56+Math.abs(q)*.68
      ctx.beginPath()
      for(let i=0;i<=100;i+=mini?2:1){
        const x=(i-50)/50, span=Math.sqrt(1-x*x)
        const angle=x*3.6+k*1.9+t*(k%2?.74:-.62)+q*2.4
        const amp=hear?42:talk?37:29
        const y=span*(amp*Math.sin(angle)+q*59+18*Math.sin(x*2.4-t*.35+k)+16*(k-1.5))
        ctx.lineTo(x*100,y)
      }
      ctx.stroke()
    }
    ctx.restore()
  }
  ctx.globalAlpha=1
  for(let i=0;i<(mini?140:620);i++){
    const y=1-2*(i+.5)/(mini?140:620)
    const d=Math.sqrt(1-y*y), angle=i*2.399963+t*.11
    const z=Math.sin(angle)*d
    ctx.globalAlpha=.21+.26*(1+z)
    ctx.fillStyle='#b4efff'
    ctx.fillRect(Math.cos(angle)*d*99,y*99,.44+.32*z,.44+.32*z)
  }
  ctx.restore()
  ctx.globalAlpha=1
  ctx.save()
  ctx.rotate(-.29)
  const orbit=ctx.createLinearGradient(-140,0,140,0)
  orbit.addColorStop(0,'#9ffcff80')
  orbit.addColorStop(.4,'#96d9ff32')
  orbit.addColorStop(1,'#d4beff9a')
  ctx.strokeStyle=orbit
  ctx.lineWidth=.72
  ctx.beginPath()
  ctx.ellipse(0,0,149,49,0,0,Math.PI)
  ctx.stroke()
  for (let i=0;i<3;i++){
    const phi=(t*.16+i*2.13+.3)%TAU
    const x=Math.cos(phi)*149, y=Math.sin(phi)*49
    if(y<0 && x*x+y*y<10000) continue
    glow(x,y,10,i===1?teal:violet)
    circle(1.5,x,y)
    ctx.fillStyle='white'
    ctx.fill()
  }
  ctx.restore()
}

export function Orb({phase,mini=false}:{phase:Phase;mini?:boolean}){
  const ref=useRef<HTMLCanvasElement>(null)
  const current=useRef(phase)
  current.current=phase
  useLayoutEffect(()=>{
    const canvas=ref.current!
    const ctx=canvas.getContext('2d')!
    const reduced=matchMedia('(prefers-reduced-motion: reduce)')
    let frame=0,prev=0,t=1.2,last=''
    const update=(ms:number)=>{
      const state=current.current
      if(ms-prev>=(state==='idle'?50:32) || state!==last){
        if(!reduced.matches || state!==last) {
          t+=Math.min(.1,(ms-prev)/1000)*(state==='thinking'?1.55:1)
          draw(ctx,t,state,mini)
          last=state
        }
        prev=ms
      }
      frame=requestAnimationFrame(update)
    }
    // 改写画布宽高会擦除像素，窗口缩放时必须在同一帧重绘。
    const resize=()=>{
      const scale=Math.min(2,devicePixelRatio*1.25)
      canvas.width=Math.max(1,Math.round(canvas.clientWidth*scale))
      canvas.height=Math.max(1,Math.round(canvas.clientHeight*scale))
      draw(ctx,t,current.current,mini)
      last=current.current
    }
    resize()
    const ro=new ResizeObserver(resize)
    ro.observe(canvas)
    frame=requestAnimationFrame(update)
    return ()=>{ro.disconnect();cancelAnimationFrame(frame)}
  },[mini])
  return <canvas className="orb" ref={ref} aria-hidden="true" />
}

export function Stars(){
  const canvas=useRef<HTMLCanvasElement>(null)
  useEffect(()=>{
    const el=canvas.current!
    const ro=new ResizeObserver(()=>{
      const ctx=el.getContext('2d')!
      const w=el.width=Math.round(el.clientWidth*devicePixelRatio)
      const h=el.height=Math.round(el.clientHeight*devicePixelRatio)
      let seed=1072
      function random(){seed=seed*16807%2147483647;return seed/2147483647}
      for(let i=0;i<340;i++){
        const x=random()*w,y=random()*h,r=(.27+Math.pow(random(),5)*.89)*devicePixelRatio
        ctx.globalAlpha=.18+.55*random()
        ctx.fillStyle=i%3===0?'#8caffc':'#c3f0ff'
        ctx.beginPath()
        ctx.arc(x,y,r,0,TAU)
        ctx.fill()
        if(i%36===0){
          ctx.fillRect(x-3,y-.45,6,.9)
          ctx.fillRect(x-.45,y-3,.9,6)
        }
      }
    })
    ro.observe(el)
    return ()=>ro.disconnect()
  },[])
  return <canvas ref={canvas} className="stars" aria-hidden="true"/>
}
