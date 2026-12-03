(() => {
  const list = [];

  function add(p) {
    list.push({ vx: 0, vy: 0, g: 0, age: 0, sway: 0, ...p });
  }

  function update(dt) {
    for (const p of list) {
      p.age += dt;
      if (p.orbit) {
        const o = p.orbit, c = o.at(), a = o.a0 + p.age * 4;
        p.x = c.x + Math.cos(a) * o.r - 1;
        p.y = c.y + Math.sin(a) * o.r * 0.4 - 1;
        continue;
      }
      p.vy += p.g * dt;
      p.x += p.vx * dt + (p.sway ? Math.sin(p.age * 3) * p.sway : 0);
      p.y += p.vy * dt;
      if (p.floor && p.y >= p.floor) { p.y = p.floor; p.vx = p.vy = p.g = 0; }
    }
    for (let i = list.length - 1; i >= 0; i--) {
      const p = list[i];
      if (p.age >= p.life || (p.clipTop && p.y < p.clipTop)) list.splice(i, 1);
    }
  }

  function alphaOf(p) {
    const r = p.age / Math.max(0.001, p.life);
    let a = p.glyph ? Math.max(0, 1 - r) : (r > 0.65 ? Math.max(0, (1 - r) / 0.35) : 1);
    if (p.fadeIn && r < p.fadeIn) a *= r / p.fadeIn;
    return a;
  }

  function draw(ctx) {
    for (const p of list) {
      const a = alphaOf(p);
      if (a <= 0.01) continue;
      ctx.globalAlpha = a;
      if (p.glyph) {
        const im = Nest.img[`glyph_${p.glyph}`];
        if (im) ctx.drawImage(im, Math.round(p.x), Math.round(p.y));
      } else {
        ctx.fillStyle = p.lit && Nest.light ? Nest.light.tint(p.color, p.x, p.y) : p.color;
        ctx.fillRect(Math.round(p.x), Math.round(p.y), 1, 1);
      }
    }
    ctx.globalAlpha = 1;
  }

  const pick = (arr) => arr[Math.floor(Math.random() * arr.length)];

  Nest.fx = {
    add, update, draw,
    dust(x, y, n) {
      for (let i = 0; i < n; i++) {
        const side = i % 2 ? 1 : -1;
        add({ x: x + side * (3 + Math.random() * 5), y: y - 1, vy: -(3 + Math.random() * 5), life: 0.35, color: '#C9A37A', lit: true });
      }
    },
    z(x, y) { add({ x, y, vy: -5, life: 2.2, sway: 0.15, glyph: 'z' }); },
    heart(x, y) { add({ x, y, vy: -5, life: 2.2, sway: 0.15, glyph: 'heart' }); },
    angry(x, y) { add({ x, y, vy: -2, life: 1.4, glyph: 'angry' }); },
    exclaim(x, y) { add({ x, y, vy: -2, life: 1.2, glyph: 'exclaim' }); },
    question(x, y) { add({ x, y, vy: -1.5, life: 1.6, glyph: 'question' }); },
    dots(x, y) { add({ x, y, vy: -1, life: 2.2, glyph: 'dots' }); },
    tilde(x, y) { add({ x, y, vy: -2, life: 1.4, sway: 0.1, glyph: 'tilde' }); },
    dizzy(at) {
      for (let k = 0; k < 3; k++) {
        add({ x: 0, y: 0, life: 1.6, glyph: 'star', tag: 'dizzy', orbit: { at, a0: k * Math.PI * 2 / 3, r: 4 } });
      }
    },
    clear(tag) {
      for (let i = list.length - 1; i >= 0; i--) if (list[i].tag === tag) list.splice(i, 1);
    },
    spark(big, x = 62 + Nest.rnd(-4, 4), y = 48) {
      const life = big ? Nest.rnd(0.6, 0.95) : Nest.rnd(0.5, 0.85);
      add({ x, y, vx: Nest.rnd(-3, 3) * (big ? 2 : 1), vy: -Nest.rnd(10, 16) * (big ? 1.3 : 1), sway: 0.15,
        life, color: pick(['#FFC24A', '#FF8A3A', '#FFE08A']), clipTop: 41 });
    },
    smoke(x = 62 + Nest.rnd(-3, 3), y = 52) {
      add({ x, y, vx: Nest.rnd(-1, 1), vy: -Nest.rnd(4, 7), sway: 0.25, life: 2.4, fadeIn: 0.15,
        color: '#BEB8B2', lit: true, clipTop: 41 });
    },
    crumb(x, y, ground) {
      for (let i = 0; i < 2; i++) {
        add({ x: x + Nest.rnd(-1.5, 1.5), y, vx: Nest.rnd(-4, 4), vy: Nest.rnd(-4, 0), g: 120, life: 1.2,
          color: pick(['#D49A5A', '#A8703A']), floor: ground - 1, lit: true });
      }
    },
    splash(x, y, ground) {
      for (let i = 0; i < 2; i++) {
        add({ x: x + Nest.rnd(-1, 1), y, vx: Nest.rnd(-10, 10), vy: -Nest.rnd(12, 22), g: 180, life: 0.7,
          color: pick(['#FFFFFF', '#F2F0EA']), floor: ground - 1, lit: true });
      }
    },
    sparkle(x, y, n = 4) {
      for (let i = 0; i < n; i++) {
        add({ x: x + Nest.rnd(-5, 5), y: y + Nest.rnd(-3, 2), vx: Nest.rnd(-4, 4), vy: -Nest.rnd(4, 9), sway: 0.12,
          life: Nest.rnd(0.7, 1.3), glyph: i === 0 ? 'star' : undefined, color: pick(['#FFE680', '#FFF8D6', '#C8E6FF']) });
      }
    },
    fur(x, y, up) {
      add({ x: x + Nest.rnd(-5, 5), y: y + Nest.rnd(-3, 3), vx: Nest.rnd(-6, 6), vy: up ? -Nest.rnd(4, 9) : Nest.rnd(1, 4), g: up ? 0 : 6,
        sway: 0.2, life: Nest.rnd(1, 1.6), color: pick(['#F6F0EA', '#D2C8C6', '#5E5478']), lit: true });
    },
  };
})();
