import * as THREE from 'three';
import type { AisleDefinition, ProductDefinition } from '../types/store';

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d')!;
  return [canvas, ctx];
}

function finalizeTexture(
  canvas: HTMLCanvasElement,
  anisotropy: number,
  isColor = true,
  repeatX = 1,
  repeatY = 1,
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  if (isColor) {
    tex.colorSpace = THREE.SRGBColorSpace;
  }
  tex.anisotropy = anisotropy;
  if (repeatX !== 1 || repeatY !== 1) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
    tex.repeat.set(repeatX, repeatY);
  }
  tex.needsUpdate = true;
  return tex;
}

export interface FloorTextures {
  map: THREE.CanvasTexture;
  roughnessMap: THREE.CanvasTexture;
  bumpMap: THREE.CanvasTexture;
}

export function createTerrazzoFloorTextures(anisotropy: number): FloorTextures {
  const size = 512;
  const [albedoC, aCtx] = makeCanvas(size, size);
  const [roughC, rCtx] = makeCanvas(size, size);
  const [bumpC, bCtx] = makeCanvas(size, size);

  // Base warm stone terrazzo tile
  aCtx.fillStyle = '#E5E1D8';
  aCtx.fillRect(0, 0, size, size);
  rCtx.fillStyle = '#484848'; // Smooth semi-gloss tile (~0.28 roughness)
  rCtx.fillRect(0, 0, size, size);
  bCtx.fillStyle = '#909090';
  bCtx.fillRect(0, 0, size, size);

  // 2x2 tile grid slight tonal variation
  const tiles = [
    [0, 0, '#E7E3DA'],
    [256, 0, '#E2DED5'],
    [0, 256, '#E1DDD3'],
    [256, 256, '#E8E4DC'],
  ] as const;

  for (const [x, y, color] of tiles) {
    aCtx.fillStyle = color;
    aCtx.fillRect(x, y, 256, 256);
  }

  // Deterministic pseudo-random terrazzo flecks
  let seed = 1337;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  const fleckColors = ['#CFCAC0', '#D7D1C5', '#B9B4AA', '#F2EFE8', '#ACA89E'];
  for (let i = 0; i < 650; i++) {
    const fx = rand() * size;
    const fy = rand() * size;
    const fr = 1.2 + rand() * 3.4;
    aCtx.fillStyle = fleckColors[Math.floor(rand() * fleckColors.length)];
    aCtx.beginPath();
    aCtx.arc(fx, fy, fr, 0, Math.PI * 2);
    aCtx.fill();

    const rv = 60 + Math.floor(rand() * 35);
    rCtx.fillStyle = `rgb(${rv},${rv},${rv})`;
    rCtx.beginPath();
    rCtx.arc(fx, fy, fr, 0, Math.PI * 2);
    rCtx.fill();
  }

  // Subtle grout lines (rough & recessed)
  aCtx.strokeStyle = '#C4BEB2';
  aCtx.lineWidth = 4;
  rCtx.strokeStyle = '#D8D8D8';
  rCtx.lineWidth = 6;
  bCtx.strokeStyle = '#383838';
  bCtx.lineWidth = 6;

  for (const pos of [0, 256]) {
    aCtx.beginPath();
    aCtx.moveTo(pos, 0);
    aCtx.lineTo(pos, size);
    aCtx.moveTo(0, pos);
    aCtx.lineTo(size, pos);
    aCtx.stroke();

    rCtx.beginPath();
    rCtx.moveTo(pos, 0);
    rCtx.lineTo(pos, size);
    rCtx.moveTo(0, pos);
    rCtx.lineTo(size, pos);
    rCtx.stroke();

    bCtx.beginPath();
    bCtx.moveTo(pos, 0);
    bCtx.lineTo(pos, size);
    bCtx.moveTo(0, pos);
    bCtx.lineTo(size, pos);
    bCtx.stroke();
  }

  return {
    map: finalizeTexture(albedoC, anisotropy, true, 16, 14),
    roughnessMap: finalizeTexture(roughC, anisotropy, false, 16, 14),
    bumpMap: finalizeTexture(bumpC, anisotropy, false, 16, 14),
  };
}

