// G-buffer attachment 2: old category, drawing role, local piece, lamp index.
// A piece number is compared only to adjacent pixels of the same role.
export const role = {
  plain:0, stone:1, metal:2, leaves:3, grass:4, bark:5, cloth:6, copper:7,
  shade:8, body:9, eyes:10, face:11, sword:12, glass:13, post:14, inlay:15,
  water:16, ground:17, rain:18, trim:19, lining:20, reed:21, hood:22,
} as const;
export const roles=Object.entries(role).map(([name,value])=>`const int P_${name}=${value};`).join('\n');
