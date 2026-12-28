type AudioLevelsListener = () => void;

const EMPTY_LEVELS: number[] = Array.from({ length: 24 }, () => 0);
let currentLevels: number[] = EMPTY_LEVELS;
let lastLevelUpdateMs = 0;
const audioLevelsListeners = new Set<AudioLevelsListener>();

export function subscribeAudioLevelsStore(listener: AudioLevelsListener): () => void {
  audioLevelsListeners.add(listener);
  return () => {
    audioLevelsListeners.delete(listener);
  };
}

export function getAudioLevels(): number[] {
  return currentLevels;
}

export function getLastAudioLevelUpdateMs(): number {
  return lastLevelUpdateMs;
}

export function setAudioLevels(nextLevels: number[]): void {
  if (!Array.isArray(nextLevels) || nextLevels.length === 0) return;
  currentLevels = nextLevels;
  lastLevelUpdateMs = performance.now();
  for (const listener of audioLevelsListeners) {
    listener();
  }
}

export function clearAudioLevels(): void {
  currentLevels = EMPTY_LEVELS;
  lastLevelUpdateMs = 0;
  for (const listener of audioLevelsListeners) {
    listener();
  }
}
