import { feature } from '../fifteenth/regions';

export const baseline=(feature.anchor<<1)-1;
export const grouped=1<<19, outline=1<<20, spacing=1<<21, shadows=1<<22;
export const complete=baseline|grouped|outline|spacing|shadows;
export const options=/* glsl */ `
const int G_tone=${grouped}, G_edge=${outline}, G_space=${spacing}, G_shadow=${shadows};
`;
export const layer={value:0};
