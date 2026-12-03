(() => {
  const CLICK_FADE = 0.25;
  const FIRE_FADE = 0.6;
  const FLARE_SEC = 2.5;

  const TREE = { x0: 86, x1: 115, y0: 8, y1: 56 };
  const CURTAIN = { x0: 2, x1: 43, y0: 4, y1: 48 };
  const HEARTH = { x0: 54, x1: 70, y0: 40, y1: 60 };
  const GLASS = { x0: 8, y0: 10, x1: 38, y1: 38, barX: [22, 23], barY: [23, 24], snowTop: 34 };
  const BOUNDS = {
    wallL: 7, wallR: 113, ceil: 5,
    tentX: 40, tentWalkX: 39,
    floorMin: 78, floorTent: 83, floorDef: 81, floorMax: 84,
    pad: { x0: 52, x1: 72, top: 74 },
  };
  const SPOT = {
    bed: { x: 21, y: 81 },
    fire: { x: 62, y: 79 },
    tree: { x: 84, y: 80 },
    window: { x: 44, y: 78 },
  };

  const STOPS = [
    [2, 'deep'], [5, 'dawn'], [7.5, 'morning'], [10, 'day'],
    [15, 'day'], [17.5, 'dusk'], [20, 'night'], [22.5, 'night'],
  ];
  function skyBlend(h) {
    h = ((h % 24) + 24) % 24;
    let i = STOPS.length - 1;
    for (let j = 0; j < STOPS.length; j++) if (h >= STOPS[j][0]) i = j;
    const [h0, a] = STOPS[i];
    const [h1, b] = STOPS[(i + 1) % STOPS.length];
    const span = (h1 - h0 + 24) % 24;
    const t = span ? ((h - h0 + 24) % 24) / span : 0;
    const k = a === b ? 0 : Nest.easeIO(t);
    return { a, b, k };
  }

  const LIGHT_SPOTS = [
    [98, 18], [102, 21], [95, 24], [103, 27], [92, 31], [99, 29], [106, 34], [96, 35], [90, 41],
    [102, 38], [108, 41], [94, 46], [100, 45], [87, 52], [104, 48], [111, 50], [92, 53], [98, 54],
  ];
  const LIGHTS = ['#FF5A5A', '#FFD24A', '#5AB4FF', '#7AE07A', '#FF9AD0'];
  const twinkle = LIGHT_SPOTS.map(() => ({
    val: Nest.rnd(0.5, 1),
    target: 1,
    t: Math.random() * 2.5,
  }));

  const inside = (r, x, y) => x >= r.x0 && x <= r.x1 && y >= r.y0 && y <= r.y1;
  const isNight = (t) => ['night', 'deep', 'dawn'].includes(t);
  const imgName = (time, st) => `room_${time}_${st.treeOn ? 'on' : 'off'}_${st.curt}_${st.lit ? 'lit' : 'out'}`;
  const moveToward = (cur, target, step) => (cur < target ? Math.min(target, cur + step) : Math.max(target, cur - step));
  const mixHex = (a, b, k) => {
    const p = (h, i) => parseInt(h.slice(i, i + 2), 16);
    const ch = (i) => Math.round(p(a, i) + (p(b, i) - p(a, i)) * k);
    return `rgb(${ch(1)},${ch(3)},${ch(5)})`;
  };

  const store = Nest.store('burrow.room');
  const saved = store.load() || {};
  const initTree = saved.treeOn !== false;
  const initCurt = saved.curt === 'closed' ? 'closed' : 'open';
  const initLit = saved.lit !== false;

  const room = {
    time: 'day',
    blend: { a: 'day', b: 'day', k: 0 },
    fade: 1, fadeDur: 1,
    litK: initLit ? 1 : 0,
    treeK: initTree ? 1 : 0,
    openK: initCurt === 'open' ? 1 : 0,
    flare: 0, fireT: 0, fireK: 0, glow: 0.06, glowTo: 0.06,
    candleVal: 0.2, candleTo: 0.2,
    embers: [],
    treeOn: initTree,
    curt: initCurt,
    lit: initLit,
    SPOT, BOUNDS, HEARTH, GLASS,
  };
  const save = () => store.save({ treeOn: room.treeOn, curt: room.curt, lit: room.lit });

  room.night = () => isNight(room.time);
  room.daylight = () => !room.night();
  room.darkness = () => {
    const { a, b, k } = room.blend;
    return (isNight(a) ? 1 : 0) + ((isNight(b) ? 1 : 0) - (isNight(a) ? 1 : 0)) * k;
  };

  const prevBuf = document.createElement('canvas');
  prevBuf.width = 120; prevBuf.height = 90;
  const pctx = prevBuf.getContext('2d');
  const nextBuf = document.createElement('canvas');
  nextBuf.width = 120; nextBuf.height = 90;
  const nctx = nextBuf.getContext('2d');
  let hasPrevSnap = false;

  function drawSky(ctx, st) {
    const { a, b, k } = room.blend;
    ctx.drawImage(Nest.img[imgName(a, st)], 0, 0);
    if (a !== b && k > 0) {
      ctx.globalAlpha = k;
      ctx.drawImage(Nest.img[imgName(b, st)], 0, 0);
      ctx.globalAlpha = 1;
    }
    if (st.curt === 'open' && Nest.sky) Nest.sky.draw(ctx, Nest.minutes() / 60, Nest.clock);
  }

  function snapshotCurrent(before) {
    if (!Nest.img[imgName(room.blend.a, before)]) { hasPrevSnap = false; return; }
    if (room.fade < 1 && hasPrevSnap) {
      drawSky(nctx, before);
      pctx.globalAlpha = room.fade;
      pctx.drawImage(nextBuf, 0, 0);
      pctx.globalAlpha = 1;
    } else {
      drawSky(pctx, before);
    }
    hasPrevSnap = true;
  }

  function change(apply, dur) {
    const before = { treeOn: room.treeOn, curt: room.curt, lit: room.lit };
    apply();
    if (before.treeOn === room.treeOn && before.curt === room.curt && before.lit === room.lit) return;
    const rem = room.fade < 1 ? (1 - room.fade) * room.fadeDur : 0;
    snapshotCurrent(before);
    room.fade = 0;
    room.fadeDur = Math.max(dur, rem);
  }

  room.update = (dt) => {
    room.blend = skyBlend(Nest.minutes() / 60);
    room.time = room.blend.k < 0.5 ? room.blend.a : room.blend.b;
    if (room.fade < 1) room.fade = Math.min(1, room.fade + dt / room.fadeDur);
    if (room.fade >= 1) hasPrevSnap = false;

    room.litK = moveToward(room.litK, room.lit ? 1 : 0, dt / FIRE_FADE);
    room.treeK = moveToward(room.treeK, room.treeOn ? 1 : 0, dt / CLICK_FADE);
    room.openK = moveToward(room.openK, room.curt === 'open' ? 1 : 0, dt / CLICK_FADE);

    room.flare = Math.max(0, room.flare - dt);
    room.fireT -= dt;
    if (room.fireT <= 0) {
      room.fireK = (room.fireK + 1 + Math.floor(Math.random() * 5)) % 6;
      room.fireT = room.flare > 0 ? 0.07 : Nest.rnd(0.1, 0.16);
      room.glowTo = Nest.rnd(0.045, 0.085);
      room.candleTo = Math.random() < 0.25 ? Nest.rnd(0.7, 1) : Nest.rnd(0, 0.35);
      room.embers = Array.from({ length: 11 }, () => Math.random() < 0.35);
    }
    room.glow += (room.glowTo - room.glow) * Math.min(1, dt * 8);
    room.candleVal += (room.candleTo - room.candleVal) * Math.min(1, dt * 7);

    for (const w of twinkle) {
      w.t -= dt;
      if (w.t <= 0) {
        w.target = w.target > 0.65 ? Nest.rnd(0.32, 0.5) : 1;
        w.t = w.target < 0.65 ? Nest.rnd(0.35, 0.75) : Nest.rnd(0.9, 3.2);
      }
      w.val += (w.target - w.val) * Math.min(1, dt * 5);
    }
  };

  room.click = (x, y) => {
    if (inside(TREE, x, y)) {
      change(() => { room.treeOn = !room.treeOn; }, CLICK_FADE);
      save();
      Nest.emit('tree', room.treeOn);
      return true;
    }
    if (inside(CURTAIN, x, y)) {
      change(() => { room.curt = room.curt === 'open' ? 'closed' : 'open'; }, CLICK_FADE);
      save();
      Nest.emit('curtain', room.curt);
      return true;
    }
    if (inside(HEARTH, x, y)) {
      room.setFire(!room.lit);
      return true;
    }
    return false;
  };

  room.setFire = (lit) => {
    if (lit === room.lit) return;
    change(() => { room.lit = lit; }, FIRE_FADE);
    save();
    if (lit) room.stoke();
    else for (let i = 0; i < 6; i++) Nest.after(i * 0.25, () => { if (!room.lit) Nest.fx.smoke(); });
    Nest.emit('fire', lit);
  };

  room.stoke = (sec = FLARE_SEC, sparks = 12) => {
    room.flare = Math.max(room.flare, sec);
    for (let i = 0; i < sparks; i++) Nest.after(i * 0.08, () => { if (room.lit) Nest.fx.spark(true); });
  };

  room.draw = (ctx) => {
    if (room.fade < 1 && hasPrevSnap) {
      ctx.drawImage(prevBuf, 0, 0);
      drawSky(nctx, room);
      ctx.globalAlpha = room.fade;
      ctx.drawImage(nextBuf, 0, 0);
      ctx.globalAlpha = 1;
    } else {
      drawSky(ctx, room);
    }

    if (room.litK < 1) {
      ctx.globalAlpha = 1 - room.litK;
      room.embers.forEach((on, i) => { ctx.fillStyle = on ? '#E0602A' : '#7A2A1A'; ctx.fillRect(57 + i, 57, 1, 1); });
    }
    if (room.litK > 0) {
      ctx.globalAlpha = room.litK;
      ctx.drawImage(Nest.img[`fire_${room.fireK}`], 56, room.flare > 0 ? 43 : 44);
    }
    ctx.globalAlpha = 1;

    ctx.fillStyle = mixHex('#FFD46A', '#FFF2B0', room.candleVal);
    ctx.fillRect(50, 23, 1, 1);

    if (room.treeK > 0) {
      LIGHT_SPOTS.forEach(([x, y], i) => {
        ctx.globalAlpha = room.treeK * twinkle[i].val;
        ctx.fillStyle = LIGHTS[i % LIGHTS.length];
        ctx.fillRect(x, y, 1, 1);
      });
      ctx.globalAlpha = room.treeK;
      ctx.drawImage(Nest.img.tree_star0, 98, 9);
      ctx.globalAlpha = room.treeK * ((Math.sin(Nest.clock * 2.2) + 1) * 0.5);
      ctx.drawImage(Nest.img.tree_star1, 98, 9);
      ctx.globalAlpha = 1;
    }
  };

  room.drawGlow = (ctx) => {
    if (room.litK <= 0 && room.treeK <= 0) return;
    const dark = room.darkness();
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    if (room.litK > 0) {
      const k = (room.glow + (room.flare > 0 ? 0.06 * Math.min(1, room.flare / FLARE_SEC) : 0)) * (1 + 0.4 * dark) * room.litK;
      const g = ctx.createRadialGradient(62, 54, 2, 62, 58, 52);
      g.addColorStop(0, `rgba(255,170,80,${k})`);
      g.addColorStop(1, 'rgba(255,170,80,0)');
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 120, 90);
    }
    if (room.treeK > 0) {
      const sk = (0.03 + 0.055 * dark + 0.01 * Math.sin(Nest.clock * 2.2)) * room.treeK;
      const sg = ctx.createRadialGradient(100.5, 11.5, 0.5, 100.5, 11.5, 7);
      sg.addColorStop(0, `rgba(255,220,120,${sk})`);
      sg.addColorStop(1, 'rgba(255,200,80,0)');
      ctx.fillStyle = sg;
      ctx.fillRect(92, 3, 17, 17);
    }
    ctx.restore();
  };

  Nest.room = room;
})();
