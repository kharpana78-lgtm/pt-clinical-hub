// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import {
  NOTE_LIMITS,
  escapeHtml,
  sanitizeNoteHtml,
  sanitizePlainText,
} from '../../src/security/sanitize';

const clean = (dirty: string, opts = {}) => sanitizeNoteHtml(dirty, opts);

describe('sanitizeNoteHtml: script execution', () => {
  it('removes script tags and their content', () => {
    const out = clean('<p>hello</p><script>alert(1)</script>');
    expect(out).toBe('<p>hello</p>');
    expect(out).not.toMatch(/script/i);
  });

  it('removes inline event handlers on every element', () => {
    const out = clean('<img src="https://x.test/a.png" onerror="alert(1)"><p onclick="alert(2)">x</p>');
    expect(out).not.toMatch(/onerror/i);
    expect(out).not.toMatch(/onclick/i);
  });

  it('removes javascript: and data:text/html links', () => {
    expect(clean('<a href="javascript:alert(1)">x</a>')).not.toMatch(/javascript:/i);
    expect(clean('<a href="JaVaScRiPt:alert(1)">x</a>')).not.toMatch(/javascript/i);
    expect(clean('<a href="data:text/html;base64,PHNjcmlwdD4=">x</a>')).not.toMatch(/data:/i);
    expect(clean('<a href="vbscript:msgbox(1)">x</a>')).not.toMatch(/vbscript/i);
  });

  it('removes iframes, objects, embeds, forms and SVG/MathML payloads', () => {
    for (const payload of [
      '<iframe src="https://evil.test"></iframe>',
      '<object data="x"></object>',
      '<embed src="x">',
      '<form action="https://evil.test"><input name="a"></form>',
      '<svg onload="alert(1)"><circle /></svg>',
      '<math><mtext><script>alert(1)</script></mtext></math>',
    ]) {
      const out = clean(payload);
      expect(out, payload).not.toMatch(/iframe|object|embed|<form|<svg|<math|<input|onload/i);
    }
  });

  it('survives a mutation-XSS style nesting attempt', () => {
    const out = clean('<math><mtext><table><mglyph><style><img src=x onerror=alert(1)>');
    expect(out).not.toMatch(/onerror|mglyph|<style/i);
  });

  it('strips style attributes and srcset', () => {
    const out = clean('<p style="background:url(javascript:alert(1))">x</p><img src="https://x.test/a.png" srcset="a 2x">');
    expect(out).not.toMatch(/style=/i);
    expect(out).not.toMatch(/srcset/i);
  });
});

describe('sanitizeNoteHtml: keeps legitimate formatting', () => {
  it('preserves the note subset', () => {
    const html = '<h2>Shoulder</h2><p><strong>Hawkins-Kennedy</strong> <em>positive</em></p><ul><li>pain</li></ul><table><tbody><tr><td>1</td></tr></tbody></table>';
    const out = clean(html);
    expect(out).toContain('<h2>Shoulder</h2>');
    expect(out).toContain('<strong>Hawkins-Kennedy</strong>');
    expect(out).toContain('<ul><li>pain</li></ul>');
    expect(out).toContain('<td>1</td>');
  });

  it('forces rel=noopener noreferrer on new-tab links', () => {
    const out = clean('<a href="https://pubmed.ncbi.nlm.nih.gov/1" target="_blank">ref</a>');
    expect(out).toContain('rel="noopener noreferrer nofollow"');
  });

  it('adds rel=nofollow to same-tab links', () => {
    const out = clean('<a href="https://example.test">ref</a>');
    expect(out).toContain('rel="nofollow"');
  });

  it('keeps https images and drops non-https ones', () => {
    expect(clean('<img src="https://x.test/a.png" alt="a">')).toContain('src="https://x.test/a.png"');
    expect(clean('<img src="http://x.test/a.png">')).not.toContain('src=');
    expect(clean('<img src="data:image/png;base64,AAAA">')).not.toContain('src=');
  });

  it('allows data images only when the caller opts in', () => {
    const out = clean('<img src="data:image/png;base64,iVBORw0KGgo=">', { allowDataImages: true });
    expect(out).toContain('data:image/png');
  });

  it('caps the stored size', () => {
    const out = clean(`<p>${'a'.repeat(NOTE_LIMITS.maxHtmlChars + 500)}</p>`);
    expect(out.length).toBeLessThanOrEqual(NOTE_LIMITS.maxHtmlChars);
  });
});

describe('sanitizePlainText (titles, tags, reflected values)', () => {
  it('strips markup instead of escaping it', () => {
    expect(sanitizePlainText('<b>Knee</b> OA')).toBe('Knee OA');
    expect(sanitizePlainText('<img src=x onerror=alert(1)>title')).toBe('title');
  });

  it('removes control characters and collapses whitespace', () => {
    const out = sanitizePlainText('a\u0000b\u0007  c\nd');
    expect(out).not.toMatch(/[\u0000-\u001F\u007F]/);
    // NUL and BEL are dropped by the HTML parser itself; newlines and runs become one space.
    expect(out).toBe('ab c d');
    expect(sanitizePlainText('line one\nline two')).toBe('line one line two');
  });

  it('caps the length', () => {
    expect(sanitizePlainText('x'.repeat(500)).length).toBe(NOTE_LIMITS.maxTitleChars);
  });
});

describe('escapeHtml', () => {
  it('escapes the five HTML-significant characters', () => {
    expect(escapeHtml(`<a href="x">'&'</a>`)).toBe('&lt;a href=&quot;x&quot;&gt;&#39;&amp;&#39;&lt;/a&gt;');
  });
});
