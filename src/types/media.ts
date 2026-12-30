export type GlowColor = 'blue' | 'red';

export type InfoPageId = 'about' | 'dmca' | 'privacy' | 'contact' | 'telegram' | null;

export interface CategoryPill {
  id: string;
  label: string;
  isAdult?: boolean;
}

export interface MediaServer {
  id: string;
  name: string;
  label: string;
  quality: string;
  speedNote: string;
  url?: string;
}

export interface DownloadOption {
  id: string;
  label: string;
  resolution: string;
  format: string;
  size: string;
  url?: string;
}

export interface DownloadLinkItem {
  id: string;
  label: string;
  url?: string;
}

export interface DownloadGroup {
  id: string;
  title: string;
  links: DownloadLinkItem[];
}

export interface EpisodeEntry {
  number: number;
  title: string;
  date: string;
  duration: string;
  durationSec: number;
  url?: string;
}

export interface PosterGraphic {
  variant:
    | 'sony-aath'
    | 'enterr10'
    | 'zee-bangla'
    | 'star-jalsha'
    | 'colors-bangla'
    | 'cartoon-pack'
    | 'cartoon-monthly'
    | 'weekly-pack'
    | 'wwe-night'
    | 'khelo-badge'
    | 'sultan-badge'
    | 'dadagiri-badge'
    | 'plain';
  bgFrom: string;
  bgTo: string;
  accent: string;
  badgeText?: string;
}

export interface PosterItem {
  id: string;
  slug: string;
  title: string;
  shortTitle: string;
  categoryIds: string[];
  channelName: string;
  date: string;
  quality: string;
  fileType: 'Zip' | '1Click' | 'HD';
  glow: GlowColor;
  isNew?: boolean;
  isAdult?: boolean;
  isCustom?: boolean;
  isPinned?: boolean;
  image?: string;
  thumbnail?: string;
  graphic?: PosterGraphic;
  duration: string;
  durationSec: number;
  views: number;
  synopsis: string;
  episodes: EpisodeEntry[];
  screenshotImage?: string;
  mediaFileName?: string;
  mediaFileSize?: string;
  mediaResolution?: string;
  downloadGroups?: DownloadGroup[];
  customServers?: MediaServer[];
  customDownloads?: DownloadOption[];
  updatedAt?: number;
}

export interface AdSettings {
  enabled: boolean;
  topBannerCode: string;
  midGridBannerCode: string;
  detailBannerCode: string;
  nativeBannerCode: string;
  socialBarScriptUrl: string;
  popunderScriptUrl: string;
  directLinkUrl: string;
  directLinkLabel: string;
  preRollEnabled?: boolean;
  preRollSkipSec?: number;
  preRollRepeatMinutes?: number;
  preRollAdCode?: string;
  preRollVideoUrl?: string;
  preRollClickUrl?: string;
  preRollCtaLabel?: string;
}

export interface SiteSettings {
  primaryPhone: string;
  emergencyPhone: string;
  secondaryPhone?: string;
  monthlyPrice: string;
  paymentMethods: string;
  telegramHandle: string;
  telegramUrl: string;
  noticeHeadline?: string;
  customNoticeText: string;
  ads?: AdSettings;
}

export interface VisitorStats {
  onlineNow: number;
  todayVisits: number;
  totalVisits: number;
  daily: Record<string, number>;
  source: 'firebase' | 'local';
}