export function createCeilingTexture(anisotropy: number): THREE.CanvasTexture {
  const size = 256;
  const [c, ctx] = makeCanvas(size, size);
  ctx.fillStyle = '#EAECEF';
  ctx.fillRect(0, 0, size, size);

  // Subtle acoustic panel speckles
  let seed = 42;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 400; i++) {
    ctx.fillStyle = rand() > 0.5 ? '#DFE2E6' : '#F4F5F7';
    ctx.fillRect(rand() * size, rand() * size, 2, 2);
  }

  // Acoustic T-bar grid lines
  ctx.strokeStyle = '#C9CDD4';
  ctx.lineWidth = 4;
  ctx.strokeRect(2, 2, size - 4, size - 4);
  ctx.beginPath();
  ctx.moveTo(size / 2, 0);
  ctx.lineTo(size / 2, size);
  ctx.moveTo(0, size / 2);
  ctx.lineTo(size, size / 2);
  ctx.stroke();

  return finalizeTexture(c, anisotropy, true, 14, 12);
}

export function createWoodSlatTexture(
  anisotropy: number,
  baseHex = '#9E6E42',
  darkHex = '#4E3119',
  repeatX = 4,
  repeatY = 1,
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = darkHex;
  ctx.fillRect(0, 0, 256, 256);

  const slats = 8;
  const gap = 5;
  const slatW = 256 / slats - gap;

  for (let i = 0; i < slats; i++) {
    const x = i * (slatW + gap) + gap * 0.5;
    const grad = ctx.createLinearGradient(x, 0, x + slatW, 0);
    grad.addColorStop(0, baseHex);
    grad.addColorStop(0.5, '#B78454');
    grad.addColorStop(1, '#855A34');
    ctx.fillStyle = grad;
    ctx.fillRect(x, 0, slatW, 256);

    // Subtle grain streaks
    ctx.fillStyle = 'rgba(60, 32, 12, 0.14)';
    ctx.fillRect(x + slatW * 0.28, 0, 2, 256);
    ctx.fillRect(x + slatW * 0.72, 0, 1.5, 256);
  }

  return finalizeTexture(c, anisotropy, true, repeatX, repeatY);
}

export function createWireGridTexture(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 128);
  ctx.clearRect(0, 0, 128, 128);
  ctx.strokeStyle = '#C8CED6';
  ctx.lineWidth = 7;

  for (let i = 0; i <= 128; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, 128);
    ctx.moveTo(0, i);
    ctx.lineTo(128, i);
    ctx.stroke();
  }

  // Highlight center rim
  ctx.strokeStyle = '#ECEFF3';
  ctx.lineWidth = 2;
  for (let i = 0; i <= 128; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i - 1, 0);
    ctx.lineTo(i - 1, 128);
    ctx.moveTo(0, i - 1);
    ctx.lineTo(128, i - 1);
    ctx.stroke();
  }

  return finalizeTexture(c, anisotropy, true, 5, 2);
}

export function createAisleSignTexture(
  aisle: AisleDefinition,
  anisotropy: number,
  highlighted = false,
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(768, 256);

  // Background
  ctx.fillStyle = highlighted ? '#0E3B2E' : aisle.signBg;
  ctx.fillRect(0, 0, 768, 256);

  // Accent stripe along bottom
  ctx.fillStyle = highlighted ? '#34D399' : aisle.accentColor;
  ctx.fillRect(0, 224, 768, 32);

  // Outer crisp border if highlighted
  if (highlighted) {
    ctx.strokeStyle = '#6EE7B7';
    ctx.lineWidth = 10;
    ctx.strokeRect(5, 5, 758, 246);
  }

  // Left number panel
  ctx.fillStyle = 'rgba(255,255,255,0.12)';
  ctx.fillRect(0, 0, 196, 224);

  ctx.fillStyle = 'rgba(255,255,255,0.72)';
  ctx.font = '600 26px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('AISLE', 98, 66);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 112px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(String(aisle.id), 98, 176);

  // Right aisle title & categories
  ctx.textAlign = 'left';
  ctx.fillStyle = '#FFFFFF';
  const titleFontSize = aisle.name.length > 20 ? 44 : 50;
  ctx.font = `700 ${titleFontSize}px "Plus Jakarta Sans", sans-serif`;
  ctx.fillText(aisle.name, 228, 102);

  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  ctx.font = '500 27px "DM Sans", sans-serif';
  ctx.fillText(aisle.keywords.join('  ·  '), 228, 162);

  return finalizeTexture(c, anisotropy, true);
}

