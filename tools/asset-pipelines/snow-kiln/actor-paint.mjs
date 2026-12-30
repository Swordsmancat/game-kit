// Draw the articulated parts once at native resolution. A transparent gutter
// around each stamp keeps antialiasing on the rotated canvas boundary invisible.
export function painter(ctx) {
  return function part(left, top, width, height, draw) {
    const canvas = ctx.canvas.ownerDocument?.createElement('canvas') ?? new OffscreenCanvas(width, height)
    canvas.width = width
    canvas.height = height
    const p = canvas.getContext('2d')
    p.translate(-left,-top)
    function box(color,x,y,w=1,h=1) {
      p.fillStyle = color
      p.fillRect(x,y,w,h)
    }
    function oval(color,x,y,a,b=a) {
      for (let i=-b;i<=b;i++) {
        const r = Math.round(a*Math.sqrt(1-(i/(b+.25))**2))
        box(color,x-r,y+i,2*r+1)
      }
    }
    function line(color,x,y,...points) {
      for (let i=0;i<points.length;i+=2) {
        const dx = points[i]-x, dy = points[i+1]-y
        const n = Math.max(Math.abs(dx),Math.abs(dy),1)
        for (let j=0;j<=n;j++) box(color,x+Math.round(dx*j/n),y+Math.round(dy*j/n))
        x += dx
        y += dy
      }
    }
    function poly(color,...points) {
      let start = Infinity, end = -Infinity
      for (let i=1;i<points.length;i+=2) {
        start = Math.min(start,points[i])
        end = Math.max(end,points[i])
      }
      const edges = []
      for (let y=start;y<end;y++) {
        edges.length = 0
        for (let i=0,j=points.length-2;i<points.length;j=i,i+=2) {
          const a = points[i+1], b = points[j+1]
          if ((y<a)!==(y<b)) edges.push(Math.round(points[i]+(points[j]-points[i])*(y-a)/(b-a)))
        }
        edges.sort((a,b)=>a-b)
        for (let k=0;k<edges.length;k+=2) box(color,edges[k],y,edges[k+1]-edges[k]+1)
      }
      line(color,...points,points[0],points[1])
    }
    draw(poly,oval,line,box)
    return {canvas,left,top}
  }
}

const radians = Math.PI/180
export function stamp(ctx,part,[x,y],degrees=0) {
  if (!degrees) return ctx.drawImage(part.canvas,x+part.left,y+part.top)
  ctx.save()
  ctx.translate(x,y)
  ctx.rotate(degrees*radians)
  ctx.drawImage(part.canvas,part.left,part.top)
  ctx.restore()
}
// Longitudinal axis of each link runs from (0,0) to (length,0).
export function link(ctx,part,[x,y],[tx,ty],length) {
  ctx.save()
  ctx.translate(x,y)
  ctx.rotate(Math.atan2(ty-y,tx-x))
  ctx.scale(Math.hypot(tx-x,ty-y)/length,1)
  ctx.drawImage(part.canvas,part.left,part.top)
  ctx.restore()
}
