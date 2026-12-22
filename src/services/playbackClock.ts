import { useSyncExternalStore } from "react";

type PlaybackListener = () => void;

let playbackTime = 0;
const playbackListeners = new Set<PlaybackListener>();

function subscribePlaybackTime(listener: PlaybackListener): () => void {
  playbackListeners.add(listener);
  return () => {
    playbackListeners.delete(listener);
  };
}

export function getPlaybackTime(): number {
  return playbackTime;
}

export function setPlaybackTime(seconds: number): void {
  if (seconds === playbackTime) return;
  playbackTime = seconds;
  for (const listener of playbackListeners) {
    listener();
  }
}

export function usePlaybackSelector<Selected>(selector: (seconds: number) => Selected): Selected {
  return useSyncExternalStore(subscribePlaybackTime, () => selector(playbackTime));
}

export function usePlaybackTime(): number {
  return useSyncExternalStore(subscribePlaybackTime, getPlaybackTime);
}
