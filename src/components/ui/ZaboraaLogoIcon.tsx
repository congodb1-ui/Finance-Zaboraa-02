import React, { useId } from 'react';

interface ZaboraaLogoIconProps {
  className?: string;
  size?: number | string;
}

/**
 * Official Zaboraa Finance Brand Mark
 * Vector implementation of the Zaboraa cloud-circuit "Z" logo.
 */
export const ZaboraaLogoIcon: React.FC<ZaboraaLogoIconProps> = ({
  className = '',
  size = 32,
}) => {
  const uid = useId().replace(/:/g, '');
  const mainGradId = `zcMain_${uid}`;
  const cyanGradId = `zcCyan_${uid}`;
  const numericHeight = typeof size === 'number' ? size : undefined;
  const numericWidth = numericHeight ? Math.round(numericHeight * (280 / 196)) : undefined;

  return (
    <svg
      width={numericWidth ?? size}
      height={numericHeight ?? size}
      viewBox="0 0 280 196"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={`shrink-0 ${className}`}
      aria-label="Zaboraa Finance Logo"
    >
      <defs>
        <linearGradient id={mainGradId} x1="15%" y1="5%" x2="88%" y2="95%">
          <stop offset="0%" stopColor="#19E6FF" />
          <stop offset="35%" stopColor="#1D8CFF" />
          <stop offset="70%" stopColor="#5B5BF6" />
          <stop offset="100%" stopColor="#8B3DFF" />
        </linearGradient>
        <linearGradient id={cyanGradId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor="#22F3FF" />
          <stop offset="55%" stopColor="#1D8CFF" />
          <stop offset="100%" stopColor="#6D4AFF" />
        </linearGradient>
      </defs>

      {/* Outer Cloud & Base Circuit Rail */}
      <path
        d="M 54 176
           C 22 170, 8 144, 11 114
           C 14 86, 36 69, 60 66
           C 74 30, 110 10, 150 10
           C 186 10, 212 28, 224 62
           C 254 68, 271 92, 270 124
           C 269 158, 244 184, 206 184
           L 74 184"
        stroke={`url(#${mainGradId})`}
        strokeWidth="11"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M 54 176
           C 22 170, 8 144, 11 114
           C 14 86, 36 69, 60 66
           C 74 30, 110 10, 150 10
           C 186 10, 212 28, 224 62
           C 254 68, 271 92, 270 124
           C 269 158, 244 184, 206 184
           L 74 184"
        stroke="#E0F7FF"
        strokeOpacity="0.22"
        strokeWidth="3"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Top inner dome crescent */}
      <path
        d="M 126 36 Q 150 28 175 36"
        stroke={`url(#${mainGradId})`}
        strokeWidth="4.5"
        strokeLinecap="round"
      />

      {/* Upper horizontal Z bar, diagonal & lower horizontal Z bar */}
      <path
        d="M 115 56 L 188 56 L 106 154 L 182 154"
        stroke={`url(#${cyanGradId})`}
        strokeWidth="11"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M 115 56 L 188 56 L 106 154 L 182 154"
        stroke="#E0F7FF"
        strokeOpacity="0.25"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Left-mid Z bar & diagonal down to bottom-left node */}
      <path
        d="M 78 79 L 136 79 L 73 183"
        stroke={`url(#${mainGradId})`}
        strokeWidth="11"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Thin right diagonal circuit trace */}
      <path
        d="M 192 75 L 154 128 L 194 128"
        stroke={`url(#${mainGradId})`}
        strokeWidth="4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Right C-shaped lobe circuit arc */}
      <path
        d="M 204 108 C 234 96, 255 114, 250 138 C 246 158, 224 166, 204 156"
        stroke={`url(#${mainGradId})`}
        strokeWidth="10"
        strokeLinecap="round"
      />

      {/* Left swirl circuit loop */}
      <path
        d="M 88 99 L 62 99 C 40 99, 28 114, 32 132 C 36 148, 58 152, 70 134 L 78 121"
        stroke={`url(#${mainGradId})`}
        strokeWidth="5.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />

      {/* Circuit Junction Nodes */}
      <circle cx="188" cy="56" r="10.5" fill="#1CE8FF" stroke="#0B1120" strokeOpacity="0.25" strokeWidth="1.5" />
      <circle cx="188" cy="56" r="4.5" fill="#E6FCFF" />

      <circle cx="78" cy="79" r="10.5" fill="#1CD8FF" stroke="#0B1120" strokeOpacity="0.25" strokeWidth="1.5" />
      <circle cx="78" cy="79" r="4.5" fill="#E6FCFF" />

      <circle cx="73" cy="183" r="10.5" fill="#8B3DFF" stroke="#0B1120" strokeOpacity="0.25" strokeWidth="1.5" />
      <circle cx="73" cy="183" r="4.5" fill="#E6FCFF" />

      <circle cx="182" cy="154" r="10.5" fill="#1D9BF0" stroke="#0B1120" strokeOpacity="0.25" strokeWidth="1.5" />
      <circle cx="182" cy="154" r="4.5" fill="#E6FCFF" />

      <circle cx="218" cy="73" r="9.5" fill="#635BFF" stroke="#0B1120" strokeOpacity="0.25" strokeWidth="1.5" />
      <circle cx="218" cy="73" r="4" fill="#A5F3FC" />

      <circle cx="78" cy="121" r="4.8" fill="#A5B4FC" />
      <circle cx="78" cy="121" r="2.2" fill="#FFFFFF" />
    </svg>
  );
};
