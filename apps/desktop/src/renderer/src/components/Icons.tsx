// Copyright (c) 2026 方知微 (Fang Zhiwei) — DirectCut
// Author: 方知微 (@superfang119) | GPL-3.0-or-later OR Commercial

import React from 'react'

export interface IconProps {
  size?: number
  className?: string
  style?: React.CSSProperties
}

const common = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.3,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const
}

const inlineStyle = (style?: React.CSSProperties): React.CSSProperties => ({
  display: 'inline-block',
  verticalAlign: '-0.125em',
  flexShrink: 0,
  ...style
})

// ============================================================================
// Core DirectCut Editor Icons (signatures preserved 100%)
// ============================================================================

export const SelectIcon: React.FC<IconProps> = ({ size = 15, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M3.5 2.5L12.5 8.5L8.2 9.4L6.3 13.5L3.5 2.5Z" />
  </svg>
)

export const BladeIcon: React.FC<IconProps> = ({ size = 15, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <circle cx="4.5" cy="4.5" r="1.8" />
    <circle cx="4.5" cy="11.5" r="1.8" />
    <path d="M6 5.5L13 11.5M6 10.5L13 4.5" />
  </svg>
)

export const SparkIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M8 2L9.4 6.6L14 8L9.4 9.4L8 14L6.6 9.4L2 8L6.6 6.6L8 2Z" />
  </svg>
)

export const PlayIcon: React.FC<IconProps> = ({ size = 16, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="currentColor" className={className} style={inlineStyle(style)}>
    <path d="M4.5 2.8L13 8L4.5 13.2V2.8Z" />
  </svg>
)

export const PauseIcon: React.FC<IconProps> = ({ size = 16, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="currentColor" className={className} style={inlineStyle(style)}>
    <rect x="4" y="3" width="2.8" height="10" rx="0.8" />
    <rect x="9.2" y="3" width="2.8" height="10" rx="0.8" />
  </svg>
)

export const FolderOpenIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M2.2 4.2H6.3L7.6 5.6H13.8V12.2H2.2V4.2Z" />
  </svg>
)

// ============================================================================
// DirectCut v2.0.0 Studio & Stage Vector Line Icons (U0.3)
// ============================================================================

export const HomeIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M2.5 7.4L8 2.6L13.5 7.4" />
    <path d="M4 6.4V13.2H12V6.4" />
    <path d="M6.8 13.2V9.6H9.2V13.2" />
  </svg>
)

export const BookOpenIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M2.2 3.5H6.2C7.2 3.5 8 4.2 8 5.2V13C7.3 12.4 6.4 12.1 5.4 12.1H2.2V3.5Z" />
    <path d="M13.8 3.5H9.8C8.8 3.5 8 4.2 8 5.2V13C8.7 12.4 9.6 12.1 10.6 12.1H13.8V3.5Z" />
  </svg>
)

export const ClapperboardIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <rect x="2.2" y="5.8" width="11.6" height="7.6" rx="1.2" />
    <path d="M2.2 5.8L13.4 3.2L12.7 5.8M5.2 5.1L6.6 3.9M8.8 4.3L10.2 3.1" />
  </svg>
)

export const FilmStripIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <rect x="2.2" y="3" width="11.6" height="10" rx="1.2" />
    <path d="M4.8 3V13M11.2 3V13M2.2 6H4.8M2.2 10H4.8M11.2 6H13.8M11.2 10H13.8" />
  </svg>
)

export const VideoCamIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <rect x="2" y="4.2" width="8.5" height="7.6" rx="1.3" />
    <path d="M10.5 6.8L14 4.8V11.2L10.5 9.2" />
  </svg>
)

export const CameraIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M2.2 5.4H4.6L5.7 3.6H10.3L11.4 5.4H13.8V12.6H2.2V5.4Z" />
    <circle cx="8" cy="8.9" r="2.2" />
  </svg>
)

export const PaletteIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M8 2.2C4.6 2.2 2 4.7 2 8C2 11.2 4.5 13.6 7.7 13.6C8.8 13.6 9.5 12.9 9.5 12C9.5 11.3 9.1 10.9 9.6 10.4C10.1 9.9 10.9 10 11.6 10C13 10 14 9 14 7.6C14 4.5 11.4 2.2 8 2.2Z" />
    <circle cx="5.4" cy="7.2" r="0.7" fill="currentColor" stroke="none" />
    <circle cx="7.6" cy="5.4" r="0.7" fill="currentColor" stroke="none" />
    <circle cx="10.4" cy="6.2" r="0.7" fill="currentColor" stroke="none" />
  </svg>
)

