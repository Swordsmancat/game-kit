export const modes=['stock','previous','area','structure','stairs','stable'] as const;
export const probes=['final','competition','decisions','paths','flat','reference','tracking','instances'] as const;
export type Mode=typeof modes[number];
export const config={mode:'stable' as Mode,probe:0,drag:false,pan:0};
