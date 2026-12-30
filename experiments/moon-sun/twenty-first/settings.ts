export const modes=['stock','previous','groups','clean','stable'] as const;
export const probes=['final','paint','lit','ink','surface','regions','edits','tracking','labels'] as const;
export type Mode=typeof modes[number];
export const config={mode:'stable' as Mode,probe:0,drag:false,pan:0};