export const BrushIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M12.6 2.6L13.4 3.4L7.2 9.6L6.4 8.8L12.6 2.6Z" />
    <path d="M6.4 8.8C5.2 8.8 4.4 9.6 4.1 10.9C3.9 11.9 3.3 12.4 2.5 12.7C3.4 13.3 4.7 13.4 5.7 12.8C6.7 12.3 7.2 11.2 7.2 9.6" />
  </svg>
)

export const ImageIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <rect x="2.2" y="3" width="11.6" height="10" rx="1.3" />
    <circle cx="5.6" cy="6.2" r="1.1" />
    <path d="M2.6 11.5L6.2 8.3L8.8 10.5L11 8.8L13.5 11.4" />
  </svg>
)

export const LandscapeIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <rect x="2.2" y="3" width="11.6" height="10" rx="1.3" />
    <path d="M2.4 11.4L6.2 6.8L9.2 10.1L11.2 8.1L13.6 11.4" />
    <circle cx="11.2" cy="5.6" r="1" />
  </svg>
)

export const SearchIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <circle cx="7.2" cy="7.2" r="4.3" />
    <path d="M10.5 10.5L13.6 13.6" />
  </svg>
)

export const ZoomInIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <circle cx="7.2" cy="7.2" r="4.3" />
    <path d="M10.5 10.5L13.6 13.6M7.2 5.4V9M5.4 7.2H9" />
  </svg>
)

export const BoltIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M9.1 2L3.5 9H7.8L6.9 14L12.5 7H8.2L9.1 2Z" />
  </svg>
)

export const RocketIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M9.6 2.4C11.5 2.4 13.2 2.8 13.6 3.2C13.6 5.2 13 7.2 11.2 9L8 11.4L4.6 8L7 4.8C7.8 3.6 8.7 2.4 9.6 2.4Z" />
    <circle cx="10.2" cy="5.8" r="1" />
    <path d="M4.6 8L2.6 8.4L3.8 10.4M8 11.4L7.6 13.4L5.6 12.2M3.2 12.8L4.8 11.2" />
  </svg>
)

export const CubeIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M8 2.2L13.2 5.1V10.9L8 13.8L2.8 10.9V5.1L8 2.2Z" />
    <path d="M8 8V13.8M8 8L13.2 5.1M8 8L2.8 5.1" />
  </svg>
)

export const BrickIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <rect x="2.2" y="3.2" width="11.6" height="9.6" rx="1.1" />
    <path d="M2.2 6.5H13.8M2.2 9.6H13.8M8 3.2V6.5M5.5 6.5V9.6M10.5 6.5V9.6M8 9.6V12.8" />
  </svg>
)

export const MaskIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M2.5 3.5H13.5V7.5C13.5 10.8 11 13.2 8 13.6C5 13.2 2.5 10.8 2.5 7.5V3.5Z" />
    <path d="M5.4 6.8H6.8M9.2 6.8H10.6M6 10C6.6 10.7 9.4 10.7 10 10" />
  </svg>
)

export const PuzzleIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M3 5.2H6C6 4 6.9 3.2 8 3.2C9.1 3.2 10 4 10 5.2H12.8V8C11.7 8 10.9 8.8 10.9 9.8C10.9 10.8 11.7 11.6 12.8 11.6V13.2H3V10.2C4.1 10.2 4.9 9.4 4.9 8.4C4.9 7.4 4.1 6.6 3 6.6V5.2Z" />
  </svg>
)

export const EyeIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M1.8 8C3.1 5.3 5.3 4 8 4C10.7 4 12.9 5.3 14.2 8C12.9 10.7 10.7 12 8 12C5.3 12 3.1 10.7 1.8 8Z" />
    <circle cx="8" cy="8" r="1.9" />
  </svg>
)

export const LinkIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M6.6 9.4L9.4 6.6" />
    <path d="M7.2 5.4L8.8 3.8C9.8 2.8 11.4 2.8 12.4 3.8C13.4 4.8 13.4 6.4 12.4 7.4L10.8 9" />
    <path d="M8.8 10.6L7.2 12.2C6.2 13.2 4.6 13.2 3.6 12.2C2.6 11.2 2.6 9.6 3.6 8.6L5.2 7" />
  </svg>
)

