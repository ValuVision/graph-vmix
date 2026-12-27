// Zamienia szablon ({{pole}}, sc-if, sc-for) na funkcję rysującą dla Preact.
import { parseDocument } from 'htmlparser2';
const J = JSON.stringify;
export function kompiluj(html) {
  const doc = parseDocument(html, { lowerCaseTags: false, lowerCaseAttributeNames: false, recognizeSelfClosing: true, decodeEntities: true });
  const sc = (p, z) => { p = p.trim(); if (p === 'true' || p === 'false') return p; const [a, ...r] = p.split('.'); return (z.has(a) ? '_' + a : 'v.' + a) + r.map((x) => '?.' + x).join(''); };
  const mix = (s, z) => { const m = /^\{\{([^}]*)\}\}$/.exec(s); if (m) return sc(m[1], z); if (!s.includes('{{')) return J(s); return '`' + s.replace(/[`\\$]/g, '\\$&').replace(/\{\{([^}]*)\}\}/g, (_, p) => '${' + sc(p, z) + '}') + '`'; };
  const dzieci = (n, z) => n.children.map((c) => wez(c, z)).filter(Boolean);
  function wez(n, z) {
    if (n.type === 'text') {
      if (!n.data.trim()) return /\n/.test(n.data) || !n.data ? '' : J(' ');
      const t = n.data.replace(/\s+/g, ' '), cz = t.split(/(\{\{[^}]*\}\})/).filter(Boolean);
      return cz.map((x) => mix(x, z)).join(', ');
    }
    if (n.type !== 'tag' && n.type !== 'script' && n.type !== 'style') return '';
    const a = n.attribs;
    if (n.name === 'sc-if') return `(${mix(a.value, z)}) ? [${dzieci(n, z).join(', ')}] : null`;
    if (n.name === 'sc-for') { const y = new Set(z).add(a.as); return `(${mix(a.list, z)} || []).map((_${a.as}, _i) => h(Fragment, { key: _${a.as}.key ?? _i }, ${dzieci(n, y).join(', ')}))`; }
    const komp = n.name === 'dc-import', p = [];
    for (let [k, w] of Object.entries(a)) {
      if (k.startsWith('hint-') || (komp && k === 'name')) continue;
      if (komp) k = k.replace(/-(\w)/g, (_, c) => c.toUpperCase());
      if (k === 'onChange' && n.name === 'input' && a.type !== 'file' && a.type !== 'checkbox') k = 'onInput';
      p.push(`${/^[a-zA-Z]+$/.test(k) ? k : J(k)}: ${w === '' ? 'true' : mix(w, z)}`);
    }
    // onZatwierdz: dopiero po Enter albo wyjściu z pola, patrz src/Pole.js
    const d = dzieci(n, z);
    return `h(${komp ? a.name : a.onZatwierdz ? 'Pole' : J(n.name)}, { ${p.join(', ')} }${d.length ? ', ' + d.join(',\n  ') : ''})`;
  }
  return `(v) => [\n  ${dzieci(doc, new Set()).join(',\n  ')}\n]`;
}