export function createStoreBannerTexture(
  title: string,
  subtitle: string,
  bgHex: string,
  accentHex: string,
  anisotropy: number,
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(1024, 256);
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 1024, 256);

  // Diagonal architectural sheen band
  ctx.fillStyle = 'rgba(255,255,255,0.06)';
  ctx.beginPath();
  ctx.moveTo(680, 0);
  ctx.lineTo(900, 0);
  ctx.lineTo(740, 256);
  ctx.lineTo(520, 256);
  ctx.closePath();
  ctx.fill();

  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 232, 1024, 24);

  ctx.fillStyle = '#FFFFFF';
  ctx.textAlign = 'center';
  ctx.font = '800 84px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(title, 512, 128);

  ctx.fillStyle = 'rgba(255,255,255,0.82)';
  ctx.font = '500 32px "DM Sans", sans-serif';
  ctx.fillText(subtitle, 512, 186);

  return finalizeTexture(c, anisotropy, true);
}

export function createEndcapPromoTexture(
  headline: string,
  subtext: string,
  bgHex: string,
  accentHex: string,
  anisotropy: number,
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(512, 220);
  ctx.fillStyle = bgHex;
  ctx.fillRect(0, 0, 512, 220);

  ctx.fillStyle = accentHex;
  ctx.fillRect(0, 0, 512, 20);
  ctx.fillRect(0, 200, 512, 20);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '800 42px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(headline, 256, 106);

  ctx.fillStyle = 'rgba(255,255,255,0.85)';
  ctx.font = '500 24px "DM Sans", sans-serif';
  ctx.fillText(subtext, 256, 158);

  return finalizeTexture(c, anisotropy, true);
}

export function createPriceRailTexture(
  product: ProductDefinition,
  anisotropy: number,
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 64);
  ctx.fillStyle = '#F8F9FA';
  ctx.fillRect(0, 0, 256, 64);
  ctx.fillStyle = '#182026';
  ctx.fillRect(0, 0, 256, 6);

  ctx.fillStyle = '#182026';
  ctx.font = '700 18px "DM Sans", sans-serif';
  ctx.textAlign = 'left';
  ctx.fillText(product.name.slice(0, 18), 10, 32);

  ctx.fillStyle = '#64748B';
  ctx.font = '500 14px "DM Sans", sans-serif';
  ctx.fillText(product.unit, 10, 52);

  // Price badge block
  ctx.fillStyle = '#1A4D3E';
  ctx.fillRect(172, 10, 76, 44);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 22px "JetBrains Mono", monospace';
  ctx.textAlign = 'center';
  ctx.fillText(`$${product.price.toFixed(2)}`, 210, 40);

  return finalizeTexture(c, anisotropy, true);
}

export function createConveyorTexture(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(128, 256);
  ctx.fillStyle = '#20242A';
  ctx.fillRect(0, 0, 128, 256);
  ctx.strokeStyle = '#2E343D';
  ctx.lineWidth = 3;
  for (let y = 0; y < 256; y += 16) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(128, y);
    ctx.stroke();
  }
  return finalizeTexture(c, anisotropy, true, 1, 3);
}

export function createPosScreenTexture(
  laneId: number,
  anisotropy: number,
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 160);
  ctx.fillStyle = '#0F172A';
  ctx.fillRect(0, 0, 256, 160);
  ctx.fillStyle = '#1A4D3E';
  ctx.fillRect(0, 0, 256, 36);
  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 18px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(`FRESHMART POS · LANE ${laneId}`, 14, 24);

  ctx.fillStyle = '#94A3B8';
  ctx.font = '500 14px "JetBrains Mono", monospace';
  ctx.fillText('READY FOR CHECKOUT', 14, 68);

  ctx.fillStyle = '#34D399';
  ctx.font = '700 26px "JetBrains Mono", monospace';
  ctx.fillText('SCAN [E]', 14, 118);

  return finalizeTexture(c, anisotropy, true);
}

/**
 * Generates crisp product packaging wrap label for 3D models.
 */
