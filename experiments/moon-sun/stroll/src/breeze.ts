import type { Sky } from './core/walk';

// Positive wind blows to the left, reaching the beech after the pergola.
// A short lull separates the moving front from the softer trailing eddy.
const strength={sun:.66,after:.47,rain:1,night:.92};
function pulse(t:number) {
  if(t<=0||t>=1) return 0;
  const f=4*t*(1-t);
  return f*f;
}
export function gust(time:number,x:number,sky:Sky) {
  const t=time-(1056-x)*.00218;
  const cycle=Math.floor(t/5.6), local=t-cycle*5.6;
  const start=.42+.32*Math.sin(cycle*7.4);
  const spread=1.94+.32*Math.sin(cycle*2.3);
  const surge=pulse((local-start)/spread)-.21*pulse((local-start-spread+.16)/.95);
  const wake=.34*pulse((local-3.35)/1.64);
  return strength[sky]*((.83+.17*Math.cos(cycle*4.1))*surge+wake);
}