export const HourglassIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M4.2 2.5H11.8M4.2 13.5H11.8" />
    <path d="M5 2.5V4.8C5 6.4 6.5 7.4 8 8C9.5 7.4 11 6.4 11 4.8V2.5" />
    <path d="M5 13.5V11.2C5 9.6 6.5 8.6 8 8C9.5 8.6 11 9.6 11 11.2V13.5" />
  </svg>
)

export const MicIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <rect x="6" y="2.4" width="4" height="6.4" rx="2" />
    <path d="M4 7.8C4 10 5.8 11.6 8 11.6C10.2 11.6 12 10 12 7.8M8 11.6V13.8M5.8 13.8H10.2" />
  </svg>
)

export const MotionIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <circle cx="9.2" cy="3.4" r="1.4" />
    <path d="M4.5 7.2L7.4 6.2L10.4 7.4L12.6 5.6M8.2 6.8L7.2 10.4L5 13.4M7.6 10.2L10.8 11.2L11.6 13.6" />
  </svg>
)

export const FileEditIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M3.2 2.4H9.6L12.8 5.6V13.6H3.2V2.4Z" />
    <path d="M5.4 7.5H10.6M5.4 10.2H9" />
  </svg>
)

export const MessageIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M2.6 3.5H13.4V10.7H6.8L3.8 13.2V10.7H2.6V3.5Z" />
    <path d="M5.2 6.3H10.8M5.2 8.4H8.8" />
  </svg>
)

export const GraphIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <circle cx="3.6" cy="4.2" r="1.6" />
    <circle cx="12.4" cy="4.2" r="1.6" />
    <circle cx="8" cy="12" r="1.6" />
    <path d="M5.2 4.2H10.8M4.5 5.6L7.1 10.5M11.5 5.6L8.9 10.5" />
  </svg>
)

export const PackageIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M8 2.2L13.2 4.8V11.2L8 13.8L2.8 11.2V4.8L8 2.2Z" />
    <path d="M2.8 4.8L8 7.4L13.2 4.8M8 7.4V13.8M5.4 3.5L10.6 6.1" />
  </svg>
)

export const UserIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <circle cx="8" cy="5.4" r="2.5" />
    <path d="M3 13.4C3.5 10.8 5.5 9.6 8 9.6C10.5 9.6 12.5 10.8 13 13.4" />
  </svg>
)

export const SaveIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M3 2.5H11L13.5 5V13.5H3V2.5Z" />
    <path d="M5.2 2.5V6H10.2V2.5M5.2 13.5V9.2H10.8V13.5" />
  </svg>
)

export const ShieldIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M8 2.2L13 4.2V7.8C13 10.8 10.8 12.8 8 13.8C5.2 12.8 3 10.8 3 7.8V4.2L8 2.2Z" />
    <path d="M5.8 8L7.3 9.5L10.4 6.3" />
  </svg>
)

export const AlertTriangleIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M8 2.4L14 13.2H2L8 2.4Z" />
    <path d="M8 6.4V9.6" />
    <circle cx="8" cy="11.4" r="0.6" fill="currentColor" stroke="none" />
  </svg>
)

export const GemIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M4.2 3.2H11.8L14 6.2L8 13.2L2 6.2L4.2 3.2Z" />
    <path d="M2 6.2H14M5.4 3.2L6.2 6.2L8 13.2L9.8 6.2L10.6 3.2" />
  </svg>
)

export const MusicNoteIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M6.4 11.4V4.2L12.6 3V10.2" />
    <circle cx="4.8" cy="11.6" r="1.6" />
    <circle cx="11" cy="10.4" r="1.6" />
  </svg>
)

export const PlusIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M8 3.2V12.8M3.2 8H12.8" />
  </svg>
)

export const PinIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M6 2.6H10L9.4 6.5L11.8 8.8H4.2L6.6 6.5L6 2.6Z" />
    <path d="M8 8.8V13.6" />
  </svg>
)

export const TrashIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M3 4.4H13M6 2.6H10M4.4 4.4L5 13.2H11L11.6 4.4M6.8 7V10.8M9.2 7V10.8" />
  </svg>
)

export const RefreshIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M13 6.5A5.2 5.2 0 0 0 3.6 5.2M3 9.5A5.2 5.2 0 0 0 12.4 10.8" />
    <path d="M10.6 6.6H13.2V4M5.4 9.4H2.8V12" />
  </svg>
)

