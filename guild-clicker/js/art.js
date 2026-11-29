// Guild Clicker — storybook SVG art drawn in code: layered hero portraits, guild building, icons
(function (GC) {
  'use strict';
  const U = GC.U;
  const INK = '#2b1d12';
  const A = {};
  const hsv = (c, dv, ds) => U.hsv(c[0], (c[1]) * (ds || 1), c[2] * (dv || 1));
  const P = (d, fill, extra) => `<path d="${d}" fill="${fill}" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round" stroke-linecap="round" ${extra || ''}/>`;
  const L = (d, w, col, extra) => `<path d="${d}" fill="none" stroke="${col || INK}" stroke-width="${w || 1}" stroke-linecap="round" stroke-linejoin="round" ${extra || ''}/>`;
  const E = (cx, cy, rx, ry, fill, extra) => `<ellipse cx="${cx}" cy="${cy}" rx="${rx}" ry="${ry}" fill="${fill}" stroke="${INK}" stroke-width="1.2" ${extra || ''}/>`;
  const Cc = (cx, cy, r, fill, extra) => `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" ${extra || ''}/>`;

  // ------------------------------------------------------------ portrait
  const cache = new Map();
  A.portrait = function (h) {
    const key = h.id + JSON.stringify(h.costume) + JSON.stringify(h.colors);
    if (cache.has(key)) return cache.get(key);
    const svg = A.drawFigure(h.costume, h.colors);
    cache.set(key, svg);
    if (cache.size > 400) cache.delete(cache.keys().next().value);
    return svg;
  };

  function pieceColor(id, base, colors) {
    const c = GC.COSTUMES;
    for (const slot in c) {
      const p = c[slot].find((x) => x.id === id);
      if (p && p.set) { const st = GC.SETS[p.set]; return [st.hue, 0.6, 0.62]; }
    }
    return base;
  }

  A.drawFigure = function (cos, colors) {
    const skinC = GC.SKIN_TONES[colors.skin] || GC.SKIN_TONES[1];
    const skin = U.hsv(skinC[0], skinC[1], skinC[2]);
    const skinD = U.hsv(skinC[0], skinC[1] * 1.1, skinC[2] * 0.82);
    const hairC = colors.hair;
    const hair = hsv(hairC), hairD = hsv(hairC, 0.75);
    const shirtC = pieceColor(cos.shirt, colors.shirt);
    const pantsC = pieceColor(cos.pants, colors.pants);
    const shoesC = pieceColor(cos.shoes, colors.shoes);
    const hatC = pieceColor(cos.hair, colors.accent);
    const shirt = hsv(shirtC), shirtD = hsv(shirtC, 0.72), shirtL = hsv(shirtC, 1.15, 0.6);
    const pants = hsv(pantsC), pantsD = hsv(pantsC, 0.7);
    const shoes = hsv(shoesC), shoesD = hsv(shoesC, 0.7);
    const acc = hsv(colors.accent);
    const metal = '#a3a8ad', metalD = '#6d7378', gold = '#d6a63c';
    const hat = hsv(hatC), hatD = hsv(hatC, 0.7);
    let o = '';

    // ---- back layer (long hair, hood back, cloak)
    if (cos.hair === 'N0102') o += P('M19,20 Q17,40 21,47 L43,47 Q47,40 45,20 Z', hairD);
    if (cos.hair === 'N0106') o += P('M19.5,20 Q18,33 21,36 L43,36 Q46,33 44.5,20 Z', hairD);
    if (cos.hair === 'R0101' || cos.hair === 'SR0001') o += P('M17,30 Q15,7 32,6 Q49,7 47,30 L48,44 L16,44 Z', cos.hair === 'SR0001' ? hatD : shirtD);
    if (cos.shirt === 'R0502' || cos.shirt === 'SR0002') o += P('M16,41 Q14,60 12,78 L52,78 Q50,60 48,41 Q40,37 32,37 Q24,37 16,41 Z', shirtD);

    // ---- shoes
    o += drawShoes(cos.shoes, shoes, shoesD, metal, skin);
    // ---- pants
    o += drawPants(cos.pants, pants, pantsD, metal, metalD, skin, shirtC);
    // ---- shirt + arms
    o += drawShirt(cos.shirt, shirt, shirtD, shirtL, metal, metalD, gold, acc, skin);
    // hands
    o += E(13.5, 62, 3, 3, skin) + E(50.5, 62, 3, 3, skin);
    // ---- neck & head
    o += P('M28.5,33 L35.5,33 L35.5,40 L28.5,40 Z', skinD);
    o += drawHead(cos.head, skin);
    o += `<ellipse cx="27" cy="18" rx="4" ry="2.5" fill="#fff" opacity=".22"/>`;
    // ---- face
    o += drawFace(cos.face);
    // ---- beard
    o += drawBeard(cos.beard, hair, hairD);
    // ---- facial accessory
    o += drawFacc(cos.facc, acc);
    // ---- hair / hat
    o += drawHair(cos.hair, hair, hairD, hat, hatD, metal, metalD, gold, acc);

    return `<svg viewBox="0 0 64 96" xmlns="http://www.w3.org/2000/svg" class="fig">${o}</svg>`;
  };

  function drawHead(id, skin) {
    switch (id) {
      case 'N0002': return E(32, 24, 10.5, 13, skin);
      case 'N0003': return `<rect x="21" y="12" width="22" height="24" rx="6" fill="${skin}" stroke="${INK}" stroke-width="1.2"/>`;
      case 'N0004': return P('M21,19 Q21,11 32,11 Q43,11 43,19 Q43,31 32,36.5 Q21,31 21,19 Z', skin);
      default: return E(32, 24, 11.5, 12, skin);
    }
  }

  function drawFace(id) {
    let o = '';
    const eyeL = 27.5, eyeR = 36.5, ey = 24;
    switch (id) {
      case 'N0202':
        o += L(`M${eyeL - 2},${ey + 0.5} Q${eyeL},${ey - 2} ${eyeL + 2},${ey + 0.5}`, 1.2) + L(`M${eyeR - 2},${ey + 0.5} Q${eyeR},${ey - 2} ${eyeR + 2},${ey + 0.5}`, 1.2);
        o += L('M28,29 Q32,33 36,29', 1.2) + Cc(24.5, 28, 1.8, '#e07a7a', 'opacity=".45"') + Cc(39.5, 28, 1.8, '#e07a7a', 'opacity=".45"');
        break;
      case 'N0203':
        o += Cc(eyeL, ey, 1.2, INK) + Cc(eyeR, ey, 1.2, INK) + L(`M${eyeL - 2.5},${ey - 3} L${eyeL + 2},${ey - 2}`, 1.6) + L(`M${eyeR + 2.5},${ey - 3} L${eyeR - 2},${ey - 2}`, 1.6);
        o += L('M29,31 Q32,29.5 35,31', 1.2);
        break;
      case 'N0204':
        o += L(`M${eyeL - 2},${ey} L${eyeL + 2},${ey}`, 1.3) + L(`M${eyeR - 2},${ey} L${eyeR + 2},${ey}`, 1.3);
        o += `<circle cx="32" cy="30.5" r="1.2" fill="none" stroke="${INK}" stroke-width="1"/>`;
        break;
      case 'N0205':
        o += Cc(eyeL, ey, 1.3, INK) + Cc(eyeR, ey, 1.3, INK) + L(`M${eyeL - 3},${ey - 4} L${eyeL + 2},${ey + 4}`, 1, '#8a3a2a');
        o += L('M28,29.5 Q32,32.5 36.5,28.5', 1.2);
        break;
      case 'N0206':
        o += `<circle cx="${eyeL}" cy="${ey}" r="2.2" fill="#fff" stroke="${INK}" stroke-width="1"/><circle cx="${eyeR}" cy="${ey}" r="2.2" fill="#fff" stroke="${INK}" stroke-width="1"/>`;
        o += Cc(eyeL, ey, 1, INK) + Cc(eyeR, ey, 1, INK) + `<ellipse cx="32" cy="30.5" rx="1.6" ry="2" fill="${INK}"/>`;
        break;
      default: // determined
        o += `<ellipse cx="${eyeL}" cy="${ey}" rx="1.3" ry="1.7" fill="${INK}"/><ellipse cx="${eyeR}" cy="${ey}" rx="1.3" ry="1.7" fill="${INK}"/>`;
        o += L(`M${eyeL - 2.5},${ey - 3.5} L${eyeL + 2},${ey - 2.5}`, 1.3) + L(`M${eyeR + 2.5},${ey - 3.5} L${eyeR - 2},${ey - 2.5}`, 1.3);
        o += L('M29,30 L35,30', 1.2);
    }
    return o;
  }

  function drawBeard(id, hair, hairD) {
    switch (id) {
      case 'N0401': return `<path d="M22,27 Q23,36 32,37 Q41,36 42,27 Q39,33 32,33 Q25,33 22,27Z" fill="${hairD}" opacity=".35"/>`;
      case 'N0402': return P('M21,25 Q20,41 32,43 Q44,41 43,25 Q40,32 32,33 Q24,32 21,25 Z', hair) + L('M29,30 L35,30', 1.2);
      case 'N0403': return P('M26,29.5 Q29,27 32,29 Q35,27 38,29.5 Q35,32 32,30.5 Q29,32 26,29.5 Z', hair);
      case 'N0404': return P('M29,32 Q32,40 35,32 Q32,34 29,32 Z', hair);
      case 'M0401': return P('M21,25 Q20,40 32,42 Q44,40 43,25 Q40,32 32,33 Q24,32 21,25 Z', hair) + P('M30,41 L34,41 L33.5,50 L30.5,50 Z', hairD) + L('M30.5,44 L33.5,44 M30.5,47 L33.5,47', 0.8);
      default: return '';
    }
  }

  function drawFacc(id, acc) {
    switch (id) {
      case 'N0301': return `<circle cx="27.5" cy="24" r="3.2" fill="#fff" fill-opacity=".25" stroke="${INK}" stroke-width="1"/><circle cx="36.5" cy="24" r="3.2" fill="#fff" fill-opacity=".25" stroke="${INK}" stroke-width="1"/>` + L('M30.7,24 L33.3,24', 1);
      case 'N0302': return `<circle cx="36.5" cy="24" r="3.3" fill="#fff" fill-opacity=".3" stroke="#b08a2a" stroke-width="1.2"/>` + L('M39.5,25.5 Q42,32 40,38', 0.7, '#b08a2a');
      case 'R0301': return `<ellipse cx="36.5" cy="24" rx="3.4" ry="3" fill="${INK}"/>` + L('M21,19 L44,22', 1);
      case 'R0302': return P('M21.5,26 Q32,24 42.5,26 L41,34 Q32,38 23,34 Z', acc);
      case 'M0301': return L('M23.5,26 L27,29 M24,29 L27.5,32', 1.5, '#b03a2a') + L('M40.5,26 L37,29 M40,29 L36.5,32', 1.5, '#b03a2a');
      case 'I0301': return `<path d="M32,13.5 L34,17 L32,20.5 L30,17 Z" fill="#7fe0e8" stroke="#2a7f8a" stroke-width=".8"/>`;
      default: return '';
    }
  }

  function drawHair(id, hair, hairD, hat, hatD, metal, metalD, gold, acc) {
    const crop = P('M20.5,22 Q19.5,10.5 32,10 Q44.5,10.5 43.5,22 Q41,15.5 32,16 Q23,15.5 20.5,22 Z', hair);
    switch (id) {
      case 'N0101': return crop;
      case 'N0102': return P('M20,24 Q19,10 32,9.5 Q45,10 44,24 Q42,15 34,16 Q30,19 24,17 Q21,19 20,24 Z', hair);
      case 'N0103': return P('M20.5,21 L19,12 L24,14 L25,7 L29,12 L32,5 L35,12 L39,7 L40,14 L45,12 L43.5,21 Q40,16 32,16 Q24,16 20.5,21 Z', hair);
      case 'N0104': return E(32, 7.5, 5, 4.5, hair) + crop;
      case 'N0105': return `<ellipse cx="29" cy="14" rx="4" ry="1.6" fill="#fff" opacity=".35"/>`;
      case 'N0106': return P('M20,26 Q18,10 32,9.5 Q46,10 44,26 L41,26 Q42,17 32,16.5 Q25,17 23,22 L23,26 Z', hair);
      case 'M0101': return P('M19.5,22 Q19,8 32,7.5 Q45,8 44.5,22 Z', metal) + P('M18.5,21 L45.5,21 L45.5,24 L18.5,24 Z', metalD) + P('M30.5,21 L33.5,21 L33.5,30 L30.5,30 Z', metal);
      case 'M0102': return P('M20,16 Q12,13 11,4 Q16,10 22,12 Z', '#efe3c4') + P('M44,16 Q52,13 53,4 Q48,10 42,12 Z', '#efe3c4') +
        P('M19.5,22 Q19,8 32,7.5 Q45,8 44.5,22 Z', metal) + P('M18.5,21 L45.5,21 L45.5,24 L18.5,24 Z', metalD);
      case 'R0101': return `<path d="M17,32 Q15,7 32,6 Q49,7 47,32 L44,32 Q45,13 32,12.5 Q19,13 20,32 Z" fill="${hat}" stroke="${INK}" stroke-width="1.2"/>`;
      case 'R0102': return crop + P('M19,18 Q20,8 33,8 Q44,9 45,17 Q34,13 19,18 Z', hat) + P('M40,10 Q50,2 56,3 Q50,6 43,13 Z', acc);
      case 'I0101': return P('M33,0.5 Q27,8 23,15 L42,15 Q38,8 33,0.5 Z', hat) + E(32.5, 15.5, 15, 3.2, hatD) + `<circle cx="33.5" cy="7" r="1.4" fill="${gold}"/>`;
      case 'I0102': return crop + P('M20,17 Q32,13 44,17 L44,19 Q32,15 20,19 Z', gold) + `<path d="M32,13 L34,16 L32,18.5 L30,16 Z" fill="#7fb8e8" stroke="${INK}" stroke-width=".8"/>`;
      case 'SM0001': return P('M19.5,22 Q19,8 32,7.5 Q45,8 44.5,22 Z', hat) + P('M18.5,21 L45.5,21 L45.5,24 L18.5,24 Z', hatD) +
        P('M30.5,21 L33.5,21 L33.5,30 L30.5,30 Z', gold) + P('M31,8 Q33,1 40,0.5 Q37,4 34,9 Z', '#e8a23a');
      case 'SR0001': return `<path d="M17,32 Q15,7 32,6 Q49,7 47,32 L44,32 Q45,13 32,12.5 Q19,13 20,32 Z" fill="${hat}" stroke="${INK}" stroke-width="1.2"/>` +
        P('M28,8 Q32,3 37,6 Q33,8 28,8 Z', '#8ac06a');
      case 'SI0001': return P('M33,0.5 Q27,8 23,15 L42,15 Q38,8 33,0.5 Z', hat) + E(32.5, 15.5, 15, 3.2, hatD) +
        star(30, 9, 1.6, gold) + star(36, 5, 1.2, gold) + star(26, 13.5, 1, gold);
      case 'SN0001': return E(32, 15.5, 19, 3.8, hatD) + P('M22,15 Q22,5 32,5 Q42,5 42,15 Z', hat) + P('M22,13 L42,13 L42,15 L22,15 Z', '#6a3a1a');
      default: return crop;
    }
  }
  function star(cx, cy, r, fill) {
    let d = '';
    for (let i = 0; i < 10; i++) {
      const a = (Math.PI / 5) * i - Math.PI / 2, rr = i % 2 ? r * 0.45 : r;
      d += (i ? 'L' : 'M') + (cx + rr * Math.cos(a)).toFixed(2) + ',' + (cy + rr * Math.sin(a)).toFixed(2);
    }
    return `<path d="${d}Z" fill="${fill}"/>`;
  }
  A.star = star;

  function arms(fill) {
    return P('M18.5,42 L11,60 L16,62.5 L22,47 Z', fill) + P('M45.5,42 L53,60 L48,62.5 L42,47 Z', fill);
  }
  const TORSO = 'M18,42 Q20,38 28,38 L36,38 Q44,38 46,42 L47,64 L17,64 Z';

  function drawShirt(id, shirt, shirtD, shirtL, metal, metalD, gold, acc, skin) {
    switch (id) {
      case 'N0502':
        return arms(shirtL) + P(TORSO, shirtL) + P('M18,42 Q20,38 27,38 L29,64 L17,64 Z', shirt) + P('M46,42 Q44,38 37,38 L35,64 L47,64 Z', shirt);
      case 'M0501':
        return arms(metal) + P(TORSO, metal) + L('M20,46 Q22,48 24,46 Q26,48 28,46 Q30,48 32,46 Q34,48 36,46 Q38,48 40,46 Q42,48 44,46 M19,52 Q21,54 23,52 Q25,54 27,52 Q29,54 31,52 Q33,54 35,52 Q37,54 39,52 Q41,54 43,52 Q45,54 45,52 M19,58 Q21,60 23,58 Q25,60 27,58 Q29,60 31,58 Q33,60 35,58 Q37,60 39,58 Q41,60 43,58', 0.7, metalD) + P('M17,59 L47,59 L47,62 L17,62 Z', shirtD);
      case 'M0502': case 'SM0002': {
        const c = id === 'SM0002' ? shirt : metal, d = id === 'SM0002' ? shirtD : metalD;
        return arms(d) + P(TORSO, c) + E(18.5, 42.5, 5.5, 4, d) + E(45.5, 42.5, 5.5, 4, d) + L('M32,40 L32,62', 1) +
          (id === 'SM0002' ? P('M32,46 Q36,50 33,56 Q34,52 32,51 Q30,52 31,56 Q28,50 32,46 Z', '#f0b040') : '') + P('M17,59 L47,59 L47,62 L17,62 Z', '#5a3a22');
      }
      case 'R0501':
        return arms(shirtD) + P(TORSO, shirt) + L('M29,41 L35,47 M35,41 L29,47 M29,47 L35,53 M35,47 L29,53', 0.9) + P('M17,59 L47,59 L47,62 L17,62 Z', '#4a2e1a');
      case 'R0502': case 'SR0002':
        return arms(shirtD) + P(TORSO, shirt) + P('M18,42 Q16,52 18,64 L22,64 L24,40 Z', shirtD) + P('M46,42 Q48,52 46,64 L42,64 L40,40 Z', shirtD) +
          (id === 'SR0002' ? P('M29,39 Q32,35 35,39 Q32,42 29,39 Z', '#8ac06a') : `<circle cx="32" cy="40" r="2" fill="${gold}" stroke="${INK}" stroke-width=".8"/>`);
      case 'I0501': case 'SI0002':
        return arms(shirt) + P('M18,42 Q20,38 28,38 L36,38 Q44,38 46,42 L48,82 L16,82 Z', shirt) + P('M18,56 L46,56 L46,59 L18,59 Z', shirtD) + L('M32,40 L32,82', 0.8, shirtD) +
          (id === 'SI0002' ? star(25, 67, 2, gold) + star(39, 72, 1.6, gold) + star(30, 76, 1.2, gold) + star(38, 47, 1.4, gold) : '');
      case 'I0502':
        return arms(shirt) + P('M18,42 Q20,38 28,38 L36,38 Q44,38 46,42 L49,78 L35,78 L32,60 L29,78 L15,78 Z', shirt) + P('M24,38 L28,34 L32,40 L36,34 L40,38 L36,44 L32,40 L28,44 Z', shirtD) +
          `<circle cx="32" cy="49" r="1.2" fill="${gold}"/><circle cx="32" cy="54" r="1.2" fill="${gold}"/>`;
      case 'SN0002':
        return arms(shirtD) + P('M14,48 Q20,37 32,37 Q44,37 50,48 L32,66 Z', shirt) + L('M18,47 L46,47 M22,52 L42,52', 1.3, '#7a2a1a') + L('M26,57 L38,57', 1.3, '#2a5a7a');
      default: // tunic
        return arms(shirtD) + P(TORSO, shirt) + L('M28,38 L32,44 L36,38', 1) + P('M17,58 L47,58 L47,61 L17,61 Z', '#5a3a22') + `<rect x="30" y="57.5" width="4" height="4" fill="${gold}" stroke="${INK}" stroke-width=".8"/>`;
    }
  }

  function drawPants(id, pants, pantsD, metal, metalD, skin) {
    const legs = (f) => P('M22,63 L31.5,63 L31,86 L23,86 Z', f) + P('M32.5,63 L42,63 L41,86 L33,86 Z', f);
    switch (id) {
      case 'N0602': return P('M22,63 L31.5,63 L31,86 L23,86 Z', skin) + P('M32.5,63 L42,63 L41,86 L33,86 Z', skin) + P('M21.5,62 L42.5,62 L43,74 L33,74 L32,68 L31,74 L21,74 Z', pants);
      case 'M0601': case 'SM0003': return legs(id === 'SM0003' ? pantsD : pants) + P('M23,71 L31,71 L31,86 L23,86 Z', id === 'SM0003' ? pants : metal) + P('M33,71 L41,71 L41,86 L33,86 Z', id === 'SM0003' ? pants : metal) + E(27, 71, 3.5, 2.2, metalD) + E(37, 71, 3.5, 2.2, metalD);
      case 'R0601': case 'SR0003': return P('M23,63 L31.5,63 L30.5,86 L24,86 Z', pants) + P('M32.5,63 L41,63 L40,86 L33.5,86 Z', pants) + E(27.2, 74, 2.5, 2.8, pantsD) + E(36.8, 74, 2.5, 2.8, pantsD);
      case 'I0601': case 'SI0003': return P('M21,62 L43,62 L46,86 L18,86 Z', pants) + L('M32,62 L32,86', 0.7, pantsD);
      case 'SN0003': return legs(pants) + P('M24,70 L29,70 L29,75 L24,75 Z', pantsD) + P('M35,78 L40,78 L40,83 L35,83 Z', '#7a5a3a');
      default: return legs(pants) + L('M32,64 L32,70', 0.8, pantsD);
    }
  }

  function drawShoes(id, shoes, shoesD, metal, skin) {
    switch (id) {
      case 'N0702': return E(26.5, 89, 4.5, 2.6, skin) + E(37.5, 89, 4.5, 2.6, skin) + L('M23,88 L30,88 M34,88 L41,88', 1.4, shoesD);
      case 'M0701': case 'SM0004': return P('M22,84 L31,84 L32,91 L19,91 Z', id === 'SM0004' ? shoes : metal) + P('M33,84 L42,84 L45,91 L32,91 Z', id === 'SM0004' ? shoes : metal);
      case 'R0701': case 'SR0004': return P('M22.5,82 Q22,86 21,91 L31,91 Q31,86 31,82 Z', shoes) + P('M33,82 Q33,86 33,91 L43,91 Q42,86 41.5,82 Z', shoes) + L('M22.5,84 L31,84 M33,84 L41.5,84', 1, shoesD);
      case 'I0701': case 'SI0004': return P('M21,87 Q26,85 31,87 L31,91 L22,91 Q18,91 18,87 Z', shoes) + P('M33,87 Q38,85 43,87 Q46,87 46,91 L33,91 Z', shoes);
      case 'SN0004': return P('M22,81 L31,81 L31.5,91 L20,91 Z', shoes) + P('M33,81 L42,81 L44,91 L32.5,91 Z', shoes) + L('M22,84 L31,84 M33,84 L42,84', 1.2, '#3a2412');
      default: return P('M22.5,83 L31,83 L31.5,91 L20,91 Z', shoes) + P('M33,83 L41.5,83 L44,91 L32.5,91 Z', shoes);
    }
  }

  // ------------------------------------------------------------ guild building by tier
  A.building = function (tier, night, banner, emblem) {
    const wood = '#9a6a3c', woodD = '#6e4626', stone = '#b9ae99', stoneD = '#8d8370', roof = '#8e3b2b', roofD = '#6a2a1e';
    const win = night ? '#f6d06a' : '#3e4a5a';
    let o = '';
    // ground
    o += `<ellipse cx="200" cy="268" rx="190" ry="22" fill="#7a8a4a" stroke="${INK}" stroke-width="1.5"/>`;
    o += `<path d="M30,262 Q60,254 90,262 M300,262 Q330,256 370,263" stroke="#5a6a32" stroke-width="2" fill="none"/>`;
    if (tier === 0) {
      // crumbling plot: broken walls, rubble, a lonely sign
      o += P('M110,262 L110,200 L125,190 L132,205 L140,198 L146,262 Z', stone) + P('M230,262 L232,214 L246,206 L252,220 L262,212 L268,262 Z', stone);
      o += L('M115,220 L140,222 M114,240 L144,242 M236,232 L264,233', 1.2, stoneD);
      o += E(170, 260, 14, 6, stoneD) + E(196, 262, 9, 4, stone) + E(290, 260, 10, 4, stoneD);
      o += P('M186,262 L186,206 L192,206 L192,262 Z', woodD) + P('M160,196 L218,196 L218,226 L160,226 Z', '#d9c497') + `<text x="189" y="216" text-anchor="middle" font-family="IM Fell English SC, serif" font-size="11" fill="${INK}">GUILD</text>`;
      o += P('M150,250 Q160,236 172,250', 'none') + P('M208,252 Q216,240 226,252', 'none');
      return wrap(o);
    }
    const w = 90 + tier * 22, x0 = 200 - w / 2, top = 200 - tier * 12;
    const wallC = tier >= 2 ? stone : wood, wallD = tier >= 2 ? stoneD : woodD;
    // towers
    if (tier >= 3) o += tower(x0 - 26, top - 30, 36, wallC, wallD, roof, roofD, win, tier);
    if (tier >= 4) o += tower(x0 + w - 10, top - 30, 36, wallC, wallD, roof, roofD, win, tier);
    // main hall
    o += P(`M${x0},262 L${x0},${top} L${x0 + w},${top} L${x0 + w},262 Z`, wallC);
    if (tier >= 2) for (let y = top + 16; y < 262; y += 16) o += L(`M${x0 + 2},${y} L${x0 + w - 2},${y}`, 0.8, wallD);
    else for (let x = x0 + 12; x < x0 + w; x += 12) o += L(`M${x},${top + 2} L${x},260`, 0.8, wallD);
    // roof
    const rc = tier >= 5 ? '#c99a2e' : roof, rcD = tier >= 5 ? '#9a7420' : roofD;
    o += P(`M${x0 - 12},${top + 2} L200,${top - 50 - tier * 4} L${x0 + w + 12},${top + 2} Z`, rc);
    o += L(`M${x0 + 10},${top - 8} L200,${top - 40 - tier * 4} M${x0 + w - 10},${top - 8} L200,${top - 40 - tier * 4}`, 1, rcD);
    if (tier >= 6) o += P(`M196,${top - 50 - tier * 4} L200,${top - 82 - tier * 4} L204,${top - 50 - tier * 4} Z`, '#9fd6ec') + `<circle cx="200" cy="${top - 86 - tier * 4}" r="5" fill="#bfeaf8" stroke="${INK}" stroke-width="1.2"/>`;
    // door
    o += P(`M188,262 L188,236 Q200,224 212,236 L212,262 Z`, woodD) + `<circle cx="207" cy="249" r="1.6" fill="#d6a63c"/>`;
    // windows
    const wins = Math.min(4, tier + 1);
    for (let i = 0; i < wins; i++) {
      const wx = x0 + 14 + i * ((w - 40) / Math.max(1, wins - 1));
      if (Math.abs(wx + 6 - 200) < 18) continue;
      o += P(`M${wx},${top + 22} L${wx + 12},${top + 22} L${wx + 12},${top + 40} L${wx},${top + 40} Z`, win) + L(`M${wx + 6},${top + 22} L${wx + 6},${top + 40} M${wx},${top + 31} L${wx + 12},${top + 31}`, 0.8);
    }
    // banner from the gable
    o += A.bannerFlag(200, top - 18, banner, emblem, 0.9);
    // flags on towers
    if (tier >= 3) o += L(`M${x0 - 8},${top - 70} L${x0 - 8},${top - 98}`, 1.5) + `<path d="M${x0 - 8},${top - 98} L${x0 + 8},${top - 92} L${x0 - 8},${top - 86} Z" fill="${banner}" stroke="${INK}" stroke-width="1"/>`;
    // barrels & crates for flavor
    o += E(x0 - 6, 254, 7, 9, '#8a5a2e') + L(`M${x0 - 13},250 L${x0 + 1},250 M${x0 - 13},258 L${x0 + 1},258`, 0.8);
    if (tier >= 2) o += P(`M${x0 + w + 2},262 L${x0 + w + 2},246 L${x0 + w + 18},246 L${x0 + w + 18},262 Z`, '#b0824a') + L(`M${x0 + w + 2},246 L${x0 + w + 18},262 M${x0 + w + 18},246 L${x0 + w + 2},262`, 0.8);
    return wrap(o);
  };
  function tower(x, y, w, c, d, roof, roofD, win, tier) {
    let o = P(`M${x},262 L${x},${y} L${x + w},${y} L${x + w},262 Z`, c);
    for (let yy = y + 14; yy < 262; yy += 14) o += L(`M${x + 2},${yy} L${x + w - 2},${yy}`, 0.7, d);
    o += P(`M${x - 5},${y + 2} L${x + w / 2},${y - 40} L${x + w + 5},${y + 2} Z`, tier >= 5 ? '#c99a2e' : roof);
    o += P(`M${x + w / 2 - 5},${y + 18} L${x + w / 2 + 5},${y + 18} L${x + w / 2 + 5},${y + 34} L${x + w / 2 - 5},${y + 34} Z`, win);
    return o;
  }
  function wrap(o) { return o; }

  A.bannerFlag = function (cx, y, color, emblemId, s) {
    s = s || 1;
    const w = 26 * s, h = 36 * s;
    let o = P(`M${cx - w / 2},${y} L${cx + w / 2},${y} L${cx + w / 2},${y + h} L${cx},${y + h - 8 * s} L${cx - w / 2},${y + h} Z`, color);
    o += `<g transform="translate(${cx - 9 * s},${y + 6 * s}) scale(${0.75 * s})">${A.emblemPaths(emblemId, color)}</g>`;
    return o;
  };

  // emblem drawn in a 24×24 box
  A.emblemPaths = function (id, bg) {
    const light = ['#e8d9b5', '#c9a03a'].includes(bg);
    const c = light ? INK : '#f3e6c4';
    const st = `stroke="${c}" stroke-width="1.8" fill="none" stroke-linecap="round" stroke-linejoin="round"`;
    switch (id) {
      case 'emb_sword': return `<path d="M12,2 L12,17 M7,15 L17,15 M12,17 L12,22" ${st}/>`;
      case 'emb_bow': return `<path d="M7,2 Q19,12 7,22 M7,2 L7,22 M5,12 L20,12 M17,9 L20,12 L17,15" ${st}/>`;
      case 'emb_staff': return `<path d="M12,7 L12,22" ${st}/><circle cx="12" cy="5" r="3" ${st}/>`;
      case 'emb_tank': return `<path d="M6,6 L16,6 L16,20 L6,20 Z M16,9 Q21,9 21,13 Q21,17 16,17 M6,6 Q11,2 16,6" ${st}/>`;
      case 'emb_key': return `<circle cx="7" cy="12" r="4" ${st}/><path d="M11,12 L21,12 M17,12 L17,16 M20,12 L20,15" ${st}/>`;
      case 'emb_crown': return `<path d="M3,18 L5,7 L9,13 L12,5 L15,13 L19,7 L21,18 Z" ${st}/>`;
      case 'emb_dragon': return `<path d="M3,18 Q8,4 14,8 Q18,4 21,6 Q18,9 18,12 Q22,16 16,20 Q12,14 8,18 Q6,16 3,18 Z" ${st}/>`;
      default: return `<path d="M5,4 L19,4 L19,12 Q19,19 12,22 Q5,19 5,12 Z M12,6 L12,19 M7,11 L17,11" ${st}/>`;
    }
  };

  // full guild sign (resource bar)
  A.guildSign = function (cos, size) {
    const ban = GC.SIGN_COSMETICS.find((x) => x.id === cos.banner) || GC.SIGN_COSMETICS[0];
    const frm = GC.SIGN_COSMETICS.find((x) => x.id === cos.frame) || GC.SIGN_COSMETICS.find((x) => x.kind === 'frame');
    const fw = frm.id === 'frm_thorn' ? 'stroke-dasharray="3 2"' : '';
    return `<svg viewBox="0 0 40 46" width="${size || 40}" height="${(size || 40) * 1.15}" class="sign">
      <path d="M4,3 L36,3 L36,34 L20,44 L4,34 Z" fill="${ban.color}" stroke="${frm.color}" stroke-width="3" ${fw}/>
      <path d="M4,3 L36,3 L36,34 L20,44 L4,34 Z" fill="none" stroke="${INK}" stroke-width="1"/>
      <g transform="translate(8,8)">${A.emblemPaths(cos.emblem, ban.color)}</g></svg>`;
  };

  // ------------------------------------------------------------ sky
  A.sky = function (frac) {
    // frac 0..1 through day. Night <0.22 or >0.8
    const night = frac < 0.22 || frac > 0.8;
    const dawn = frac >= 0.22 && frac < 0.3, dusk = frac > 0.72 && frac <= 0.8;
    const top = night ? '#1d2440' : dawn ? '#e9b98a' : dusk ? '#c87a5a' : '#a8c8d8';
    const bot = night ? '#3a3a5a' : dawn ? '#f3dcb0' : dusk ? '#e8b07a' : '#e8e0c8';
    const ang = ((frac - 0.25) / 0.5) * Math.PI;
    let body;
    if (!night) {
      const x = 200 - Math.cos(ang) * 170, y = 200 - Math.sin(ang) * 160;
      body = `<circle cx="${x}" cy="${y}" r="18" fill="#f6d36a" stroke="${INK}" stroke-width="1.5"/>`;
    } else {
      const nf = frac > 0.8 ? (frac - 0.8) / 0.42 : (frac + 0.2) / 0.42;
      const a = nf * Math.PI;
      const x = 200 - Math.cos(a) * 170, y = 200 - Math.sin(a) * 150;
      body = `<circle cx="${x}" cy="${y}" r="15" fill="#efe9d2" stroke="${INK}" stroke-width="1.5"/><circle cx="${x + 6}" cy="${y - 4}" r="12" fill="${top}"/>`;
      for (let i = 0; i < 18; i++) body += `<circle cx="${(i * 97) % 400}" cy="${(i * 53) % 150 + 10}" r="${i % 3 ? 0.9 : 1.5}" fill="#fff8d8" opacity=".8"/>`;
    }
    const clouds = night ? '' : `<path d="M60,70 q10,-14 24,-6 q10,-10 22,0 q12,0 10,10 l-58,0 q-8,-4 2,-4z" fill="#fffaf0" stroke="${INK}" stroke-width="1" opacity=".9"/>
      <path d="M280,50 q8,-12 20,-5 q9,-9 19,0 q11,0 9,9 l-50,0 q-7,-3 2,-4z" fill="#fffaf0" stroke="${INK}" stroke-width="1" opacity=".9"/>`;
    return { top, bot, body, clouds, night };
  };

  // ------------------------------------------------------------ chest (donation box) — fill 0..4
  A.chest = function (fill) {
    const coins = [];
    const n = [0, 3, 7, 12, 18][fill] || 0;
    for (let i = 0; i < n; i++) coins.push(`<ellipse cx="${30 + (i * 13) % 40}" cy="${44 - Math.floor(i / 4) * 4}" rx="5" ry="2.4" fill="#e3b341" stroke="${INK}" stroke-width=".8"/>`);
    const open = fill > 0;
    return `<svg viewBox="0 0 100 80" class="chest">
      ${open ? `<path d="M18,38 L22,12 L78,12 L82,38 Z" fill="#8a5a2e" stroke="${INK}" stroke-width="1.5"/>` : ''}
      ${coins.join('')}
      <path d="M16,38 L84,38 L84,72 L16,72 Z" fill="#9a6a3c" stroke="${INK}" stroke-width="1.5"/>
      ${!open ? `<path d="M16,38 Q50,18 84,38 Z" fill="#8a5a2e" stroke="${INK}" stroke-width="1.5"/>` : ''}
      <path d="M16,48 L84,48 M30,38 L30,72 M70,38 L70,72" stroke="#5b5f63" stroke-width="3"/>
      <rect x="45" y="44" width="10" height="10" fill="#d6a63c" stroke="${INK}" stroke-width="1"/></svg>`;
  };

  // ------------------------------------------------------------ icons (24×24)
  const IC = {
    training: '<path d="M12,3 L12,21 M7,8 L17,8 M9,21 L15,21"/><circle cx="12" cy="5" r="2.5"/><path d="M8,12 L16,12 L15,17 L9,17 Z"/>',
    donation: '<path d="M3,10 L21,10 L21,20 L3,20 Z M3,10 Q12,3 21,10 M3,14 L21,14"/><rect x="10" y="12" width="4" height="4"/>',
    store: '<path d="M12,3 L12,20 M5,20 L19,20 M4,7 L20,7 M4,7 L2,13 L6,13 Z M20,7 L18,13 L22,13 Z"/>',
    skills: '<path d="M3,5 Q8,3 12,6 Q16,3 21,5 L21,19 Q16,17 12,20 Q8,17 3,19 Z M12,6 L12,20"/>',
    jobBoard: '<path d="M4,4 L20,4 L20,16 L4,16 Z M7,16 L7,21 M17,16 L17,21 M7,8 L12,8 M7,11 L16,11"/><circle cx="16" cy="7.5" r="1.2"/>',
    roster: '<path d="M5,14 Q5,4 12,4 Q19,4 19,14 L19,17 L5,17 Z M5,12 L19,12 M11,12 L11,20 L13,20 L13,12"/>',
    inventory: '<path d="M6,9 L18,9 L20,21 L4,21 Z M9,9 Q9,4 12,4 Q15,4 15,9 M9,14 L15,14"/>',
    expeditions: '<path d="M3,5 L9,3 L15,5 L21,3 L21,19 L15,21 L9,19 L3,21 Z M9,3 L9,19 M15,5 L15,21 M11,9 L13,11 M13,9 L11,11"/>',
    heroTraining: '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4.5"/><circle cx="12" cy="12" r="1.2"/>',
    tavern: '<path d="M5,6 L15,6 L15,21 L5,21 Z M15,9 Q20,9 20,13.5 Q20,18 15,18 M5,6 Q7,2 10,4 Q13,2 15,6"/>',
    transmutation: '<path d="M9,3 L15,3 M10,3 L10,9 L4,19 Q3,21 6,21 L18,21 Q21,21 20,19 L14,9 L14,3 M7,15 L17,15"/>',
    cosmetics: '<path d="M6,3 L6,21 M6,4 L18,4 L18,14 L12,11 L6,14"/>',
    guild: '<path d="M3,21 L3,9 L6,9 L6,6 L9,6 L9,9 L15,9 L15,6 L18,6 L18,9 L21,9 L21,21 Z M10,21 L10,15 Q12,13 14,15 L14,21"/>',
    multiplayer: '<circle cx="8" cy="8" r="3"/><circle cx="16" cy="8" r="3"/><path d="M2,20 Q2,13 8,13 Q14,13 14,20 M10,20 Q10,13 16,13 Q22,13 22,20"/>',
    settings: '<circle cx="12" cy="12" r="3.2"/><path d="M12,2 L12,5 M12,19 L12,22 M2,12 L5,12 M19,12 L22,12 M4.9,4.9 L7,7 M17,17 L19.1,19.1 M4.9,19.1 L7,17 M17,7 L19.1,4.9"/>',
    lock: '<path d="M6,11 L18,11 L18,21 L6,21 Z M8,11 L8,7 Q8,3 12,3 Q16,3 16,7 L16,11"/>',
    gold: '<circle cx="12" cy="12" r="8"/><path d="M12,7 L12,17 M9,9 Q12,7 15,9 M9,15 Q12,17 15,15"/>',
    renown: '<path d="M12,3 L14.6,9 L21,9.5 L16,13.6 L17.6,20 L12,16.5 L6.4,20 L8,13.6 L3,9.5 L9.4,9 Z"/>',
    sun: '<circle cx="12" cy="12" r="4.5"/><path d="M12,2 L12,5 M12,19 L12,22 M2,12 L5,12 M19,12 L22,12 M5,5 L7,7 M17,17 L19,19 M5,19 L7,17 M17,7 L19,5"/>',
    moon: '<path d="M15,3 Q7,4 7,12 Q7,20 15,21 Q9,17 9,12 Q9,7 15,3 Z"/>',
    close: '<path d="M6,6 L18,18 M18,6 L6,18"/>',
    weapon: '<path d="M18,3 L21,3 L21,6 L9,18 L6,15 Z M5,14 L10,19 M4,20 L7,17"/>',
    ring: '<circle cx="12" cy="14" r="6"/><path d="M9,7 L12,3 L15,7 Z"/>',
    trinket: '<path d="M5,3 Q12,10 19,3 M12,8 L12,11"/><path d="M12,11 L16,15 L12,21 L8,15 Z"/>',
    rune: '<path d="M6,3 L18,3 L20,12 L18,21 L6,21 L4,12 Z M12,7 L12,17 M9,9 L12,12 L15,9"/>',
    star: '<path d="M12,3 L14.6,9 L21,9.5 L16,13.6 L17.6,20 L12,16.5 L6.4,20 L8,13.6 L3,9.5 L9.4,9 Z"/>',
    sword: '<path d="M18,3 L21,3 L21,6 L9,18 L6,15 Z M5,14 L10,19"/>',
    chat: '<path d="M4,5 L20,5 L20,16 L10,16 L6,20 L6,16 L4,16 Z"/>'
  };
  A.icon = function (name, cls) {
    return `<svg viewBox="0 0 24 24" class="ic ${cls || ''}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">${IC[name] || IC.star}</svg>`;
  };

  // material / item icon as a small badge
  A.matIcon = function (id) {
    const m = GC.MATERIALS[id];
    if (!m) return '';
    const c = m.color;
    let shape;
    switch (m.cat) {
      case 'gather': shape = `<path d="M5,17 L9,7 L15,6 L19,15 L13,19 Z" fill="${c}" stroke="${INK}" stroke-width="1.2"/>`; break;
      case 'hunt': shape = `<path d="M6,5 Q12,8 18,5 L19,18 Q12,21 5,18 Z" fill="${c}" stroke="${INK}" stroke-width="1.2"/>`; break;
      case 'fish': shape = `<path d="M3,12 Q9,5 16,12 Q9,19 3,12 Z M16,12 L21,8 L21,16 Z" fill="${c}" stroke="${INK}" stroke-width="1.2"/>`; break;
      default: shape = `<path d="M9,3 L15,3 L14,8 Q19,11 18,16 Q16,21 12,21 Q8,21 6,16 Q5,11 10,8 Z" fill="${c}" stroke="${INK}" stroke-width="1.2"/>`;
    }
    return `<svg viewBox="0 0 24 24" class="mi">${shape}</svg>`;
  };
  A.itemIcon = function (it) {
    const b = GC.ITEMS[it.baseId];
    const r = GC.RARITIES[it.rarity];
    return `<span class="iicon" style="--rc:${r.color}">${A.icon(b.slot)}</span>`;
  };

  GC.Art = A;
})(window.GC);