export function createProductLabelTexture(
  product: ProductDefinition,
  anisotropy: number,
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);

  // Base fill
  ctx.fillStyle = product.primaryColor;
  ctx.fillRect(0, 0, 256, 256);

  // Secondary band
  ctx.fillStyle = product.secondaryColor;
  ctx.fillRect(0, 148, 256, 108);

  // Crisp top brand strip
  ctx.fillStyle = product.accentColor;
  ctx.fillRect(0, 0, 256, 40);

  ctx.fillStyle = '#FFFFFF';
  ctx.font = '700 20px "Plus Jakarta Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(product.brand.toUpperCase(), 128, 27);

  // Emblem circle / window graphic
  ctx.fillStyle = 'rgba(255,255,255,0.18)';
  ctx.beginPath();
  ctx.arc(128, 96, 36, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = product.labelInk;
  ctx.font = '800 30px "Plus Jakarta Sans", sans-serif';
  ctx.fillText(product.name.slice(0, 1).toUpperCase(), 128, 107);

  // Product title block
  const inkOnSecondary =
    product.secondaryColor.toUpperCase() === '#FFFFFF' ||
    product.secondaryColor.toUpperCase().startsWith('#F') ||
    product.secondaryColor.toUpperCase().startsWith('#E') ||
    product.secondaryColor.toUpperCase().startsWith('#D') ||
    product.secondaryColor.toUpperCase().startsWith('#C')
      ? '#182026'
      : '#FFFFFF';

  ctx.fillStyle = inkOnSecondary;
  ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
  const words = product.name.split(' ');
  const line1 = words.slice(0, 2).join(' ');
  const line2 = words.slice(2).join(' ');
  ctx.fillText(line1, 128, 182);
  if (line2) {
    ctx.fillText(line2, 128, 208);
  }

  // Unit & mini barcode
  ctx.font = '500 15px "JetBrains Mono", monospace';
  ctx.fillText(product.unit, 128, 238);

  return finalizeTexture(c, anisotropy, true);
}

/**
 * Generates crisp 2D product illustration thumbnails (dataURL) for Shopping Cart UI & Checkout receipt.
 * Zero external image requests.
 */
const thumbnailCache = new Map<string, string>();