export const SlidersIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M2.5 4.4H13.5M2.5 8H13.5M2.5 11.6H13.5" />
    <circle cx="5.6" cy="4.4" r="1.4" fill="var(--panel, #15161b)" />
    <circle cx="10.4" cy="8" r="1.4" fill="var(--panel, #15161b)" />
    <circle cx="6.8" cy="11.6" r="1.4" fill="var(--panel, #15161b)" />
  </svg>
)

export const BuildingIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <rect x="2.6" y="3" width="6.4" height="10.5" rx="0.8" />
    <path d="M9 6.2H13.4V13.5H9M5 5.4H6.6M5 7.8H6.6M5 10.2H6.6M10.8 8.4H11.8M10.8 10.8H11.8" />
  </svg>
)

export const GlobeIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <circle cx="8" cy="8" r="5.5" />
    <ellipse cx="8" cy="8" rx="2.5" ry="5.5" />
    <path d="M2.6 8H13.4" />
  </svg>
)

export const FileDocIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M3.6 2.4H9.4L12.4 5.4V13.6H3.6V2.4Z" />
    <path d="M9.4 2.4V5.4H12.4M5.6 8.2H10.4M5.6 10.6H8.8" />
  </svg>
)

export const GamepadIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M4.2 5.2H11.8C13 5.2 13.8 6.1 13.8 7.3L13.3 10.8C13.1 11.9 12.2 12.4 11.4 11.8L9.8 10.5H6.2L4.6 11.8C3.8 12.4 2.9 11.9 2.7 10.8L2.2 7.3C2.2 6.1 3 5.2 4.2 5.2Z" />
    <path d="M4.6 8H6.6M5.6 7V9" />
    <circle cx="10.2" cy="7.5" r="0.6" fill="currentColor" stroke="none" />
    <circle cx="11.4" cy="8.7" r="0.6" fill="currentColor" stroke="none" />
  </svg>
)

export const SunIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <circle cx="8" cy="8" r="2.7" />
    <path d="M8 2V3.4M8 12.6V14M2 8H3.4M12.6 8H14M3.8 3.8L4.8 4.8M11.2 11.2L12.2 12.2M12.2 3.8L11.2 4.8M4.8 11.2L3.8 12.2" />
  </svg>
)

export const RulerIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M2.6 10.4L10.4 2.6L13.4 5.6L5.6 13.4L2.6 10.4Z" />
    <path d="M5.4 7.6L6.6 8.8M7.6 5.4L8.8 6.6M9.6 3.4L10.6 4.4" />
  </svg>
)

export const LightbulbIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M5.6 10.2C4.6 9.4 4 8.2 4 6.8C4 4.5 5.8 2.8 8 2.8C10.2 2.8 12 4.5 12 6.8C12 8.2 11.4 9.4 10.4 10.2L10 11.6H6L5.6 10.2Z" />
    <path d="M6.4 13.4H9.6" />
  </svg>
)

export const GearIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <circle cx="8" cy="8" r="2.2" />
    <path d="M8 2.3V3.8M8 12.2V13.7M2.3 8H3.8M12.2 8H13.7M4 4L5 5M11 11L12 12M12 4L11 5M5 11L4 12" />
  </svg>
)

export const MapPinIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M8 13.6C8 13.6 12.2 9.8 12.2 6.6C12.2 4.3 10.3 2.4 8 2.4C5.7 2.4 3.8 4.3 3.8 6.6C3.8 9.8 8 13.6 8 13.6Z" />
    <circle cx="8" cy="6.6" r="1.5" />
  </svg>
)

export const FolderStackIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <rect x="2.4" y="3" width="11.2" height="10" rx="1.2" />
    <path d="M2.4 6.5H13.6M6 9.8H10" />
  </svg>
)

export const BotIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <rect x="3" y="4.8" width="10" height="7.8" rx="1.8" />
    <path d="M8 2.4V4.8M1.8 8.2H3M13 8.2H14.2M6.2 10.4H9.8" />
    <circle cx="6" cy="8" r="0.8" fill="currentColor" stroke="none" />
    <circle cx="10" cy="8" r="0.8" fill="currentColor" stroke="none" />
  </svg>
)

export const StopIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" fill="currentColor" className={className} style={inlineStyle(style)}>
    <rect x="3.8" y="3.8" width="8.4" height="8.4" rx="1.3" />
  </svg>
)

