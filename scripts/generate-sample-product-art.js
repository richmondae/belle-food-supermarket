// Generate the consistent illustrated product pack shots used by the sample catalog.
const fs = require('fs');
const path = require('path');

const products = [
  ['local-rice-5kg', 'Local rice 5kg', '#c62626', 'rice'],
  ['spaghetti-500g', 'Spaghetti 500g', '#e6a22a', 'pasta'],
  ['beans-brown-1kg', 'Beans (brown) 1kg', '#855534', 'beans'],
  ['vegetable-oil-3l', 'Vegetable oil 3L', '#d99b16', 'oil'],
  ['tomato-paste-400g', 'Tomato paste 400g', '#b9262e', 'can'],
  ['bottled-water-75cl-12-pack', 'Bottled water 75cl (12 pack)', '#438fc2', 'water'],
  ['orange-juice-1l', 'Orange juice 1L', '#ef8b22', 'juice'],
  ['frozen-chicken-1kg', 'Frozen chicken 1kg', '#8996a3', 'chicken'],
  ['plantain-chips', 'Plantain chips', '#d9a322', 'chips'],
  ['bath-soap-4-pack', 'Bath soap (4 pack)', '#7e9eae', 'soap'],
  ['laundry-detergent-1kg', 'Laundry detergent 1kg', '#288c91', 'detergent'],
  ['baby-diapers-size-3', 'Baby diapers (size 3)', '#6f95d0', 'diapers'],
  ['baby-wipes-80-sheets', 'Baby wipes 80 sheets', '#75a8a5', 'wipes'],
  ['toilet-roll-10-pack', 'Toilet roll (10 pack)', '#e6e0d7', 'tissue'],
];

function illustration(kind, color) {
  const common = `fill="${color}" stroke="#fff" stroke-width="4" stroke-linejoin="round"`;
  switch (kind) {
    case 'rice': return `<path d="M145 86 Q200 56 255 86 L270 300 Q200 325 130 300 Z" ${common}/><path d="M145 108 Q200 132 255 108" fill="none" stroke="#fff" stroke-width="5"/><g fill="#fff" opacity=".92"><ellipse cx="180" cy="190" rx="4" ry="10"/><ellipse cx="201" cy="177" rx="4" ry="10"/><ellipse cx="221" cy="196" rx="4" ry="10"/><ellipse cx="188" cy="213" rx="4" ry="10"/><ellipse cx="216" cy="225" rx="4" ry="10"/></g>`;
    case 'pasta': return `<path d="M145 75 Q200 92 255 75 L267 302 Q200 324 133 302 Z" ${common}/><path d="M153 106 L247 106 L253 265 L147 265 Z" fill="#fff6dc" opacity=".94"/><g stroke="#e7b24d" stroke-width="7" stroke-linecap="round"><path d="M163 122l63 114M178 118l64 117M195 117l57 104M157 145l56 101M202 122l43 78"/></g>`;
    case 'beans': return `<path d="M145 84 Q200 57 255 84 L271 301 Q200 324 129 301 Z" ${common}/><g fill="#d8b08a"><ellipse cx="166" cy="160" rx="10" ry="7"/><ellipse cx="202" cy="149" rx="10" ry="7"/><ellipse cx="232" cy="169" rx="10" ry="7"/><ellipse cx="184" cy="185" rx="10" ry="7"/><ellipse cx="218" cy="204" rx="10" ry="7"/><ellipse cx="163" cy="216" rx="10" ry="7"/><ellipse cx="198" cy="232" rx="10" ry="7"/><ellipse cx="234" cy="241" rx="10" ry="7"/></g>`;
    case 'oil': return `<path d="M173 74h54v35l27 19 8 166q-62 25-124 0l8-166 27-19z" ${common}/><path d="M179 74h42v25h-42z" fill="#fff"/><path d="M151 208h98v58h-98z" fill="#fff1c6" opacity=".96"/><path d="M200 218c-21 21-21 34 0 41 21-7 21-20 0-41z" fill="#e5ad27"/>`;
    case 'can': return `<ellipse cx="200" cy="105" rx="65" ry="20" fill="#f2d2cb"/><path d="M135 105v178q65 27 130 0V105q-65 25-130 0z" ${common}/><ellipse cx="200" cy="105" rx="65" ry="20" fill="#dce1e4" stroke="#fff" stroke-width="4"/><path d="M143 166h114v80H143z" fill="#fff" opacity=".95"/><circle cx="200" cy="205" r="23" fill="#d92e34"/><path d="M188 211q12-28 24 0" fill="none" stroke="#faaa9e" stroke-width="5"/>`;
    case 'water': return `<rect x="112" y="157" width="176" height="137" rx="18" fill="#dcecf3" stroke="#fff" stroke-width="5"/>${[0,1,2,3,4,5].map((i)=>{const x=132+(i%3)*59,y=134+Math.floor(i/3)*72;return `<path d="M${x+12} ${y}h18v10l9 9v48q-18 8-36 0v-48l9-9z" fill="#79b8db" stroke="#fff" stroke-width="3"/><path d="M${x+12} ${y+28}h18" stroke="#fff" stroke-width="3"/>`;}).join('')}`;
    case 'juice': return `<path d="M154 89h82l22 25v181q-58 17-116 0V114z" ${common}/><path d="M154 89l28 21h74l-20-21z" fill="#ffd99f"/><path d="M179 72h45v17h-45z" fill="#fff"/><circle cx="200" cy="207" r="37" fill="#ffb13b"/><circle cx="200" cy="207" r="25" fill="#ffdf73"/><path d="M200 182v50M175 207h50" stroke="#fff" stroke-width="4"/>`;
    case 'chicken': return `<rect x="118" y="126" width="164" height="170" rx="24" fill="#c9d4dd" stroke="#fff" stroke-width="5"/><path d="M137 160q63-57 126 0v105q-63 37-126 0z" fill="#f5e8d5"/><path d="M165 226q12-48 34-39 19 8 5 32l21 24q-34 22-60-17z" fill="#ddb987" stroke="#fff" stroke-width="5"/><path d="M144 145h112" stroke="#fff" stroke-width="7"/>`;
    case 'chips': return `<path d="M151 77h98l20 37-12 182q-57 28-114 0l-12-182z" ${common}/><path d="M151 114h98" stroke="#ffe9ab" stroke-width="6"/><path d="M170 223q28-48 57-3-27 48-57 3z" fill="#f3d174"/><path d="M178 214q18-24 40 3" fill="none" stroke="#c3891d" stroke-width="4"/>`;
    case 'soap': return `<g ${common}><rect x="136" y="132" width="128" height="58" rx="23"/><rect x="143" y="187" width="128" height="58" rx="23" opacity=".86"/><rect x="129" y="242" width="128" height="58" rx="23" opacity=".74"/></g><path d="M158 157h84M165 212h84M151 267h84" stroke="#fff" stroke-width="4" opacity=".9"/>`;
    case 'detergent': return `<path d="M156 102h86v35l28 22v140q-61 21-122 0V159l28-22z" ${common}/><path d="M178 102h42v20h-42z" fill="#fff"/><path d="M161 196h100v62H161z" fill="#e4f4ef"/><path d="M184 232q16-35 34 0 18-36 34 0" fill="none" stroke="#46aaa6" stroke-width="6"/>`;
    case 'diapers': return `<rect x="119" y="112" width="162" height="185" rx="23" ${common}/><path d="M146 182q54-44 108 0l-10 70q-44 36-88 0z" fill="#fff"/><path d="M168 190q32-21 64 0l-8 43q-24 20-48 0z" fill="#d8e9ff"/><circle cx="200" cy="157" r="19" fill="#fff2bd"/>`;
    case 'wipes': return `<rect x="112" y="138" width="176" height="138" rx="30" ${common}/><rect x="151" y="111" width="98" height="41" rx="18" fill="#eef8f4" stroke="#fff" stroke-width="4"/><path d="M169 131q31-27 62 0" fill="none" stroke="#75a8a5" stroke-width="5"/><path d="M143 207h114" stroke="#d9f0ea" stroke-width="7"/>`;
    case 'tissue': return `<g fill="#fff" stroke="#d5cec3" stroke-width="5">${[0,1,2,3,4].map(i=>`<ellipse cx="137" cy="189" rx="30" ry="47"/><ellipse cx="137" cy="189" rx="10" ry="18"/>`.replaceAll('137',String(137+i*31))).join('')}</g><path d="M114 243q86 45 172 0v37q-86 47-172 0z" fill="#eee9e1" stroke="#fff" stroke-width="4"/>`;
    default: return '';
  }
}

