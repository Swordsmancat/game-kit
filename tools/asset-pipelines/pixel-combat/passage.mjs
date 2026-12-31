import { createTransitionClock } from '@game-kit/plugin-runtime/pure'

const places={
  kiln:{title:'雪 窑 裂 瓷',ink:'#151a35',edge:'#67bdcc',light:'#d8ffff',
    crest:['    +    ',' +  +  + ','  + + +  ','   +++   ','+++++++++','   +++   ','  + + +  ',' +  +  + ','    +    ']},
  tide:{title:'潮 钟 断 甲',ink:'#251833',edge:'#ce7552',light:'#ffe3a0',
    crest:['   +++   ','    +    ','  +++++  ',' ++   ++ ',' +     + ',' +     + ','++     ++','+++++++++','    +    ']},
}

function paint(p,theme,clock){
  const {phase,progress}=clock
  const f=progress*progress*(3-2*progress)
  const cover=phase==='depart'?f:phase==='wait'?1:1-f
  const mid=p.canvas.height/2
  p.clearRect(0,0,640,p.canvas.height)
  for(let y=0;y<p.canvas.height;y+=8){
    const width=Math.ceil(cover*(320+24)-(y/8%4)*6)
    if(width<=0)continue
    p.fillStyle=theme.ink
    p.fillRect(0,y,width,8);p.fillRect(640-width,y,width,8)
    if(width<320){
      p.fillStyle=theme.edge
      p.fillRect(width-3,y,3,8);p.fillRect(640-width,y,3,8)
    }
  }
  if(cover<.55)return
  p.fillStyle=theme.ink;p.fillRect(160,mid-76,320,152)
  p.fillStyle=theme.edge
  p.fillRect(180,mid-2,88,2);p.fillRect(372,mid-2,88,2)
  const crest=theme.crest
  p.fillStyle=theme.light
  if(crest)for(let j=0;j<crest.length;j++)for(let i=0;i<crest[j].length;i++){
    if(crest[j][i]==='+')p.fillRect(298+i*5,mid-54+j*5,5,5)
  }
  p.save();p.translate(320,mid+16);p.scale(2,2)
  p.fillText(theme.title,0,0);p.restore()
  p.fillStyle=theme.edge
  p.fillText(clock.paused?'空格继续    Esc 跳过':'空格暂停    点击跳过',320,mid+46)
  if(phase==='wait')p.fillRect(258+Math.round(progress*120),mid+60,5,3)
}

// One cover owns input during disposal and startup. No battle state or reward callbacks here.
export async function passage(root,destination,mount){
  const theme=places[destination]
  const clock=createTransitionClock({departMs:360,loopMs:800,arriveMs:360})
  const canvas=document.createElement('canvas')
  canvas.width=640;canvas.height=Math.round(640*root.clientHeight/root.clientWidth)
  canvas.style.cssText='position:absolute;inset:0;width:100%;height:100%;z-index:1;image-rendering:pixelated'
  canvas.setAttribute('aria-label',`前往${theme.title}，点击跳过`)
  const p=canvas.getContext('2d')
  p.textAlign='center';p.textBaseline='middle';p.font='12px bell'
  const events=new AbortController()
  const options={signal:events.signal}
  let last=performance.now(), frame, loading=false
  if(matchMedia('(prefers-reduced-motion: reduce)').matches)clock.skip()
  root.append(canvas)
  try {
    await new Promise((resolve,reject)=>{
      function wake(){
        if(!frame)frame=requestAnimationFrame(draw)
      }
      function skip(){clock.skip();wake()}
      function draw(now){
        frame=0
        clock.advance(Math.max(0,now-last));last=now
        if(clock.phase==='done'){resolve();return}
        canvas.dataset.passage=clock.phase;canvas.dataset.paused=String(clock.paused)
        paint(p,theme,clock)
        if(clock.phase==='wait'&&!loading){
          loading=true
          mount().then(()=>{clock.ready();last=performance.now();wake()},reject)
        }
        if(!clock.paused)wake()
      }
      window.addEventListener('keydown',e=>{
        if(e.code!=='Space'&&e.code!=='Escape')return
        e.preventDefault()
        if(e.repeat)return
        if(e.code==='Escape')skip()
        else {
          if(clock.paused)clock.resume();else clock.pause()
          last=performance.now();wake()
        }
      },options)
      canvas.addEventListener('pointerdown',skip,options)
      wake()
    })
  } finally {
    cancelAnimationFrame(frame);events.abort();canvas.remove()
  }
}
