(() => {
  const { rnd } = Nest;
  const G = Nest.room.GLASS;
  const onBar = (x, y) => G.barX.includes(x) || G.barY.includes(y);
  const inGlass = (x, y) => x >= G.x0 && x < G.x1 && y >= G.y0 && y < G.y1 && !onBar(x, y);

  const PILE_SEC = 2400;
  const METEOR_SEC = 0.7;
  const flakes = Array.from({ length: 26 }, () => ({ x: rnd(G.x0, G.x1), y: rnd(G.y0, G.y1), v: rnd(3, 7), ph: rnd(0, 6), big: Math.random() < 0.2 }));
  const meteor = { next: rnd(20, 60), t: -1 };
  const timer = { steam: 0, spark: rnd(0.3, 1.2), mote: 0, needle: rnd(30, 80) };
  const needles = [];

  const pile = () => Math.min(2, Math.floor(Nest.clock / PILE_SEC));

  function update(dt) {
    const night = ['night', 'deep'].includes(Nest.room.time) && Nest.room.curt === 'open';
    for (const f of flakes) {
      f.y += f.v * dt;
      f.ph += dt * 1.6;
      if (f.y >= G.snowTop - pile()) { f.y = G.y0 - rnd(0, 4); f.x = rnd(G.x0, G.x1); }
    }
    if (meteor.t >= 0) {
      meteor.t += dt;
      if (meteor.t > METEOR_SEC) { meteor.t = -1; meteor.next = rnd(40, 120); }
    } else if (night && (meteor.next -= dt) <= 0) {
      meteor.t = 0;
      Nest.emit('meteor');
    }

    if ((timer.steam -= dt) <= 0 && Nest.room.curt === 'open') {
      timer.steam = rnd(0.5, 0.9);
      Nest.fx.add({ x: 32 + Math.round(rnd(-1, 1)), y: 35, vy: -3, sway: 0.08, life: 1.6, fadeIn: 0.2, color: 'rgba(255,248,240,0.55)' });
    }
    if ((timer.spark -= dt) <= 0 && Nest.room.lit) {
      timer.spark = rnd(0.4, 1.6);
      Nest.fx.spark(false);
    }
    if ((timer.mote -= dt) <= 0 && Nest.room.lit) {
      timer.mote = rnd(1.2, 2.5);
      Nest.fx.add({ x: rnd(40, 84), y: rnd(46, 74), vx: rnd(-1, 1), vy: rnd(-1.5, -0.5), sway: 0.05, life: rnd(3, 5), fadeIn: 0.2, color: 'rgba(255,224,160,0.45)' });
    }
    if ((timer.needle -= dt) <= 0) {
      timer.needle = rnd(40, 110);
      needles.push({ x: rnd(88, 112), y: rnd(30, 52), vy: 6, ph: rnd(0, 6), rest: 0 });
    }
    for (let i = needles.length - 1; i >= 0; i--) {
      const n = needles[i];
      if (n.rest > 0) { if ((n.rest -= dt) <= 0) needles.splice(i, 1); continue; }
      n.y += n.vy * dt; n.ph += dt * 3;
      if (n.y >= 64) { n.y = 64; n.rest = rnd(20, 40); }
    }
  }

  function drawNeedles(ctx) {
    for (const n of needles) {
      const x = Math.round(n.x + (n.rest ? 0 : Math.sin(n.ph) * 1.5)), y = Math.round(n.y);
      const fade = n.rest > 0 && n.rest < 1 ? n.rest : 1;
      if (fade < 1) ctx.globalAlpha = fade;
      ctx.fillStyle = Nest.light.tint('#2E6A3E', x, y);
      ctx.fillRect(x, y, 1, 1);
      ctx.fillRect(x + (n.rest ? 1 : 0), y + (n.rest ? 0 : 1), 1, 1);
      if (fade < 1) ctx.globalAlpha = 1;
    }
  }

  function drawWindow(ctx) {
    const openK = Nest.room.openK;
    if (openK > 0) {
      ctx.save();
      ctx.globalAlpha = openK;
      ctx.fillStyle = Nest.sky.snowColor(Nest.minutes() / 60);
      for (let k = 1; k <= pile(); k++) {
        for (let x = G.x0; x < G.x1; x++) if (!onBar(x, G.snowTop - k) && (k === 1 || (x * 7) % 5)) ctx.fillRect(x, G.snowTop - k, 1, 1);
      }
      const alpha = 0.95 - 0.2 * Nest.room.darkness();
      for (const f of flakes) {
        const x = Math.round(f.x + Math.sin(f.ph) * 1.2), y = Math.round(f.y);
        if (!inGlass(x, y)) continue;
        ctx.fillStyle = `rgba(255,255,255,${alpha})`;
        ctx.fillRect(x, y, 1, 1);
        if (f.big && inGlass(x + 1, y)) { ctx.fillStyle = `rgba(255,255,255,${alpha * 0.5})`; ctx.fillRect(x + 1, y, 1, 1); }
      }
      if (meteor.t >= 0) {
        const p = meteor.t / METEOR_SEC;
        const x0 = 20 - Math.floor(p * 10), y0 = G.y0 + 1 + Math.floor(p * 7);
        const TAIL = ['#FFFFFF', '#FFF4C8', '#E8DCA8', '#B8B08C', '#8A8A84', '#6A6A70'];
        TAIL.forEach((c, k) => {
          const x = x0 + k, y = y0 - Math.floor(k / 2);
          if (inGlass(x, y)) { ctx.fillStyle = c; ctx.fillRect(x, y, 1, 1); }
        });
      }
      ctx.restore();
    }
    drawNeedles(ctx);
  }

  function chaseTarget() {
    let n = needles.find((k) => k.x >= 80 && k.x <= 112);
    if (!n) {
      n = { x: rnd(88, 108), y: rnd(46, 54), vy: 6, ph: rnd(0, 6), rest: 0 };
      needles.push(n);
    } else if (n.rest > 0) {
      n.rest = Math.max(n.rest, 5);
    }
    return n;
  }

  Nest.ambient = { update, drawWindow, chaseTarget };
})();
