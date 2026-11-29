import React from 'react';
import type { AudioStatus } from '../utils/audioEngine';

interface AudioWaveformProps {
  status: AudioStatus;
  className?: string;
  barColorClass?: string;
}

export const AudioWaveform: React.FC<AudioWaveformProps> = ({
  status,
  className = '',
  barColorClass = 'text-amber-300',
}) => {
  const isPlaying = status === 'playing';
  const isPaused = status === 'paused';

  return (
    <svg
      viewBox="0 0 22 16"
      className={`w-4 h-4 ${barColorClass} ${
        isPlaying ? 'sankalp-wave-playing' : ''
      } ${className}`}
      fill="currentColor"
      aria-hidden="true"
    >
      <rect
        x="1"
        y="4"
        width="2.5"
        height="11"
        rx="1.25"
        className="sankalp-wave-bar sankalp-wave-bar-1"
        style={!isPlaying ? { transform: isPaused ? 'scaleY(0.45)' : 'scaleY(0.32)' } : undefined}
      />
      <rect
        x="5.3"
        y="2"
        width="2.5"
        height="13"
        rx="1.25"
        className="sankalp-wave-bar sankalp-wave-bar-2"
        style={!isPlaying ? { transform: isPaused ? 'scaleY(0.65)' : 'scaleY(0.5)' } : undefined}
      />
      <rect
        x="9.6"
        y="1"
        width="2.5"
        height="14"
        rx="1.25"
        className="sankalp-wave-bar sankalp-wave-bar-3"
        style={!isPlaying ? { transform: isPaused ? 'scaleY(0.4)' : 'scaleY(0.7)' } : undefined}
      />
      <rect
        x="13.9"
        y="2.5"
        width="2.5"
        height="12.5"
        rx="1.25"
        className="sankalp-wave-bar sankalp-wave-bar-4"
        style={!isPlaying ? { transform: isPaused ? 'scaleY(0.75)' : 'scaleY(0.45)' } : undefined}
      />
      <rect
        x="18.2"
        y="4.5"
        width="2.5"
        height="10.5"
        rx="1.25"
        className="sankalp-wave-bar sankalp-wave-bar-5"
        style={!isPlaying ? { transform: isPaused ? 'scaleY(0.5)' : 'scaleY(0.35)' } : undefined}
      />
    </svg>
  );
};
