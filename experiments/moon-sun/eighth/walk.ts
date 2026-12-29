import type { PixelGroveTree, PixelLightFixture, PixelTerrain, PixelView } from '@game-kit/plugin-pixel-world';
import { SWING_SECONDS } from '../../../packages/plugin-pixel-world/example/ranger';

// Keep one walking pose across both canvases. The carved relief never changes
// the ground sampler, camera target or collision radii between editions.
export function walker(terrain:PixelTerrain, trees:readonly PixelGroveTree[], fixtures:readonly PixelLightFixture[]) {
  const keys=new Set<string>();
  const pose={x:0,z:0,y:0,yaw:0,age:-1,lift:0,moving:false};
  const posts=fixtures.filter(f=>f.id!=='ranger' && f.id!=='dial');
  function pass(x:number,z:number) {
    if (x< -6.8 || x>12.4 || z< -5.9 || z>8.9) return false;
    const y=terrain.heightAt(x,z)!;
    if (y<0 || Math.abs(y-pose.y)>.29) return false;
    if (Math.abs(z+3.29)<.94 && Math.abs(x+1.26)>1.14 && Math.abs(x+1.26)<5.86) return false;
    if (Math.abs(x-8.96)<.47 && Math.abs(z+1.07)<.47) return false;
    for (const {light} of posts) if ((x-light.x)**2+(z-light.z)**2<.49**2) return false;
    for (const tree of trees) if ((x-tree.x)**2+(z-tree.z)**2<(.29+.32*(tree.scale??1))**2) return false;
    return true;
  }
  function step(dt:number, camera:PixelView, turn:number) {
    if (pose.age>=0) pose.age+=dt;
    if (pose.age>=SWING_SECONDS) pose.age=-1;
    pose.lift+=((pose.age>=0 && pose.age<.36 ? 1.46 : 0)-pose.lift)*Math.min(1,dt*12);
    const x=Number(keys.has('KeyD'))-Number(keys.has('KeyA'));
    const z=Number(keys.has('KeyS'))-Number(keys.has('KeyW'));
    pose.moving=pose.age<0 && !!(x||z);
    if (pose.moving) {
      pose.yaw=camera.yaw+turn+Math.atan2(x,z);
      const dx=Math.sin(pose.yaw)*dt*3.09, dz=Math.cos(pose.yaw)*dt*3.09;
      if (pass(pose.x+dx,pose.z)) pose.x+=dx;
      if (pass(pose.x,pose.z+dz)) pose.z+=dz;
      pose.y=terrain.heightAt(pose.x,pose.z)!;
    }
    const follow=Math.min(1,dt*5.4);
    camera.x+=(pose.x-camera.x)*follow;
    camera.z+=(pose.z-camera.z)*follow;
    camera.y+=(pose.y+.61-camera.y)*follow;
    camera.elevation+=(.67-camera.elevation)*follow;
    camera.pixelsPerMetre+=(30-camera.pixelsPerMetre)*follow;
  }
  return {pose,keys,step};
}
