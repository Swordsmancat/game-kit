export {
  DEFAULT_AUDIO_SETTINGS,
  computeComboPitchRate,
  createSoundBurstLimiter,
  gainLevelsFromSettings,
  mergedGainScale,
  type AudioBusSettings,
  type AudioGainLevels,
  type ComboScaleName,
  type SoundBurstLimiter,
  type SoundBurstLimiterOptions,
  type SoundBurstRule,
  type SoundLimiterTrigger,
} from './model';

export {
  createNoiseBuffer,
  createPitchJitter,
  rampParamExpOrLinear,
  rampParamLinear,
  scheduleNoiseBurst,
  scheduleTone,
  setGainSmooth,
  setParamAtTime,
  type SoundAudioBuffer,
  type SoundBufferSourceNode,
  type SoundContextLike,
  type SoundFilterNode,
  type SoundGainNode,
  type SoundNode,
  type SoundOscNode,
  type SoundOscType,
  type SoundParam,
} from './synth';

export {
  createAudioEngine,
  TonePlayer,
  type AudioEngine,
  type AudioEngineConfig,
  type AudioSceneSpec,
  type PlaySfxOptions,
  type SynthHelpers,
} from './engine';

export { AUDIO_PLUGIN_ID, AUDIO_SERVICE, createAudioPlugin, type AudioPluginOptions } from './plugin';