export const PaperclipIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M11.6 6.4L6.8 11.2C5.8 12.2 4.2 12.2 3.2 11.2C2.2 10.2 2.2 8.6 3.2 7.6L8.4 2.4C9.1 1.7 10.2 1.7 10.9 2.4C11.6 3.1 11.6 4.2 10.9 4.9L6.1 9.7C5.8 10 5.3 10 5 9.7C4.7 9.4 4.7 8.9 5 8.6L9.2 4.4" />
  </svg>
)

export const FitScreenIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M2.5 5.5V2.5H5.5M10.5 2.5H13.5V5.5M13.5 10.5V13.5H10.5M5.5 13.5H2.5V10.5" />
  </svg>
)

export const PlugIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M6 2.5V5.5M10 2.5V5.5M4.2 5.5H11.8V8C11.8 10 10.1 11.5 8 11.5C5.9 11.5 4.2 10 4.2 8V5.5ZM8 11.5V13.8" />
  </svg>
)

export const HandIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M6.2 8.2V3.6C6.2 3 7.2 3 7.2 3.6V7.5M7.2 7.5V2.8C7.2 2.2 8.4 2.2 8.4 2.8V7.5M8.4 7.5V3.4C8.4 2.8 9.6 2.8 9.6 3.4V7.8M9.6 7.8V4.6C9.6 4 10.8 4 10.8 4.6V9.8C10.8 12 9.4 13.5 7.4 13.5C5.4 13.5 4.2 12.2 3.8 10.2L3.2 7.8C3 7 4 6.6 4.6 7.4L6.2 9" />
  </svg>
)

export const CompassIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <circle cx="8" cy="8" r="5.5" />
    <path d="M10.4 5.6L9 9L5.6 10.4L7 7L10.4 5.6Z" />
  </svg>
)

export const ClipboardIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <rect x="3.2" y="3.4" width="9.6" height="10.4" rx="1.2" />
    <path d="M6 2.2H10V4.4H6V2.2ZM5.6 7.6H10.4M5.6 10.4H9" />
  </svg>
)

export const StarIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M8 2.2L9.7 5.8L13.6 6.3L10.8 9L11.5 12.9L8 11L4.5 12.9L5.2 9L2.4 6.3L6.3 5.8L8 2.2Z" />
  </svg>
)

export const ClockIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <circle cx="8" cy="8" r="5.5" />
    <path d="M8 4.8V8.2L10.4 9.6" />
  </svg>
)

export const LeafIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M3.2 12.8C3.6 7.4 6.6 3.6 12.8 3.2C12.4 9.4 8.6 12.4 3.2 12.8Z" />
    <path d="M3.2 12.8L9.6 6.4" />
  </svg>
)

export const GlassesIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <rect x="2" y="6" width="4.8" height="3.6" rx="1.2" />
    <rect x="9.2" y="6" width="4.8" height="3.6" rx="1.2" />
    <path d="M6.8 7.5H9.2" />
  </svg>
)

export const ShirtIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M5.6 3L2.4 5L3.8 7.8L5.2 7.2V13.2H10.8V7.2L12.2 7.8L13.6 5L10.4 3C9.6 4.2 6.4 4.2 5.6 3Z" />
  </svg>
)

export const SunsetIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M2 11.4H14M4.8 11.4A3.2 3.2 0 0 1 11.2 11.4M8 4V6M3.8 6.4L5 7.4M12.2 6.4L11 7.4" />
  </svg>
)

export const BroomIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M12.6 2.6L7.6 7.6M5.8 6.8L9.2 10.2L6.2 13.4L2.6 11.2L5.8 6.8Z" />
  </svg>
)

export const ExternalLinkIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M6.5 3.2H12.8V9.5M12.8 3.2L5.2 10.8M11 10.8V12.8H3.2V5H5.2" />
  </svg>
)

export const DiceIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <rect x="2.6" y="2.6" width="10.8" height="10.8" rx="1.8" />
    <circle cx="5.6" cy="5.6" r="0.8" fill="currentColor" stroke="none" />
    <circle cx="10.4" cy="5.6" r="0.8" fill="currentColor" stroke="none" />
    <circle cx="8" cy="8" r="0.8" fill="currentColor" stroke="none" />
    <circle cx="5.6" cy="10.4" r="0.8" fill="currentColor" stroke="none" />
    <circle cx="10.4" cy="10.4" r="0.8" fill="currentColor" stroke="none" />
  </svg>
)

export const CornerReturnIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M12.4 3.6V8.6H3.8M6.6 5.8L3.8 8.6L6.6 11.4" />
  </svg>
)

