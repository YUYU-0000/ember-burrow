(() => {
  const AMB = {
    deep: [0.42, 0.45, 0.7], dawn: [0.62, 0.62, 0.8], morning: [1, 0.98, 0.98],
    day: [1.04, 1.04, 1.06], dusk: [0.94, 0.92, 0.98], night: [0.48, 0.52, 0.76],
  };
  const AMB_OUT = { deep: [0.3, 0.33, 0.52], night: [0.3, 0.33, 0.52], dawn: [0.48, 0.5, 0.66], dusk: [0.78, 0.76, 0.86] };
  const FIRE = { x: 62, y: 53 }, TREE = { x: 100, y: 36 };
  const BRIGHT = ['morning', 'day', 'dusk'];
  const FIRE_RIM = '#6E4C4C', SUN_RIM = '#5E566E';
  const hasSun = (name) => (['day', 'morning'].includes(name) ? 1 : 0);

  function ambFor(time, litK, openK) {
    const litAmb = AMB[time], outAmb = AMB_OUT[time] || litAmb;
    const closedMul = BRIGHT.includes(time) ? 0.72 : 0.75;
    const curtMul = closedMul + (1 - closedMul) * openK;
    return [0, 1, 2].map((i) => (outAmb[i] + (litAmb[i] - outAmb[i]) * litK) * curtMul);
  }

  function at(x, y) {
    const R = Nest.room;
    const { a, b, k } = R.blend;
    const litK = R.litK, treeK = R.treeK, openK = R.openK;
    const d = Math.hypot(x - FIRE.x, (y - FIRE.y) * 1.2);
    const warmLit = Math.max(0, 1 - d / 62) ** 1.5 * 0.6;
    const warmOut = Math.max(0, 1 - d / 22) ** 1.5 * 0.3;
    const warm = warmOut + (warmLit - warmOut) * litK;

    const ambA = ambFor(a, litK, openK), ambB = ambFor(b, litK, openK);
    const amb = a === b ? ambA : ambA.map((v, i) => v + (ambB[i] - v) * k);
    const dark = amb[0] < 1;
    const liftLit = Math.max(0, 1 - d / 75) ** 0.9;
    const liftOut = Math.max(0, 1 - d / 30) ** 0.9 * 0.4;
    const lift = dark ? liftOut + (liftLit - liftOut) * litK : 0;
    const tl = dark ? treeK * Math.max(0, 1 - Math.hypot(x - TREE.x, y - TREE.y) / 26) * 0.25 : 0;
    return { warm, m: amb.map((v) => Math.min(1, v + Math.max(0, 1 - v) * (lift * 0.85 + tl))) };
  }

  const tmp = document.createElement('canvas');
  const t = tmp.getContext('2d');

  function lit(im, x, y, strength = 1) {
    const { warm, m } = at(x, y);
    const w = warm * 0.45 * strength;
    const mr = 1 + (m[0] - 1) * strength, mg = 1 + (m[1] - 1) * strength, mb = 1 + (m[2] - 1) * strength;
    if (w < 0.01 && Math.abs(mr - 1) < 0.01 && Math.abs(mg - 1) < 0.01 && Math.abs(mb - 1) < 0.01) return im;
    tmp.width = im.width; tmp.height = im.height;
    t.drawImage(im, 0, 0);
    if (w >= 0.01) {
      t.globalCompositeOperation = 'source-atop';
      t.fillStyle = `rgba(255,180,90,${w})`;
      t.fillRect(0, 0, im.width, im.height);
    }
    t.globalCompositeOperation = 'multiply';
    t.fillStyle = `rgb(${Math.min(255, Math.round(mr * 255))},${Math.min(255, Math.round(mg * 255))},${Math.min(255, Math.round(mb * 255))})`;
    t.fillRect(0, 0, im.width, im.height);
    t.globalCompositeOperation = 'destination-in';
    t.drawImage(im, 0, 0);
    t.globalCompositeOperation = 'source-over';
    return tmp;
  }

  function draw(ctx, im, x, y, strength = 1) {
    ctx.drawImage(lit(im, x + im.width / 2, y + im.height / 2, strength), x, y);
  }

  function tint(hex, x, y, strength = 1) {
    let r = parseInt(hex.slice(1, 3), 16), g = parseInt(hex.slice(3, 5), 16), b = parseInt(hex.slice(5, 7), 16);
    const { warm, m } = at(x, y);
    const w = warm * 0.45 * strength;
    r += (255 - r) * w; g += (180 - g) * w; b += (90 - b) * w;
    const mr = 1 + (m[0] - 1) * strength, mg = 1 + (m[1] - 1) * strength, mb = 1 + (m[2] - 1) * strength;
    return `rgb(${Math.min(255, Math.round(r * mr))},${Math.min(255, Math.round(g * mg))},${Math.min(255, Math.round(b * mb))})`;
  }

  function rimAt(x, y) {
    const R = Nest.room, { a, b, k } = R.blend;
    const fire = R.litK * Math.min(1, Math.max(0, 1 - Math.hypot(x - FIRE.x, (y - FIRE.y) * 1.2) / 34) * 1.6);
    const dy = y - 63;
    const sunK = (hasSun(a) + (hasSun(b) - hasSun(a)) * k) * R.openK;
    const sun = sunK > 0 && dy >= 0 && x >= 8 + dy * 0.6 && x <= 36 + dy * 1.2 ? 0.8 * sunK : 0;
    return fire >= sun ? { k: fire, color: FIRE_RIM } : { k: sun, color: SUN_RIM };
  }

  Nest.light = { at, lit, draw, tint, rimAt };
})();
