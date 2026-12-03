const fs = require('fs');
const path = require('path');

const brandDir = path.join(__dirname, '..', 'public', 'brand');
if (!fs.existsSync(brandDir)) {
  fs.mkdirSync(brandDir, { recursive: true });
}

// 1. High-definition SVG Logo with Moroccan Horseshoe Arch Emblem & Gold Styling
const svgLogo = `<svg width="460" height="90" viewBox="0 0 460 90" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="goldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#F2DFB3" />
      <stop offset="45%" stop-color="#D4AF37" />
      <stop offset="100%" stop-color="#8C6627" />
    </linearGradient>
    <linearGradient id="darkBg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#1A1612" />
      <stop offset="100%" stop-color="#050505" />
    </linearGradient>
  </defs>

  <!-- Emblem Icon Badge -->
  <g transform="translate(8, 10)">
    <rect width="68" height="68" rx="14" fill="url(#darkBg)" stroke="url(#goldGrad)" stroke-width="1.5" />
    <path d="M34 16C23 16 16 24 16 34C16 41 20 46 24 50V56H44V50C48 46 52 41 52 34C52 24 45 16 34 16Z" stroke="url(#goldGrad)" stroke-width="2.2" stroke-linecap="round" fill="none" />
    <path d="M34 23V43" stroke="url(#goldGrad)" stroke-width="1.8" stroke-linecap="round" />
    <circle cx="34" cy="33" r="3.5" fill="url(#goldGrad)" />
    <path d="M26 33H42" stroke="url(#goldGrad)" stroke-width="1.5" stroke-linecap="round" />
  </g>

  <!-- Brand Typography -->
  <text x="96" y="47" font-family="'Cinzel', 'Playfair Display', Georgia, serif" font-size="32" font-weight="700" letter-spacing="5" fill="#1A1612">LUXE HAVEN</text>
  <text x="98" y="67" font-family="system-ui, -apple-system, sans-serif" font-size="10" font-weight="600" letter-spacing="5" fill="#8C6627">HOSPITALITY · MOROCCO</text>
</svg>`;

fs.writeFileSync(path.join(brandDir, 'logo.svg'), svgLogo);
fs.writeFileSync(path.join(brandDir, 'LUXE HAVEN.png'), svgLogo); // fallback for requests
fs.writeFileSync(path.join(brandDir, 'logo-light.svg'), svgLogo.replace('#1A1612', '#FFFFFF'));

// Also copy or write favicon
const faviconSvg = `<svg width="64" height="64" viewBox="0 0 64 64" fill="none" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="goldGrad" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%" stop-color="#F2DFB3" />
      <stop offset="45%" stop-color="#D4AF37" />
      <stop offset="100%" stop-color="#8C6627" />
    </linearGradient>
  </defs>
  <rect width="64" height="64" rx="14" fill="#0D0B08" stroke="url(#goldGrad)" stroke-width="2" />
  <path d="M32 14C22 14 15 22 15 31C15 38 19 43 23 47V52H41V47C45 43 49 38 49 31C49 22 42 14 32 14Z" stroke="url(#goldGrad)" stroke-width="2.5" fill="none" />
  <circle cx="32" cy="30" r="3.5" fill="url(#goldGrad)" />
</svg>`;

fs.writeFileSync(path.join(__dirname, '..', 'public', 'favicon.ico'), faviconSvg);
fs.writeFileSync(path.join(__dirname, '..', 'public', 'favicon.svg'), faviconSvg);

console.log('Successfully generated Luxe Haven brand assets in public/brand and public/');