function svg(name, color, kind) {
  const safe = name.replace(/[&<>]/g, (x) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;' }[x]));
  const words = safe.split(' ');
  const lines = words.length > 3 ? [words.slice(0, Math.ceil(words.length / 2)).join(' '), words.slice(Math.ceil(words.length / 2)).join(' ')] : [safe];
  const label = lines.map((line, i) => `<text x="200" y="${352 + i * 22}" text-anchor="middle" font-family="Arial,sans-serif" font-size="${lines.length > 1 ? 15 : 17}" font-weight="700" fill="#30343a">${line}</text>`).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" role="img" aria-label="${safe}">
  <defs><linearGradient id="bg" x2="0" y2="1"><stop stop-color="#fff"/><stop offset="1" stop-color="#fff7f5"/></linearGradient><filter id="shadow" x="-.3" y="-.3" width="1.6" height="1.7"><feDropShadow dx="0" dy="10" stdDeviation="9" flood-color="#651919" flood-opacity=".16"/></filter></defs>
  <rect width="400" height="400" rx="28" fill="url(#bg)"/><circle cx="328" cy="77" r="48" fill="#c62626" opacity=".08"/><circle cx="70" cy="295" r="58" fill="#c62626" opacity=".05"/><ellipse cx="200" cy="310" rx="94" ry="15" fill="#642b2b" opacity=".12"/>
  <g filter="url(#shadow)">${illustration(kind, color)}</g><rect x="83" y="327" width="234" height="53" rx="17" fill="#fff" stroke="#f0dddd" stroke-width="2"/>${label}
  <circle cx="200" cy="45" r="5" fill="#c62626" opacity=".65"/></svg>`;
}

const outDir = path.join(__dirname, '..', 'public', 'img', 'products');
fs.mkdirSync(outDir, { recursive: true });
for (const [slug, name, color, kind] of products) fs.writeFileSync(path.join(outDir, `${slug}.svg`), svg(name, color, kind));
console.log(`Generated ${products.length} sample product illustrations in ${outDir}`);
