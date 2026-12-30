export const modes=['stock','combine','joint','full'] as const;
export type Mode=typeof modes[number];
export const stages=['final','base','depth','normal','edges','bands','light','separate','breaks'] as const;
export const features={filter:true,groups:true,chroma:true,contours:true,temporal:true};
export const settings={mode:'full' as Mode, stage:0, drag:false, ...features};
