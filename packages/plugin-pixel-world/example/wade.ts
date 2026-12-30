import type { Object3D } from 'three';
import type { PixelGroveTree, PixelLightFixture, PixelPond, PixelPondContact, PixelTerrain } from '@game-kit/plugin-pixel-world';
import { rangerStride } from './ranger';

// Common subdivision of the ranger's 16 Hz poses and the preview's 24 Hz steps.
const hz = 96;
const stepTicks = rangerStride.seconds*hz;
const approach = Math.atan2(2.84,-.84), crossing = Math.atan2(1.8,2.12);

export function ease(t: number) {
  return t<=0 ? 0 : t>=1 ? 1 : t*t*(3-2*t);
}

/** Keep presentation ticks independent of camera changes and redraws. */
export function createPondWalk(root: Object3D, terrain: PixelTerrain, level: number, pond: PixelPond,
  onContact: (hit: PixelPondContact) => void, obstacles?: {trees:readonly PixelGroveTree[], fixtures:readonly PixelLightFixture[]}) {
  const posts = obstacles?.fixtures.filter(f=>f.id!=='ranger' && f.id!=='dial') ?? [];
  const p = root.position;
  let tick = 0, remainder = 0, gait = 0, staged = true, lift = 0, look = 0;
  let interrupted = false;
  const step = rangerStride.reach*root.scale.z, side = rangerStride.offset*root.scale.x;
  const speed = step*2/stepTicks;
  function reset() {
    tick = remainder = gait = lift = look = 0;
    staged = true;
    interrupted = false;
    p.set(3.8,terrain.heightAt(3.8,-.265)!,-.265);
    root.rotation.y = approach;
    pond.clearContacts();
  }
  function takeOver(fromTour?: number) {
    // A handoff from the original lamp route uses that frame's water clock.
    if (fromTour !== undefined) {
      tick = Math.round(fromTour*hz);
      remainder = 0;
    }
    if (staged) interrupted = true;
    staged = false;
  }
  function walkable(x: number,z: number) {
    if (x< -6.8 || x>12.4 || z< -5.9 || z>8.9) return false;
    const height=terrain.heightAt(x,z);
    if (height===undefined || Math.abs(Math.max(height,level-.125)-p.y)>.48) return false;
    if (Math.abs(z+3.29)<.94 && Math.abs(x+1.26)>1.14 && Math.abs(x+1.26)<5.86) return false;
    if (Math.abs(x-8.96)<.49 && Math.abs(z+1.07)<.46) return false;
    for (const {light} of posts) if ((x-light.x)**2+(z-light.z)**2<.49**2) return false;
    if (obstacles) for (const tree of obstacles.trees) {
      if ((x-tree.x)**2+(z-tree.z)**2<(.29+.32*(tree.scale??1))**2) return false;
    }
    return true;
  }
  function advance(seconds: number, heading?: number) {
    remainder += seconds*hz;
    const ticks = Math.floor(remainder+1e-9);
    remainder -= ticks;
    for (let i=0; i<ticks; i++) {
      const t = ++tick/hz, x = p.x, z = p.z;
      if (staged) {
        // Walk the dry paving, turn, take one step down and let the glint settle.
        // Only after lifting our own lantern do we cross the reflected light.
        look = .58*ease((t-1.25)/.48)*(1-ease((t-2.92)/.55));
        if (t<=1.25) {
          const u = Math.max(0,t-.25);
          p.x = 3.8+2.84*u;
          p.z = -.265-.84*u;
        } else if (t<=2) {
          root.rotation.y = approach*(1-ease((t-1.25)/.44));
          p.z = -1.105+.68*Math.max(0,(t-1.75)*4);
        } else {
          const u = Math.min(1,Math.max(0,t-4.25));
          p.x = 6.64+1.8*u;
          p.z = -.425+2.12*u;
          root.rotation.y = crossing*ease((t-3.1)/.63)-1.04*ease((t-5.25)/.65);
          lift = 1.1*ease((t-3.05)/.71)-.83*ease((t-4.07)/.51)-.27*ease((t-5.25)/.58);
        }
      } else {
        if (interrupted) {
          gait = 0;
          interrupted = false;
          p.y = Math.max(terrain.heightAt(x,z)!,level-.125);
        }
        lift = Math.max(0,lift-3/hz);
        look = Math.max(0,look-2/hz);
        if (heading!==undefined) {
          root.rotation.y = heading;
          const nx = x+speed*Math.sin(heading), nz = z+speed*Math.cos(heading);
          if (walkable(nx,z)) p.x = nx;
          if (walkable(p.x,nz)) p.z = nz;
        }
      }
      if (x===p.x && z===p.z) {
        gait = 0;
        continue;
      }
      // The illustration has a deep, opaque bed. The walkable shelf is boot deep.
      p.y = Math.max(terrain.heightAt(p.x,p.z)!,level-.125);
      if (staged && t>1.75 && t<1.875) p.y = (level-.125)*ease((t-1.75)/.125);
      gait++;
      if (p.y>=level || gait%stepTicks!==stepTicks/2) continue;
      const right = gait%(2*stepTicks)<stepTicks;
      const s = Math.sin(root.rotation.y), c = Math.cos(root.rotation.y);
      const lateral = right ? -side : side;
      const hit = { x:p.x+step*s+lateral*c, z:p.z+step*c-lateral*s, time:t,
        strength: gait===stepTicks/2 ? 1 : right ? .82 : .71 };
      if (pond.contact(hit)) onContact(hit);
    }
  }
  reset();
  return { advance, reset, takeOver,
    get staged() { return staged; }, get time() { return tick/hz; },
    get poseTime() { return (gait || tick)/hz; }, get moving() { return gait>0; },
    get lift() { return lift; }, get look() { return look; },
  };
}
