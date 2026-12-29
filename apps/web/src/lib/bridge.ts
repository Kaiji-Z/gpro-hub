import { invoke } from '@tauri-apps/api/core';

declare global {
  interface Window {
    __TAURI_INTERNALS__?: unknown;
  }
}

export function isTauriDesktop(): boolean {
  return typeof window !== 'undefined' && '__TAURI_INTERNALS__' in window;
}

/**
 * Only macOS uses the overlay titlebar (`titleBarStyle: "Overlay"`), so only there does the
 * header need the traffic-light gutter and a drag region. Windows and Linux keep the native
 * titlebar and must not reserve that space.
 */
export function hasOverlayTitlebar(): boolean {
  if (!isTauriDesktop() || typeof navigator === 'undefined') return false;
  return /Mac|iPhone|iPad/i.test(navigator.platform ?? '') || /Macintosh/i.test(navigator.userAgent);
}

export async function resolveApiBaseUrl(): Promise<string> {
  if (isTauriDesktop()) {
    const url = await invoke<string>('get_api_base_url');
    return url.replace(/\/+$/, '');
  }
  return '';
}

export async function openExternal(url: string): Promise<void> {
  if (isTauriDesktop()) {
    await invoke('open_external_url', { url });
    return;
  }
  window.open(url, '_blank', 'noopener,noreferrer');
}

export async function openLocalFolder(path?: string): Promise<string> {
  if (isTauriDesktop()) {
    return invoke<string>('open_local_folder', { path: path ?? null });
  }
  const fallback = path || '~/.gpro-hub/flow-hotfolder';
  try {
    await navigator.clipboard.writeText(fallback);
  } catch {
    // Clipboard may be unavailable in non-secure contexts.
  }
  return fallback;
}

export async function getAppMeta(): Promise<{ name: string; version: string; runtime: 'desktop' | 'web' }> {
  if (isTauriDesktop()) {
    const meta = await invoke<{ name: string; version: string }>('get_app_meta');
    return { ...meta, runtime: 'desktop' };
  }
  return { name: 'gpro-hub', version: '0.1.5', runtime: 'web' };
}
