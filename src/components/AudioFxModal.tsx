import React, { useEffect } from "react";
import { RotateCcw, SlidersHorizontal, X } from "lucide-react";
import {
  DEFAULT_AUDIO_FX,
  EQ_BAND_LABELS,
  EQ_PRESETS,
  type AudioFxSettings,
} from "../services/audioFx";

interface AudioFxModalProps {
  settings: AudioFxSettings;
  onChange: (nextSettings: AudioFxSettings) => void;
  onClose: () => void;
}

const AudioFxModal: React.FC<AudioFxModalProps> = (props) => {
  const { settings, onChange, onClose } = props;

  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.stopPropagation();
        onClose();
      }
    };
    window.addEventListener("keydown", handleKeyDown, true);
    return () => window.removeEventListener("keydown", handleKeyDown, true);
  }, [onClose]);

  const handleSelectPreset = (presetName: string) => {
    const preset = EQ_PRESETS.find((entry) => entry.name === presetName);
    if (!preset) return;
    onChange({
      ...settings,
      enabled: presetName === "Flat" ? settings.enabled : true,
      preset: preset.name,
      bands: preset.bands.slice(),
      bassBoost: preset.bassBoost,
    });
  };

  const handleBandChange = (bandIndex: number, gainDb: number) => {
    const nextBands = settings.bands.slice();
    nextBands[bandIndex] = gainDb;
    onChange({
      ...settings,
      enabled: true,
      preset: "Custom",
      bands: nextBands,
    });
  };

  const handleReset = () => {
    onChange({
      ...DEFAULT_AUDIO_FX,
      bands: DEFAULT_AUDIO_FX.bands.slice(),
    });
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-surface-dim/75 p-[20px] backdrop-blur-[2px]"
    >
      <div
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-labelledby="audio-fx-title"
        className="max-h-full w-full max-w-[600px] overflow-y-auto rounded-[28px] border border-outline-variant/50 bg-surface-container-low p-[24px] shadow-2xl"
      >
        <div className="mb-[18px] flex items-center justify-between gap-[12px]">
          <div className="flex items-center gap-[10px]">
            <span className="flex h-[36px] w-[36px] items-center justify-center rounded-full bg-primary-container text-on-primary-container">
              <SlidersHorizontal className="h-[17px] w-[17px]" />
            </span>
            <div>
              <h2
                id="audio-fx-title"
                className="text-[20px] leading-tight font-extrabold tracking-tight text-on-surface"
              >
                Equalizer &amp; Audio
              </h2>
              <p className="text-[12px] text-on-surface-variant">
                10-band EQ and bass boost with saved presets
              </p>
            </div>
          </div>

          <div className="flex items-center gap-[6px]">
            <button
              type="button"
              onClick={handleReset}
              title="Reset all"
              className="flex h-[34px] cursor-pointer items-center gap-[5px] rounded-full bg-surface-container-high px-[12px] text-[12px] font-semibold text-on-surface-variant transition-colors hover:bg-surface-container-highest hover:text-on-surface"
            >
              <RotateCcw className="h-[13px] w-[13px]" />
              <span>Reset</span>
            </button>
            <button
              type="button"
              autoFocus
              onClick={onClose}
              aria-label="Close"
              className="flex h-[34px] w-[34px] cursor-pointer items-center justify-center rounded-full bg-surface-container-high text-on-surface-variant transition-colors hover:bg-surface-container-highest hover:text-on-surface"
            >
              <X className="h-[16px] w-[16px]" />
            </button>
          </div>
        </div>

        <div className="space-y-[18px]">
          <div className="flex items-center justify-between rounded-[16px] bg-surface-container-high px-[14px] py-[10px]">
            <div>
              <p className="text-[13px] font-bold text-on-surface">Enable Equalizer</p>
              <p className="text-[11px] text-on-surface-variant">
                Applies the 10-band curve and bass boost live
              </p>
            </div>
            <button
              type="button"
              role="switch"
              aria-checked={settings.enabled}
              aria-label="Enable Equalizer"
              onClick={() => onChange({ ...settings, enabled: !settings.enabled })}
              className={
                settings.enabled
                  ? "flex h-[24px] w-[44px] shrink-0 cursor-pointer items-center justify-end rounded-full bg-primary p-[3px] transition-colors"
                  : "flex h-[24px] w-[44px] shrink-0 cursor-pointer items-center justify-start rounded-full bg-surface-container-highest p-[3px] transition-colors"
              }
            >
              <span
                className={
                  settings.enabled
                    ? "h-[18px] w-[18px] rounded-full bg-on-primary"
                    : "h-[18px] w-[18px] rounded-full bg-outline"
                }
              />
            </button>
          </div>

          <div className="space-y-[8px]">
            <div className="flex items-center justify-between px-[4px]">
              <span className="text-[12px] font-semibold text-on-surface-variant">Presets</span>
              <span className="text-[11px] font-bold text-primary">{settings.preset}</span>
            </div>
            <div className="flex flex-wrap gap-[6px]">
              {EQ_PRESETS.map((preset) => {
                const isSelected = settings.preset === preset.name;
                return (
                  <button
                    key={preset.name}
                    type="button"
                    onClick={() => handleSelectPreset(preset.name)}
                    aria-pressed={isSelected}
                    className={
                      isSelected
                        ? "cursor-pointer rounded-full bg-primary px-[13px] py-[6px] text-[12px] font-bold text-on-primary"
                        : "cursor-pointer rounded-full bg-surface-container-high px-[13px] py-[6px] text-[12px] font-semibold text-on-surface-variant transition-colors hover:bg-secondary-container hover:text-on-secondary-container"
                    }
                  >
                    {preset.name}
                  </button>
                );
              })}
            </div>
          </div>

          <div className="rounded-[20px] bg-surface-container p-[16px]">
            <div className="grid grid-cols-10 gap-[6px]">
              {EQ_BAND_LABELS.map((label, index) => {
                const value = settings.bands[index] ?? 0;
                const formatted = value > 0 ? `+${value}` : `${value}`;
                return (
                  <div key={label} className="flex flex-col items-center gap-[8px]">
                    <span className="text-[10px] font-bold tabular-nums text-on-surface-variant">
                      {formatted}
                    </span>
                    <div className="flex h-[132px] w-full items-center justify-center">
                      <input
                        type="range"
                        min={-12}
                        max={12}
                        step={1}
                        value={value}
                        aria-label={`${label} Hz gain`}
                        onChange={(event) => handleBandChange(index, Number(event.target.value))}
                        style={{ writingMode: "vertical-lr", direction: "rtl" }}
                        className="h-[124px] w-[20px] cursor-pointer accent-primary"
                      />
                    </div>
                    <span className="text-[10px] font-semibold text-on-surface-variant">
                      {label}
                    </span>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="space-y-[8px] rounded-[16px] bg-surface-container-high p-[14px]">
            <div className="flex items-center justify-between">
              <label
                htmlFor="bass-boost-slider"
                className="text-[12px] font-bold text-on-surface"
              >
                Bass Boost (85 Hz)
              </label>
              <span className="text-[12px] font-bold tabular-nums text-primary">
                +{settings.bassBoost} dB
              </span>
            </div>
            <input
              id="bass-boost-slider"
              type="range"
              min={0}
              max={10}
              step={1}
              value={settings.bassBoost}
              onChange={(event) =>
                onChange({
                  ...settings,
                  enabled: true,
                  preset: "Custom",
                  bassBoost: Number(event.target.value),
                })
              }
              className="h-[4px] w-full cursor-pointer accent-primary"
            />
          </div>
        </div>
      </div>
    </div>
  );
};

export default AudioFxModal;