export const FlaskIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M6 2.6H10M6.8 2.6V6.2L3.2 12.2C2.9 12.8 3.3 13.4 4 13.4H12C12.7 13.4 13.1 12.8 12.8 12.2L9.2 6.2V2.6M5 9.8H11" />
  </svg>
)

export const WavesIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M2 6.5C3.5 5 5 5 6.5 6.5C8 8 9.5 8 11 6.5C12.2 5.3 13.2 5.2 14 6" />
    <path d="M2 10.5C3.5 9 5 9 6.5 10.5C8 12 9.5 12 11 10.5C12.2 9.3 13.2 9.2 14 10" />
  </svg>
)

export const FlagIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M3.6 13.6V2.6M3.6 3.2H12.4L10.6 6.2L12.4 9.2H3.6" />
  </svg>
)

export const ScaleIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M8 2.6V13.4M5 13.4H11M3.2 5.2H12.8" />
    <path d="M4.2 5.2L2.6 9H5.8L4.2 5.2ZM11.8 5.2L10.2 9H13.4L11.8 5.2Z" />
  </svg>
)

export const DnaIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M4.5 2.4C4.5 6.2 11.5 6.8 11.5 13.6M11.5 2.4C11.5 6.2 4.5 6.8 4.5 13.6" />
    <path d="M5.4 4.8H10.6M5.8 8H10.2M5.4 11.2H10.6" />
  </svg>
)

export const BellIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M8 2.2C5.8 2.2 4.2 3.9 4.2 6.2V9.6L2.8 11.4H13.2L11.8 9.6V6.2C11.8 3.9 10.2 2.2 8 2.2Z" />
    <path d="M6.6 11.8C6.9 12.8 7.4 13.4 8 13.4C8.6 13.4 9.1 12.8 9.4 11.8" />
  </svg>
)

export const LayersIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M8 2.4L13.6 5.4L8 8.4L2.4 5.4L8 2.4Z" />
    <path d="M2.4 8.2L8 11.2L13.6 8.2M2.4 10.8L8 13.8L13.6 10.8" />
  </svg>
)

export const MoonIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M12.6 9.8A5.2 5.2 0 0 1 6.2 3.4A5.4 5.4 0 1 0 12.6 9.8Z" />
  </svg>
)

export const SkipStartIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M3.4 3.4V12.6" />
    <path d="M12.6 3.8L6.2 8L12.6 12.2V3.8Z" fill="currentColor" />
  </svg>
)

export const SkipEndIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M3.4 3.8L9.8 8L3.4 12.2V3.8Z" fill="currentColor" />
    <path d="M12.6 3.4V12.6" />
  </svg>
)

export const StepPrevIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M4.2 3.8V12.2" />
    <path d="M11.6 3.8L6.8 8L11.6 12.2" />
  </svg>
)

export const StepNextIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M4.4 3.8L9.2 8L4.4 12.2" />
    <path d="M11.8 3.8V12.2" />
  </svg>
)

export const VolumeIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M2.4 6.2H5.1L8.6 3.4V12.6L5.1 9.8H2.4V6.2Z" />
    <path d="M10.9 5.9C11.9 6.9 11.9 9.1 10.9 10.1" />
    <path d="M12.6 4.2C14.3 5.9 14.3 10.1 12.6 11.8" />
  </svg>
)

export const VolumeMuteIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M2.4 6.2H5.1L8.6 3.4V12.6L5.1 9.8H2.4V6.2Z" />
    <path d="M10.9 6.1L14.1 9.9M14.1 6.1L10.9 9.9" />
  </svg>
)

export const GridIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <rect x="2.4" y="2.4" width="11.2" height="11.2" rx="1.2" />
    <path d="M6.1 2.4V13.6M9.9 2.4V13.6M2.4 6.1H13.6M2.4 9.9H13.6" />
  </svg>
)

export const CursorIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M3.2 2.2L12.6 7.8L8.4 8.9L6.7 13.2L3.2 2.2Z" />
    <path d="M8.5 9L12.2 12.7" />
  </svg>
)

export const AlignLeftIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M2.6 2.2V13.8" />
    <rect x="4.8" y="3.5" width="8.6" height="3.2" rx="0.9" />
    <rect x="4.8" y="9.1" width="5.4" height="3.2" rx="0.9" />
  </svg>
)

