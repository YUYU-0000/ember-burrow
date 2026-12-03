(() => {
  const GX0 = 8, GY0 = 10, GW = 30, GH = 28;
  const STOPS = [
    [0.0, [100, 111, 150]], [2.5, [90, 100, 136]], [4.8, [184, 176, 208]],
    [6.3, [242, 220, 224]], [8.0, [244, 244, 246]], [10.5, [255, 255, 255]],
    [14.5, [255, 255, 255]], [16.5, [244, 222, 200]], [17.8, [232, 200, 204]],
    [19.2, [150, 156, 190]], [20.8, [116, 128, 172]],
  ];
  const clamp01 = (v) => Nest.clamp(v, 0, 1);

  function blendStop(h) {
    h = ((h % 24) + 24) % 24;
    let i = STOPS.length - 1;
    for (let j = 0; j < STOPS.length; j++) if (h >= STOPS[j][0]) i = j;
    const next = (i + 1) % STOPS.length;
    const span = (STOPS[next][0] - STOPS[i][0] + 24) % 24;
    const t = span ? ((h - STOPS[i][0] + 24) % 24) / span : 0;
    return { i, next, k: Nest.easeIO(t) };
  }

  function snowColor(h) {
    const { i, next, k } = blendStop(h);
    const a = STOPS[i][1], b = STOPS[next][1];
    const ch = (n) => Math.round(a[n] + (b[n] - a[n]) * k);
    return `rgb(${ch(0)},${ch(1)},${ch(2)})`;
  }

  function drawPair(ctx, prefix, i, next, k) {
    ctx.globalAlpha = 1;
    ctx.drawImage(Nest.img[`${prefix}${i}`], GX0, GY0);
    if (i !== next && k > 0.005) {
      ctx.globalAlpha = k;
      ctx.drawImage(Nest.img[`${prefix}${next}`], GX0, GY0);
      ctx.globalAlpha = 1;
    }
  }

  function draw(ctx, h, clock) {
    h = ((h % 24) + 24) % 24;
    const { i, next, k } = blendStop(h);

    ctx.save();
    ctx.beginPath();
    ctx.rect(GX0, GY0, GW, GH);
    ctx.clip();

    drawPair(ctx, 'sky_bg', i, next, k);

    let starA = 0;
    if (h >= 18.5) starA = clamp01((h - 18.5) / 2.0);
    else if (h < 4.5) starA = 1;
    else if (h < 6.0) starA = clamp01((6.0 - h) / 1.5);
    if (starA > 0.01) {
      const tw = (Math.sin(clock * 1.4) + 1) * 0.5;
      ctx.globalAlpha = starA * (1 - tw);
      ctx.drawImage(Nest.img.sky_stars0, GX0, GY0);
      ctx.globalAlpha = starA * tw;
      ctx.drawImage(Nest.img.sky_stars1, GX0, GY0);
      ctx.globalAlpha = 1;
    }

    if (h >= 5.8 && h <= 18.3) {
      const p = clamp01((h - 6.0) / 12.15);
      const sx = Math.round(10 + p * 26) - 3;
      const sy = Math.round(27 - Math.sin(Math.PI * p) * 14) - 3;
      ctx.globalAlpha = clamp01(Math.min((h - 5.8) / 0.5, (18.3 - h) / 0.5));
      ctx.drawImage(Nest.img.sky_sun, sx, sy);
      ctx.globalAlpha = 1;
    }
    if (h >= 18.75 || h <= 5.5) {
      const mh = h >= 18.75 ? h - 18.75 : h + 5.25;
      const p = clamp01(mh / 10.75);
      const mx = Math.round(11 + p * 24) - 2;
      const my = Math.round(24 - Math.sin(Math.PI * p) * 11) - 2;
      ctx.globalAlpha = clamp01(Math.min(mh / 0.6, (10.75 - mh) / 0.6));
      ctx.drawImage(Nest.img.sky_moon, mx, my);
      ctx.globalAlpha = 1;
    }

    drawPair(ctx, 'sky_land', i, next, k);

    if (Nest.light) Nest.light.draw(ctx, Nest.img.sky_bars, GX0, GY0);
    else ctx.drawImage(Nest.img.sky_bars, GX0, GY0);
    ctx.drawImage(Nest.img.sky_frost, GX0, GY0);

    ctx.restore();
  }

  Nest.sky = { draw, snowColor };
})();
