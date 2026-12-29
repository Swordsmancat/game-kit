"""Appearance data in exported GLB space (metres, Y up). No scene lookup or screen coordinates."""
from dataclasses import dataclass, field
import numpy as np


@dataclass(frozen=True)
class Pitch:
    group: str
    run: float
    rise: float
    height: float
    lap: float = .306
    width: float = .57
    stagger: float = .287


@dataclass(frozen=True)
class Tracery:
    group: str
    center: tuple
    scale: float
    petals: int
    hub: str
    normal: tuple = (1,0,0)

    def local(self, centers, view):
        # Intersect each orthographic sample with the decorative face. Units are
        # relative to the original moulding; the outer radius is 2.13 units.
        u,v = centers
        n = np.asarray(self.normal,float)
        z = (np.dot(n,self.center)-u*np.dot(view[0],n)-v*np.dot(view[1],n))/np.dot(view[2],n)
        def at(axis):
            return (view[0,axis]*u + view[1,axis]*v + view[2,axis]*z-self.center[axis])/self.scale
        return n[0]*at(2)-n[2]*at(0),at(1)


@dataclass(frozen=True)
class Finish:
    roof: Pitch
    flower: Tracery
    lights: tuple
    lancets: str
    door_axis: int
    door_origin: float
    board_width: float
    pigments: tuple = ()
    parts: dict = field(default_factory=dict)
    night: dict | None = None
    circuits: dict | None = None

    def lamp_light(self, position, normal, ao):
        x,y,z = position
        nx,ny,nz = normal
        strength = np.zeros_like(ao)
        distance = np.full_like(ao,np.inf)
        for lx,ly,lz in self.lights:
            dx,dy,dz = lx-x,ly-y,lz-z
            d = dx*dx+dy*dy+dz*dz
            near = d<distance
            strength[near] = (np.maximum(0,dx*nx+dz*nz+dy*ny)*(1-.77*ao)/(.17+d))[near]
            distance[near] = d[near]
        return strength


HALL = Finish(Pitch('Roof_Slates_',4.102,4.202,8.039),
              Tracery('East_Rose_', (6.012,6.65,0),1,8,'sun'),
              ((6.358,2.66,2.162),(6.358,2.66,-2.162)), 'South_',2,1.033,.172)