export const AlignTopIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M2.2 2.6H13.8" />
    <rect x="3.5" y="4.8" width="3.2" height="8.6" rx="0.9" />
    <rect x="9.1" y="4.8" width="3.2" height="5.4" rx="0.9" />
  </svg>
)

export const AlignCenterYIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M1.8 8H3.4M6.8 8H9.2M12.6 8H14.2" />
    <rect x="3.5" y="3.2" width="3.2" height="9.6" rx="0.9" />
    <rect x="9.3" y="4.9" width="3.2" height="6.2" rx="0.9" />
  </svg>
)

export const DistributeXIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M2.4 2.4V13.6M13.6 2.4V13.6" />
    <rect x="5.9" y="4" width="4.2" height="8" rx="0.9" />
  </svg>
)

export const GitBranchIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <circle cx="4.4" cy="3.6" r="1.5" />
    <circle cx="4.4" cy="12.4" r="1.5" />
    <circle cx="11.6" cy="5.4" r="1.5" />
    <path d="M4.4 5.1V10.9" />
    <path d="M11.6 6.9C11.6 9.6 7.8 9.6 4.4 10.9" />
  </svg>
)

export const CopyIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <rect x="5.6" y="5.6" width="7.8" height="7.8" rx="1.3" />
    <path d="M10.4 5.6V3.7C10.4 3 9.9 2.6 9.2 2.6H3.7C3 2.6 2.6 3 2.6 3.7V9.2C2.6 9.9 3 10.4 3.7 10.4H5.6" />
  </svg>
)

export const AtIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <circle cx="8" cy="8" r="2.4" />
    <path d="M10.4 6.2V9.3C10.4 10.1 11 10.6 11.7 10.6C12.7 10.6 13.4 9.6 13.4 8C13.4 4.9 11 2.6 8 2.6C4.9 2.6 2.6 5 2.6 8C2.6 11.1 5 13.4 8 13.4C9.4 13.4 10.6 13 11.5 12.2" />
  </svg>
)

export const ExpandIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M9.6 2.6H13.4V6.4M13.4 2.6L9 7" />
    <path d="M6.4 13.4H2.6V9.6M2.6 13.4L7 9" />
  </svg>
)

export const PanelRightIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <rect x="2.2" y="2.8" width="11.6" height="10.4" rx="1.4" />
    <path d="M9.8 2.8V13.2" />
  </svg>
)

export const UndoIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M5.6 3.5L2.4 6.7L5.6 9.9" />
    <path d="M2.8 6.7H9.6C11.8 6.7 13.4 8.2 13.4 10.2C13.4 11.7 12.6 12.8 11.2 13.4" />
  </svg>
)

export const RedoIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M10.4 3.5L13.6 6.7L10.4 9.9" />
    <path d="M13.2 6.7H6.4C4.2 6.7 2.6 8.2 2.6 10.2C2.6 11.7 3.4 12.8 4.8 13.4" />
  </svg>
)

export const CheckIcon: React.FC<IconProps> = ({ size = 14, className, style }) => (
  <svg width={size} height={size} viewBox="0 0 16 16" className={className} style={inlineStyle(style)} {...common}>
    <path d="M3 8.4L6.3 11.7L13 4.6" />
  </svg>
)

export type StudioIconName =
  | 'home'
  | 'book'
  | 'clapper'
  | 'film'
  | 'video'
  | 'camera'
  | 'palette'
  | 'brush'
  | 'image'
  | 'landscape'
  | 'search'
  | 'zoom'
  | 'bolt'
  | 'spark'
  | 'rocket'
  | 'cube'
  | 'brick'
  | 'mask'
  | 'puzzle'
  | 'eye'
  | 'link'
  | 'hourglass'
  | 'mic'
  | 'motion'
  | 'edit'
  | 'message'
  | 'graph'
  | 'package'
  | 'user'
  | 'save'
  | 'shield'
  | 'alert'
  | 'gem'
  | 'music'
  | 'plus'
  | 'pin'
  | 'trash'
  | 'refresh'
  | 'scissors'
  | 'sliders'
  | 'building'
  | 'globe'
  | 'doc'
  | 'gamepad'
  | 'sun'
  | 'moon'
  | 'ruler'
  | 'bulb'
  | 'gear'
  | 'mapPin'
  | 'folder'
  | 'folderStack'
  | 'bot'
  | 'play'
  | 'pause'
  | 'stop'
  | 'paperclip'
  | 'fit'
  | 'plug'
  | 'hand'
  | 'compass'
  | 'clipboard'
  | 'star'
  | 'clock'
  | 'leaf'
  | 'glasses'
  | 'shirt'
  | 'sunset'
  | 'broom'
  | 'external'
  | 'dice'
  | 'return'
  | 'flask'
  | 'waves'
  | 'flag'
  | 'scale'
  | 'dna'
  | 'bell'
  | 'layers'
  | 'skipStart'
  | 'skipEnd'
  | 'stepPrev'
  | 'stepNext'
  | 'volume'
  | 'volumeMute'
  | 'grid'
  | 'cursor'
  | 'alignLeft'
  | 'alignTop'
  | 'alignCenterY'
  | 'distributeX'
  | 'gitBranch'
  | 'copy'
  | 'at'
  | 'expand'
  | 'panelRight'
  | 'undo'
  | 'redo'
  | 'check'