export function getProductThumbnail(product: ProductDefinition): string {
  const cached = thumbnailCache.get(product.id);
  if (cached) return cached;

  const [c, ctx] = makeCanvas(160, 160);

  // Clean soft studio backdrop
  const bg = ctx.createLinearGradient(0, 0, 0, 160);
  bg.addColorStop(0, '#F6F7F5');
  bg.addColorStop(1, '#E9ECE8');
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, 160, 160);

  // Soft contact shadow ellipse
  ctx.fillStyle = 'rgba(24,32,38,0.12)';
  ctx.beginPath();
  ctx.ellipse(80, 134, 42, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  const drawRoundedRect = (x: number, y: number, w: number, h: number, r: number) => {
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.fill();
  };

  switch (product.shape) {
    case 'bottle':
    case 'wide_bottle':
    case 'spray': {
      const bw = product.shape === 'wide_bottle' ? 56 : 44;
      const bx = 80 - bw / 2;
      ctx.fillStyle = product.primaryColor;
      drawRoundedRect(bx, 50, bw, 82, 12);
      ctx.fillStyle = product.primaryColor;
      ctx.fillRect(68, 30, 24, 24);
      ctx.fillStyle = product.accentColor;
      drawRoundedRect(64, 20, 32, 14, 4);
      if (product.shape === 'spray') {
        ctx.fillRect(72, 16, 40, 10);
      }
      ctx.fillStyle = product.secondaryColor;
      drawRoundedRect(bx + 4, 72, bw - 8, 38, 4);
      break;
    }
    case 'jug': {
      ctx.fillStyle = product.primaryColor;
      drawRoundedRect(46, 42, 68, 88, 12);
      ctx.fillStyle = '#E9ECE8';
      drawRoundedRect(92, 54, 14, 34, 6);
      ctx.fillStyle = product.secondaryColor;
      drawRoundedRect(50, 74, 44, 40, 5);
      ctx.fillStyle = product.secondaryColor;
      drawRoundedRect(62, 26, 26, 18, 4);
      break;
    }
    case 'can': {
      ctx.fillStyle = '#CBD5E1';
      drawRoundedRect(54, 36, 52, 94, 8);
      ctx.fillStyle = product.primaryColor;
      ctx.fillRect(54, 46, 52, 74);
      ctx.fillStyle = product.secondaryColor;
      ctx.fillRect(54, 78, 52, 18);
      break;
    }
    case 'jar':
    case 'tub': {
      ctx.fillStyle = product.primaryColor;
      drawRoundedRect(46, 58, 68, 70, 12);
      ctx.fillStyle = product.secondaryColor;
      drawRoundedRect(42, 46, 76, 18, 5);
      ctx.fillStyle = product.accentColor;
      ctx.fillRect(52, 82, 56, 20);
      break;
    }
    case 'apple_cluster':
    case 'orange_cluster':
    case 'tomato_cluster': {
      const positions = [
        [62, 100, 26],
        [98, 100, 26],
        [80, 72, 27],
      ];
      for (const [px, py, r] of positions) {
        ctx.fillStyle = product.primaryColor;
        ctx.beginPath();
        ctx.arc(px, py, r, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        ctx.beginPath();
        ctx.arc(px - 8, py - 9, 8, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = product.accentColor;
        ctx.fillRect(px - 2, py - r - 6, 4, 9);
      }
      break;
    }
    case 'banana_bunch': {
      ctx.strokeStyle = product.primaryColor;
      ctx.lineWidth = 18;
      ctx.lineCap = 'round';
      for (const offset of [-14, 0, 14]) {
        ctx.beginPath();
        ctx.moveTo(76 + offset * 0.4, 38);
        ctx.quadraticCurveTo(48 + offset, 84, 78 + offset * 1.1, 124);
        ctx.stroke();
      }
      ctx.fillStyle = product.secondaryColor;
      ctx.fillRect(68, 30, 16, 12);
      break;
    }
    case 'broccoli': {
      ctx.fillStyle = product.secondaryColor;
      drawRoundedRect(66, 86, 28, 42, 8);
      ctx.fillStyle = product.primaryColor;
      for (const [cx, cy, r] of [
        [56, 72, 22],
        [80, 56, 25],
        [104, 72, 22],
        [68, 78, 18],
        [92, 78, 18],
      ]) {
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fill();
      }
      break;
    }
    case 'loaf': {
      ctx.fillStyle = product.primaryColor;
      drawRoundedRect(32, 62, 96, 60, 26);
      ctx.strokeStyle = product.secondaryColor;
      ctx.lineWidth = 4;
      for (const sx of [58, 80, 102]) {
        ctx.beginPath();
        ctx.moveTo(sx - 6, 68);
        ctx.lineTo(sx + 8, 92);
        ctx.stroke();
      }
      break;
    }
    case 'croissant_pack': {
      ctx.fillStyle = 'rgba(255,255,255,0.6)';
      drawRoundedRect(34, 58, 92, 68, 12);
      ctx.fillStyle = product.primaryColor;
      ctx.beginPath();
      ctx.ellipse(80, 94, 34, 18, -0.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = product.secondaryColor;
      ctx.beginPath();
      ctx.ellipse(80, 90, 22, 9, -0.1, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    case 'headphones': {
      ctx.strokeStyle = product.primaryColor;
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(80, 74, 36, Math.PI, 0, false);
      ctx.stroke();
      ctx.fillStyle = product.primaryColor;
      drawRoundedRect(34, 74, 22, 46, 10);
      drawRoundedRect(104, 74, 22, 46, 10);
      ctx.fillStyle = product.accentColor;
      drawRoundedRect(40, 86, 6, 22, 3);
      drawRoundedRect(114, 86, 6, 22, 3);
      break;
    }
    case 'speaker': {
      ctx.fillStyle = product.primaryColor;
      drawRoundedRect(44, 52, 72, 76, 18);
      ctx.fillStyle = product.secondaryColor;
      ctx.beginPath();
      ctx.arc(80, 90, 22, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = product.primaryColor;
      ctx.beginPath();
      ctx.arc(80, 90, 10, 0, Math.PI * 2);
      ctx.fill();
      break;
    }
    default: {
      // Crisp box / carton / pouch / electronics box
      const bw = product.shape === 'tall_box' ? 58 : product.shape === 'tablet_box' ? 84 : 74;
      const bh = product.shape === 'tall_box' ? 98 : 82;
      const bx = 80 - bw / 2;
      const by = 130 - bh;
      ctx.fillStyle = product.primaryColor;
      drawRoundedRect(bx, by, bw, bh, 7);
      ctx.fillStyle = product.accentColor;
      ctx.fillRect(bx, by, bw, 16);
      ctx.fillStyle = product.secondaryColor;
      ctx.fillRect(bx + 6, by + bh * 0.45, bw - 12, bh * 0.36);
      ctx.fillStyle = product.labelInk;
      ctx.font = '700 22px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(product.brand.slice(0, 2).toUpperCase(), 80, by + 38);
      break;
    }
  }

  const url = c.toDataURL('image/png');
  thumbnailCache.set(product.id, url);
  return url;
}

export function createWoodBumpTexture(
  anisotropy: number,
  repeatX = 10,
  repeatY = 1,
): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.fillStyle = '#303030';
  ctx.fillRect(0, 0, 256, 256);

  const slats = 8;
  const gap = 5;
  const slatW = 256 / slats - gap;

  for (let i = 0; i < slats; i++) {
    const x = i * (slatW + gap) + gap * 0.5;
    ctx.fillStyle = '#C8C8C8';
    ctx.fillRect(x, 0, slatW, 256);
    ctx.fillStyle = '#A8A8A8';
    ctx.fillRect(x + slatW * 0.28, 0, 2, 256);
    ctx.fillRect(x + slatW * 0.72, 0, 1.5, 256);
  }
  return finalizeTexture(c, anisotropy, false, repeatX, repeatY);
}

export function createParkingLotTexture(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(1024, 512);
  ctx.fillStyle = '#4B525A';
  ctx.fillRect(0, 0, 1024, 512);

  // Subtle asphalt grain
  let seed = 808;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 4200; i++) {
    const v = 64 + Math.floor(rand() * 28);
    ctx.fillStyle = `rgb(${v},${v + 2},${v + 5})`;
    ctx.fillRect(rand() * 1024, rand() * 512, 2.5, 2.5);
  }

  // Painted parking stalls along upper row
  ctx.strokeStyle = 'rgba(244, 245, 247, 0.78)';
  ctx.lineWidth = 6;
  for (let x = 64; x <= 960; x += 96) {
    ctx.beginPath();
    ctx.moveTo(x, 18);
    ctx.lineTo(x, 175);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(64, 18);
  ctx.lineTo(960, 18);
  ctx.stroke();

  // Yellow dashed driveway lane divider
  ctx.strokeStyle = 'rgba(234, 179, 8, 0.72)';
  ctx.lineWidth = 6;
  ctx.setLineDash([28, 22]);
  ctx.beginPath();
  ctx.moveTo(0, 320);
  ctx.lineTo(1024, 320);
  ctx.stroke();
  ctx.setLineDash([]);

  return finalizeTexture(c, anisotropy, true, 1, 1);
}

export function createFrostGlassTexture(anisotropy: number): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(256, 256);
  ctx.clearRect(0, 0, 256, 256);

  // Subtle condensation frost gradient strongest at edges/bottom
  const grad = ctx.createLinearGradient(0, 0, 0, 256);
  grad.addColorStop(0, 'rgba(224, 242, 254, 0.16)');
  grad.addColorStop(0.55, 'rgba(224, 242, 254, 0.05)');
  grad.addColorStop(1, 'rgba(219, 234, 254, 0.34)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  // Vertical crisp glass reflection sheen streaks
  ctx.fillStyle = 'rgba(255, 255, 255, 0.16)';
  ctx.beginPath();
  ctx.moveTo(30, 0);
  ctx.lineTo(72, 0);
  ctx.lineTo(28, 256);
  ctx.lineTo(0, 256);
  ctx.closePath();
  ctx.fill();

  // Delicate condensation droplets
  let seed = 91;
  const rand = () => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let i = 0; i < 180; i++) {
    const x = rand() * 256;
    const y = 120 + rand() * 136;
    ctx.fillStyle = `rgba(255, 255, 255, ${0.08 + rand() * 0.22})`;
    ctx.beginPath();
    ctx.arc(x, y, 0.8 + rand() * 1.9, 0, Math.PI * 2);
    ctx.fill();
  }

  return finalizeTexture(c, anisotropy, true, 1, 1);
}

export function createMistSpriteTexture(): THREE.CanvasTexture {
  const [c, ctx] = makeCanvas(64, 64);
  const grad = ctx.createRadialGradient(32, 32, 2, 32, 32, 30);
  grad.addColorStop(0, 'rgba(240, 249, 255, 0.52)');
  grad.addColorStop(0.45, 'rgba(224, 242, 254, 0.22)');
  grad.addColorStop(1, 'rgba(224, 242, 254, 0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 64, 64);
  const tex = new THREE.CanvasTexture(c);
  tex.needsUpdate = true;
  return tex;
}

