import { useEffect, useMemo } from 'react';
import { ExternalLink } from 'lucide-react';
import { AdSettings } from '../types/media';
import { extractSafeScriptUrl, isSafeHttpUrl } from '../utils/storage';

interface AdSlotProps {
  code?: string;
  height?: number;
  className?: string;
  title?: string;
}

/**
 * Renders Adsterra banner/native ad snippets inside an isolated sandboxed iframe
 * (without allow-same-origin) so ad scripts execute properly in React without access
 * to host app storage, DOM, or admin controls.
 */
export function AdSlot({ code, height = 100, className = '', title = 'Advertisement' }: AdSlotProps) {
  const cleanCode = code?.trim() ?? '';

  const srcDoc = useMemo(() => {
    if (!cleanCode) return '';
    return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="utf-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1" />
    <style>
      html, body {
        margin: 0;
        padding: 0;
        width: 100%;
        min-height: 100%;
        background: transparent;
        display: flex;
        align-items: center;
        justify-content: center;
        overflow: hidden;
      }
      img, iframe {
        max-width: 100%;
      }
    </style>
  </head>
  <body>
    ${cleanCode}
  </body>
</html>`;
  }, [cleanCode]);

  if (!cleanCode) return null;

  return (
    <div className={`w-full flex flex-col items-center ${className}`}>
      <span className="text-[10px] uppercase tracking-wider text-slate-400 mb-1 select-none">
        Advertisement
      </span>
      <div className="w-full flex justify-center overflow-hidden rounded-lg bg-slate-50 border border-slate-200/80 py-1.5 px-2">
        <iframe
          title={title}
          srcDoc={srcDoc}
          sandbox="allow-scripts allow-popups allow-popups-to-escape-sandbox allow-forms"
          scrolling="no"
          loading="lazy"
          className="w-full border-0 bg-transparent"
          style={{ height: `${height}px` }}
        />
      </div>
    </div>
  );
}

interface DirectLinkButtonProps {
  url?: string;
  label?: string;
  className?: string;
}

export function DirectLinkBanner({ url, label, className = '' }: DirectLinkButtonProps) {
  if (!isSafeHttpUrl(url)) return null;
  const href = url!.trim();
  const text = label?.trim() || 'Direct Sponsor Link';

  return (
    <div className={`w-full flex justify-center ${className}`}>
      <a
        href={href}
        target="_blank"
        rel="noopener noreferrer sponsored"
        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-gradient-to-r from-[#FF6B00] to-[#E61E1E] hover:opacity-95 text-white text-sm font-bold shadow-sm transition-opacity"
      >
        <span>{text}</span>
        <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
      </a>
    </div>
  );
}

/**
 * Safely injects verified https:// external Adsterra scripts (e.g. Social Bar / Popunder)
 * strictly on user-facing views (never inside Admin Panel).
 */
export function useGlobalAdScripts(ads: AdSettings | undefined, disabled: boolean) {
  const socialUrl = !disabled && ads?.enabled ? extractSafeScriptUrl(ads.socialBarScriptUrl) : '';
  const popunderUrl = !disabled && ads?.enabled ? extractSafeScriptUrl(ads.popunderScriptUrl) : '';

  useEffect(() => {
    const injected: HTMLScriptElement[] = [];

    const addScript = (src: string, id: string) => {
      if (!src) return;
      const existing = document.getElementById(id);
      if (existing) existing.remove();
      const script = document.createElement('script');
      script.id = id;
      script.type = 'text/javascript';
      script.src = src;
      script.async = true;
      script.referrerPolicy = 'no-referrer-when-downgrade';
      document.body.appendChild(script);
      injected.push(script);
    };

    addScript(socialUrl, 'tvboss24-ad-socialbar');
    addScript(popunderUrl, 'tvboss24-ad-popunder');

    return () => {
      injected.forEach((s) => s.remove());
    };
  }, [socialUrl, popunderUrl]);
}