const STUDIO_ICON_MAP: Record<StudioIconName, React.FC<IconProps>> = {
  home: HomeIcon,
  book: BookOpenIcon,
  clapper: ClapperboardIcon,
  film: FilmStripIcon,
  video: VideoCamIcon,
  camera: CameraIcon,
  palette: PaletteIcon,
  brush: BrushIcon,
  image: ImageIcon,
  landscape: LandscapeIcon,
  search: SearchIcon,
  zoom: ZoomInIcon,
  bolt: BoltIcon,
  spark: SparkIcon,
  rocket: RocketIcon,
  cube: CubeIcon,
  brick: BrickIcon,
  mask: MaskIcon,
  puzzle: PuzzleIcon,
  eye: EyeIcon,
  link: LinkIcon,
  hourglass: HourglassIcon,
  mic: MicIcon,
  motion: MotionIcon,
  edit: FileEditIcon,
  message: MessageIcon,
  graph: GraphIcon,
  package: PackageIcon,
  user: UserIcon,
  save: SaveIcon,
  shield: ShieldIcon,
  alert: AlertTriangleIcon,
  gem: GemIcon,
  music: MusicNoteIcon,
  plus: PlusIcon,
  pin: PinIcon,
  trash: TrashIcon,
  refresh: RefreshIcon,
  scissors: BladeIcon,
  sliders: SlidersIcon,
  building: BuildingIcon,
  globe: GlobeIcon,
  doc: FileDocIcon,
  gamepad: GamepadIcon,
  sun: SunIcon,
  moon: MoonIcon,
  ruler: RulerIcon,
  bulb: LightbulbIcon,
  gear: GearIcon,
  mapPin: MapPinIcon,
  folder: FolderOpenIcon,
  folderStack: FolderStackIcon,
  bot: BotIcon,
  play: PlayIcon,
  pause: PauseIcon,
  stop: StopIcon,
  paperclip: PaperclipIcon,
  fit: FitScreenIcon,
  plug: PlugIcon,
  hand: HandIcon,
  compass: CompassIcon,
  clipboard: ClipboardIcon,
  star: StarIcon,
  clock: ClockIcon,
  leaf: LeafIcon,
  glasses: GlassesIcon,
  shirt: ShirtIcon,
  sunset: SunsetIcon,
  broom: BroomIcon,
  external: ExternalLinkIcon,
  dice: DiceIcon,
  return: CornerReturnIcon,
  flask: FlaskIcon,
  waves: WavesIcon,
  flag: FlagIcon,
  scale: ScaleIcon,
  dna: DnaIcon,
  bell: BellIcon,
  layers: LayersIcon,
  skipStart: SkipStartIcon,
  skipEnd: SkipEndIcon,
  stepPrev: StepPrevIcon,
  stepNext: StepNextIcon,
  volume: VolumeIcon,
  volumeMute: VolumeMuteIcon,
  grid: GridIcon,
  cursor: CursorIcon,
  alignLeft: AlignLeftIcon,
  alignTop: AlignTopIcon,
  alignCenterY: AlignCenterYIcon,
  distributeX: DistributeXIcon,
  gitBranch: GitBranchIcon,
  copy: CopyIcon,
  at: AtIcon,
  expand: ExpandIcon,
  panelRight: PanelRightIcon,
  undo: UndoIcon,
  redo: RedoIcon,
  check: CheckIcon
}

export const StudioIcon: React.FC<IconProps & { name: StudioIconName }> = ({ name, size = 13, className, style }) => {
  const Comp = STUDIO_ICON_MAP[name]
  return <Comp size={size} className={className} style={style} />
}
