import { EYE } from './core/flight';

const TAU = Math.PI * 2;
const ink = '#263a59', paper = '#fff4d9', red = '#d94837';
const paths = new Map<string,Path2D>();
function path(d: string) {
  if (!paths.has(d)) paths.set(d, new Path2D(d));
  return paths.get(d)!;
}
export class Paint {
  constructor(readonly g: CanvasRenderingContext2D) {}
  time = 0;
  at(x: number, y: number, scale = 1, angle = 0) {
    this.g.save(); this.g.translate(x, y); this.g.scale(scale,scale); this.g.rotate(angle);
  }
  end() { this.g.restore(); }
  line(d: string, color: string, width = 1) {
    const g = this.g; g.strokeStyle = color; g.lineWidth = width; g.stroke(path(d));
  }
  shape(d: string, color: string, border = '', width = 1) {
    this.g.fillStyle = color; this.g.fill(path(d));
    if (border) this.line(d,border,width);
  }
  oval(x:number,y:number,w:number,h:number,color:string | CanvasGradient,border='',size=1) {
    const g=this.g; g.beginPath(); g.ellipse(x,y,w,h,0,0,TAU); g.fillStyle=color; g.fill();
    if (border) {g.lineWidth=size; g.strokeStyle=border; g.stroke();}
  }
  box(x:number,y:number,w:number,h:number,r:number,color:string,border='',size=1) {
    const g=this.g; g.beginPath(); g.roundRect(x,y,w,h,r); g.fillStyle=color; g.fill();
    if(border){g.strokeStyle=border; g.lineWidth=size; g.stroke();}
  }
  text(value:string, x:number,y:number,sz:number,color=ink,align:CanvasTextAlign='center',weight=700,serif=false) {
    const g=this.g; g.textBaseline='middle'; g.textAlign=align; g.fillStyle=color;
    g.font=`${weight} ${sz}px ${serif ? 'STKaiti, KaiTi, FangSong, SimSun, serif' : 'Microsoft YaHei, PingFang SC, sans-serif'}`;
    g.fillText(value,x,y);
  }
  glow(x:number,y:number,r:number,color:string) {
    const gradient=this.g.createRadialGradient(x,y,0,x,y,r);
    gradient.addColorStop(0,color); gradient.addColorStop(1,'transparent');
    this.oval(x,y,r,r,gradient);
  }
  glint(x:number,y:number,r:number,color=paper) {
    this.at(x,y,r); this.shape('M0 -1 Q.1 -.1 .7 0 Q.1 .1 0 1 Q-.1 .1 -.7 0 Q-.1 -.1 0 -1',color); this.end();
  }
  envelope(x:number,y:number,z:number,angle=0) {
    this.at(x,y,z,angle); this.box(-18,-12,36,24,2,paper,ink,1.6);
    this.line('M-17 11 L-4 0 M17 11 L4 0','#d8a675'); this.shape('M-18 -11 L0 3 L18 -11','#ffdfb2','#b67859');
    this.oval(0,2,4,4,red); this.oval(-1,1,1,1,'#ffc965'); this.end();
  }
  tower(x:number,y:number,z:number,distant=false) {
    this.at(x,y,z);
    const shade = distant ? '#956d86' : '#443965';
    this.shape('M-84 0 Q-45 9 -17 81 L-7 52 L2 70 Q19 30 49 34 L42 19 L91 -1Z',shade);
    this.shape('M-61 3 L-20 21 L-13 61 L-4 22 L29 4','#c78384');
    this.oval(0,-2,90,13,'#ca846b'); this.oval(0,-6,87,12,'#fad49b');
    for (const x of [-58,-40,40,52,64]) {
      this.at(x,-8,1+.4*Math.sin(x)); this.shape('M-9 -4 L-5 -14 L-7 -14 L0 -37 L7 -14 L5 -14 L10 -4Z',shade);
      this.box(-1,-6,3,9,0,shade); this.end();
    }
    this.shape('M-25 -8 L-16 -92 L16 -92 L25 -8Z',paper,shade,2);
    this.shape('M0 -9 L0 -92 L16 -92 L25 -9','#e4a282');
    for(const y of [-27,-66]) {this.at(0,y); this.shape('M-20 -5 L18 -18 L20 -2 L-22 11Z',red); this.end();}
    this.box(-6,-25,12,18,6,shade); this.box(-14,-116,28,25,3,'#ffed91',shade,3);
    this.box(-23,-94,46,6,2,shade); this.shape('M-24 -115 Q-8 -119 0 -137 Q8 -119 24 -115Z',red,shade,2);
    this.line('M0 -134 V-157 M-7 -115 V-94 M7 -115 V-94',shade,2);
    this.shape('M1 -156 Q13 -161 32 -147 L1 -145',red);
    this.glow(0,-105,43,'#fff89de6'); this.glint(0,-104,11,'#fff'); this.end();
  }
  cloud(x:number,y:number,z:number,lit:string,body:string,shade:string) {
    this.at(x,y,z);
    const outline='M-180 20 Q-165 1 -139 6 Q-124 -25 -88 -18 C-86 -53 -57 -72 -23 -59 C-9 -125 90 -104 86 -41 Q134 -56 148 1 Q176 -8 198 25 Q70 47 -180 20Z';
    this.at(0,-4); this.shape(outline,lit); this.end(); this.shape(outline,body);
    this.shape('M-156 20 Q-122 -4 -96 14 Q-83 -26 -41 -11 Q-45 -42 -8 -52 C-33 -18 32 3 57 -27 Q85 5 105 -8 Q127 25 185 21 Q132 87 40 76 Q-74 114 -156 20Z',shade);
    this.line('M-107 -9 Q-77 -20 -69 3 M-8 -59 C11 -109 84 -89 77 -41 M89 -28 Q118 -39 134 -7',lit,1.5);
    this.end();
  }
  sky(scroll:number,dusk:number,opening:boolean) {
    const g=this.g, t=this.time;
    const grad=g.createLinearGradient(0,0,0,560);
    grad.addColorStop(0,'#28739f'); grad.addColorStop(.31,'#76c4d0'); grad.addColorStop(.57,'#ffcf9c'); grad.addColorStop(.78,'#ff9d78'); grad.addColorStop(1,'#956e96');
    g.fillStyle=grad; g.fillRect(0,0,800,560);
    const sun=opening?193:169+236*dusk;
    this.glow(588,sun,304,'#ffdd9aee'); this.glow(588,sun,154,'#fff2ab');
    this.oval(588,sun,68,68,'#fffbce');
    for (const size of [76,98,143]) this.oval(588,sun,size,size,'transparent','#fff5c574',1);
    for (let i=0;i<29;i++) {
      const x=850-(i*309+t*(2+i%4)+scroll*.09)%942, y=60+(i*89)%328;
      this.oval(x,y,9+(i%7)*11,.6+(i%5)*.55,'#fff8d65a');
    }
    this.at(0,0); g.globalAlpha=.52;
    for(let i=0;i<6;i++) this.cloud(1020-(i*205+scroll*.064+t*3)%1230,372+17*Math.sin(i*5),.78+(i%4)*.16,'#ffffd8','#ffe5b9','#ffb591');
    this.end();
    const isle=1010-((scroll*.16+290)%1210);
    this.tower(isle,opening?321:356,.68,true);
    for(let i=0;i<3;i++) {
      this.at(465+35*i-((t*7+scroll*.085)%400),127-13*i+Math.sin(t*.8+i)*9,.65-i*.13);
      g.scale(1, .95+Math.sin(t*3+i)*.44);this.line('M-16 -5 Q-9 -9 0 2 Q7 -9 17 -9','#566987',2.6);this.end();
    }
    for(let i=0;i<6;i++) this.cloud(1020-(i*205+scroll*.235+t*6)%1230,457+32*Math.sin(i*2),1.24+(i%3)*.24,'#fff8da','#ffdbb4','#eca4a0');
    for(let i=0;i<5;i++) this.cloud(1090-(i*273+scroll*.48+t*10)%1365,546+35*Math.sin(i*5),1.45+(i%3)*.17,'#ffead0','#f7bfad','#ab87a1');
    if(opening) {
      this.cloud(-90,384,1.8,'#fff4c9','#ffdfb9','#f0a89a');
      this.cloud(865,482,1.6,'#fff4c9','#ffdfb9','#f0a89a');
    }
    if (dusk>0) {
      g.fillStyle=`rgba(33,27,89,${dusk*dusk*.63})`;g.fillRect(0,0,800,560);
    }
    for(let i=0;i<35;i++) {
      const r=(1+Math.sin(i*13+t*2))*(1+dusk*1.5);
      this.glint(820-(i*214.2+scroll*.42+t*8)%840,(i*183.7)%480,r,'#fffee0aa');
    }
  }
  courier(x:number,y:number,z:number,angle:number,boost:boolean,carrying=true) {
    const t=this.time,g=this.g;
    this.at(x,y,z,angle);
    // Two red scarf ends trail from the pilot's collar, each with a moving mid-fold.
    for (let i=0;i<2;i++) {
      this.at(-11,-8,1,.15-i*.22);
      const a=Math.sin(t*6+i)*6, b=Math.cos(t*7+i)*7;
      g.beginPath();g.moveTo(0,-7);g.bezierCurveTo(-34,a-18,-41,b+8,-75,-8+a);g.lineTo(-68,a);g.lineTo(-79,a+5);
      g.bezierCurveTo(-37,b+19,-33,a-6,0,2);g.closePath();g.fillStyle=i?'#ee4732':'#b92e39';g.fill();g.strokeStyle='#862e39';g.lineWidth=1;g.stroke();this.end();
    }
    this.shape('M5 3 L-14 -35 L42 2Z','#ffe2a2',ink,1.7);
    this.at(-5,-23,1,.035*Math.sin(t*3));
    this.shape('M-19 -2 Q-23 -36 -14 -27 L-3 -16 Q4 -19 9 -16 L21 -27 Q26 -31 21 -3 Q29 2 30 4 Q27 17 6 18 Q-18 20 -26 7 L-21 6 L-25 2Z','#ff9b43',ink,1.9);
    this.shape('M-17 -7 L-17 -23 L-8 -13Z M13 -14 L20 -23 L18 -8Z','#9e423a');
    this.shape('M-22 3 Q-9 -2 1 7 Q11 -3 16 2 L29 4 Q24 15 6 17 Q-15 19 -22 7 L-18 6Z','#fff5d3');
    this.oval(6,-1,2.3,3.6,ink);this.oval(7,-2,.7,1,'white');this.oval(28,3,2.7,2,ink);
    this.oval(-2,5,4,2.5,'#ff9982');this.line('M16 7 Q19 10 23 7',ink,1);
    this.at(1,-16,1,-.1); this.shape('M-15 0 Q-11 -15 8 -11 Q18 -11 19 1Z','#397888',ink,1.5);
    this.box(-15,-3,35,5,2,ink); this.oval(19,1,9,2.5,ink); this.glint(7,-5,4,'#ffdf63');this.end();this.end();
    this.shape('M-21 -12 Q-2 -3 13 -9 L18 3 L-19 4Z',red,ink,1);
    this.shape('M-36 -5 L54 -4 L-15 27Z',paper,ink,2);
    this.shape('M-14 26 L-8 11 L49 -3Z','#c58966');this.shape('M-8 11 L-49 -13 L54 -4Z','#fffdf0',ink,1.5);
    this.line('M-34 -11 L-5 4 L19 1 M-23 -10 L-6 -1',red,2);
    if(carrying)this.envelope(-12,13,.76,-.16);
    if(boost) this.glint(42,-4,5+Math.sin(10*t)*2,'#fffca6');
    this.end();
  }
  ring(x:number,y:number,r:number,z=1) {
    const t=this.time;
    this.at(x,y,z);
    this.glow(0,0,r*1.42,'#fffeb6a6');
    this.oval(0,0,27,r,'#ffffe229','#855136',8);this.oval(0,0,27,r,'transparent','#ffb22f',6);
    this.oval(-1,0,27,r,'transparent','#fff8b8',2.5);
    for(const d of [-1,1]) {
      this.at(0,d*r,1,.12*Math.sin(t*6));
      this.shape('M-3 -5 Q-25 -11 -49 0 L-36 2 L-41 7 Q-23 -3 -3 6Z','#147d82',ink);
      this.line('M-4 -2 Q-25 -8 -39 0','#fff7b3',1.2);
      this.shape('M0 -11 L8 0 L0 11 L-8 0Z','#ffcf52','#8b563e',1.5); this.glint(0,0,6);this.end();
    }
    this.oval(0,0,13,EYE,'#ffcd7355','#fffee5',1.7);
    this.at(0,0,.92+.07*Math.sin(5*t));this.shape('M-8 -11 L8 0 L-8 11 L-3 0Z','#ffb62e','#a25a32',1.5);this.end();
    for(let i=0;i<5;i++) this.glint(-16-(i*17+t*43)%86,Math.sin(i*5+t)*r*.55,2+i%3,'#fffbd3');
    this.end();
  }
}
