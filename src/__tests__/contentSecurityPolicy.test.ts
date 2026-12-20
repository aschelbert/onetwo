/**
 * The Content Security Policy in vercel.json forbids inline scripts and
 * inline event handlers, so an HTML-injection bug cannot run code. A page
 * that ships with either would silently lose that script in production,
 * so every HTML file that ships is checked here.
 */
import vercelJson from '../../vercel.json?raw';

const named = (files: Record<string, string>) =>
  Object.entries(files).map(([file, text]) => [file.replace('../../', ''), text] as [string, string]);

const pages = named({
  ...import.meta.glob<string>('../../*.html', { query: '?raw', import: 'default', eager: true }),
  ...import.meta.glob<string>('../../public/**/*.html', { query: '?raw', import: 'default', eager: true }),
});

// Scripts written into the page by JavaScript are bound by the same policy.
const scripts = named(import.meta.glob<string>('../../public/js/*.js', { query: '?raw', import: 'default', eager: true }));

const policy: string = JSON.parse(vercelJson)
  .headers.flatMap((rule: { headers: { key: string; value: string }[] }) => rule.headers)
  .find((h: { key: string }) => h.key === 'Content-Security-Policy').value;

const directive = (name: string) =>
  policy.split(';').map((d) => d.trim()).find((d) => d.split(/\s+/)[0] === name) ?? '';

describe('Content Security Policy', () => {
  it('does not allow inline or evaluated scripts', () => {
    expect(directive('script-src')).not.toBe('');
    expect(directive('script-src')).not.toContain("'unsafe-inline'");
    expect(directive('script-src')).not.toContain("'unsafe-eval'");
    expect(directive('script-src-attr')).toBe("script-src-attr 'none'");
  });

  it('locks down plugins, <base>, form targets and framing', () => {
    expect(directive('object-src')).toBe("object-src 'none'");
    expect(directive('base-uri')).toBe("base-uri 'self'");
    expect(directive('form-action')).toBe("form-action 'self'");
    expect(directive('frame-ancestors')).toBe("frame-ancestors 'none'");
  });

  it('checks every page that ships', () => {
    expect(pages.map(([name]) => name)).toEqual(expect.arrayContaining(['index.html', 'app.html', 'public/privacy.html']));
    expect(scripts.length).toBeGreaterThan(0);
  });

  it.each(pages)('%s has no inline script', (_name, html) => {
    for (const [, attrs, body] of html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)) {
      const isData = /type="application\/(ld\+)?json"/i.test(attrs);
      if (!isData && !/\bsrc=/.test(attrs)) {
        throw new Error(`inline <script> (move it to a file in public/js/): ${body.trim().slice(0, 80)}`);
      }
    }
  });

  it.each([...pages, ...scripts])('%s has no inline event handler', (_name, text) => {
    const handler = text.match(/<[a-z][^<>]*\son[a-z]+\s*=\s*["'][^<>]*>/i);
    expect(handler?.[0].slice(0, 120)).toBeUndefined();
    expect(text).not.toMatch(/href\s*=\s*["']\s*javascript:/i);
  });
});
