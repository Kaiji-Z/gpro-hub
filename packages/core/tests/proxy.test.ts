import { describe, expect, it } from 'vitest';
import { SCOPE_PRESETS } from '../src/auth/oauth.js';
import {
  detectSystemProxy,
  ensureLocalNoProxy,
  initProxySupport,
  parseScutilProxyOutput,
  sanitizeProxyUrl,
} from '../src/net/proxy.js';

describe('system proxy detection & OAuth scopes', () => {
  it('parses macOS scutil --proxy output for HTTPS, HTTP fallback, and disabled states', () => {
    const bothEnabled = `
<dictionary> {
  HTTPEnable : 1
  HTTPPort : 7891
  HTTPProxy : 127.0.0.1
  HTTPSEnable : 1
  HTTPSPort : 7890
  HTTPSProxy : 127.0.0.1
}`;
    expect(parseScutilProxyOutput(bothEnabled)).toBe('http://127.0.0.1:7890');

    const httpOnly = `
<dictionary> {
  HTTPEnable : 1
  HTTPPort : 8080
  HTTPProxy : 127.0.0.1
  HTTPSEnable : 0
}`;
    expect(parseScutilProxyOutput(httpOnly)).toBe('http://127.0.0.1:8080');

    const disabled = `
<dictionary> {
  HTTPEnable : 0
  HTTPSEnable : 0
}`;
    expect(parseScutilProxyOutput(disabled)).toBeNull();
  });

  it('respects proxy priority: config > env > macos-system > none', () => {
    const scutil = () => 'HTTPSEnable : 1\nHTTPSProxy : 127.0.0.1\nHTTPSPort : 7890\n';

    const fromConfig = detectSystemProxy({
      configProxyUrl: 'http://10.0.0.2:8888',
      env: { HTTPS_PROXY: 'http://127.0.0.1:9999' },
      platform: 'darwin',
      scutilRunner: scutil,
    });
    expect(fromConfig).toMatchObject({ active: true, url: 'http://10.0.0.2:8888', source: 'config' });

    const fromEnv = detectSystemProxy({
      env: { GPRO_HUB_PROXY: 'http://127.0.0.1:9999' },
      platform: 'darwin',
      scutilRunner: scutil,
    });
    expect(fromEnv).toMatchObject({ active: true, url: 'http://127.0.0.1:9999', source: 'env' });

    const fromMac = detectSystemProxy({
      env: {},
      platform: 'darwin',
      scutilRunner: scutil,
    });
    expect(fromMac).toMatchObject({ active: true, url: 'http://127.0.0.1:7890', source: 'macos-system' });

    const none = detectSystemProxy({
      env: {},
      platform: 'linux',
      scutilRunner: scutil,
    });
    expect(none).toMatchObject({ active: false, url: null, source: 'none' });
  });

  it('always keeps localhost/127.0.0.1/::1 in NO_PROXY and strips credentials', () => {
    expect(ensureLocalNoProxy('internal.corp,localhost')).toBe('internal.corp,localhost,127.0.0.1,::1');
    expect(sanitizeProxyUrl('http://user:secretpass@127.0.0.1:7890/')).toBe('http://127.0.0.1:7890');
  });

  it('includes Gemini Notebook and cloud-platform scopes in all and notebook presets', () => {
    expect(SCOPE_PRESETS.notebook).toContain('https://www.googleapis.com/auth/notebook');
    expect(SCOPE_PRESETS.notebook).toContain('https://www.googleapis.com/auth/cloud-platform');
    expect(SCOPE_PRESETS.all).toContain('https://www.googleapis.com/auth/notebook');
    expect(SCOPE_PRESETS.all).toContain('https://www.googleapis.com/auth/cloud-platform');
  });

  it('preserves initial detected proxy.source across repeat initProxySupport calls', () => {
    const prevHttps = process.env.HTTPS_PROXY;
    const prevHttp = process.env.HTTP_PROXY;
    const prevGpro = process.env.GPRO_HUB_PROXY;
    delete process.env.HTTPS_PROXY;
    delete process.env.HTTP_PROXY;
    delete process.env.GPRO_HUB_PROXY;
    try {
      const first = initProxySupport();
      const second = initProxySupport();
      expect(second.source).toBe(first.source);
      if (process.platform === 'darwin' && first.active) {
        expect(first.source).toBe('macos-system');
        expect(second.source).toBe('macos-system');
      }
    } finally {
      if (prevHttps === undefined) delete process.env.HTTPS_PROXY;
      else process.env.HTTPS_PROXY = prevHttps;
      if (prevHttp === undefined) delete process.env.HTTP_PROXY;
      else process.env.HTTP_PROXY = prevHttp;
      if (prevGpro === undefined) delete process.env.GPRO_HUB_PROXY;
      else process.env.GPRO_HUB_PROXY = prevGpro;
    }
  });
});
