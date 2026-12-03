(() => {
  const { clamp } = Nest;
  const P = Nest.prop;
  const B = Nest.room.BOUNDS;
  const MAT = {
    snowman: { grav: 290, bounce: 0.22, minVy: 80, dampX: 0.3,  wall: 0.35, dust: 2, hop: 0.12, drag: 7,   rollAfter: false },
    jingle:  { grav: 245, bounce: 0.52, minVy: 38, dampX: 0.74, wall: 0.65, dust: 1, hop: 0.14, drag: 4.6, rollAfter: true },
    carrot:  { grav: 230, bounce: 0.15, minVy: 95, dampX: 0.55, wall: 0.25, dust: 1, hop: 0.08, drag: 8.5, rollAfter: true },
  };
  const WOBBLE_SEQ = [0, 1, 0, 2, 0, 1];
  const store = Nest.store('burrow.toys');

  const makeToy = (id, w, h, x, y, kind) => P.create(id, w, h, x, y, { kind, wobble: 0, spin: 0, impactVy: 0, rest: y + h, byUser: false });
  const list = [
    makeToy('snowman', 7, 7, 103, 76, 'wobble'),
    makeToy('jingle',  5, 5, 40,  79, 'roll'),
    makeToy('carrot',  6, 5, 88,  79, 'roll'),
  ];

  const save = () => store.save(Object.fromEntries(list.map((t) => [t.id, [Math.round(t.x), Math.round(t.y)]])));
  const saved = store.load();
  if (saved) {
    for (const t of list) {
      if (!Array.isArray(saved[t.id])) continue;
      [t.x, t.y] = saved[t.id];
      P.clampSaved(t, false);
      t.rest = t.bottom();
    }
  }

  const emitThud = (t) => {
    if (!t.thudded) { t.thudded = true; Nest.emit('thud', t.x + t.w / 2); }
  };

  function settle(t) {
    const m = MAT[t.id];
    t.y = clamp(Math.round(t.rest), 76, B.floorMax) - t.h;
    t.vy = 0;
    emitThud(t);
    if (m.dust) Nest.fx.dust(t.x + t.w / 2, t.bottom(), m.dust);
    if (t.kind === 'wobble') {
      t.state = 'rest';
      t.vx = 0;
      t.hop = m.hop;
      t.wobble = Math.min(1.6, 0.55 + t.impactVy / 150);
      if (t.byUser) { t.byUser = false; Nest.emit('toyPlayed', t); }
      return save();
    }
    if (m.rollAfter && Math.abs(t.vx) > 6) {
      t.state = 'roll';
      return;
    }
    t.state = 'rest';
    t.vx = 0;
    t.hop = m.hop;
    if (t.byUser) { t.byUser = false; Nest.emit('toyPlayed', t); }
    save();
  }

  function bat(t, dir = 1, byUser = false) {
    if (!t || t.state === 'held' || t.state === 'fall') return;
    t.hop = 0.12;
    t.byUser = byUser;
    if (t.kind === 'wobble') {
      t.wobble = 0.84;
      if (byUser) Nest.emit('toyPlayed', t);
      return;
    }
    t.state = 'roll';
    t.vx = dir * (t.id === 'jingle' ? 75 : 60);
    if (t.id === 'jingle') Nest.fx.sparkle(t.center().x, t.y - 1, 2);
  }

  function pick(id) {
    if (id) return list.find((t) => t.id === id && t.state === 'rest') || null;
    const avail = list.filter((t) => t.state === 'rest');
    if (!avail.length) return null;
    return Nest.forced('toy', () => avail[Math.floor(Math.random() * avail.length)]);
  }

  const handles = list.map((t) => P.handle(t, {
    onPickUp() { t.vx = t.vy = t.wobble = 0; t.byUser = false; Nest.emit('toyTaken', t); },
    onThrow(vx, vy) { t.impactVy = 0; t.byUser = true; t.rest = P.drop(t, vx, vy); },
    onPoke() { bat(t, Math.random() < 0.5 ? 1 : -1, true); },
  }));

  function spriteOf(t) {
    if (t.kind === 'wobble') {
      if (t.wobble <= 0) return Nest.img.toy_snowman0;
      const step = Math.floor(t.wobble / 0.14);
      return Nest.img[`toy_snowman${WOBBLE_SEQ[step % WOBBLE_SEQ.length]}`];
    }
    const f = ((Math.floor(t.spin) % 3) + 3) % 3;
    return Nest.img[`toy_${t.id}${f}`];
  }

  function update(dt) {
    const H = Nest.hand;
    for (const t of list) {
      if (t.wobble > 0) t.wobble = Math.max(0, t.wobble - dt);
      if (t.hop > 0) t.hop = Math.max(0, t.hop - dt);
      if (t.state === 'held') { P.follow(t, H.x, H.y, dt); continue; }
      const m = MAT[t.id];
      if (t.state === 'fall') {
        t.vy += m.grav * dt;
        t.x += t.vx * dt;
        t.y += t.vy * dt;
        if (t.id !== 'snowman') t.spin += t.vx * dt * 0.25;
        P.bounceWalls(t, m.wall);
        const floorY = Math.max(t.rest, P.floorMinAt(t.x + t.w / 2));
        if (t.vy > 0 && t.bottom() >= floorY) {
          t.rest = floorY;
          t.y = floorY - t.h;
          t.impactVy = Math.max(t.impactVy, t.vy);
          emitThud(t);
          if (t.vy > m.minVy) {
            t.vy = -t.vy * m.bounce;
            t.vx *= m.dampX;
            if (t.id === 'jingle') Nest.fx.sparkle(t.x + t.w / 2, floorY - 2, 2);
            else if (m.dust) Nest.fx.dust(t.x + t.w / 2, floorY, m.dust);
            continue;
          }
          settle(t);
        }
        continue;
      }
      if (t.state === 'roll') {
        const stopped = P.stepSlide(t, {
          drag: m.drag, wall: m.wall, leftWall: 8, rightWall: 112,
          onMove: (stepDt) => { t.spin += t.vx * stepDt * 0.35; },
        }, dt);
        if (stopped) {
          if (m.dust) Nest.fx.dust(t.x + t.w / 2, t.bottom(), m.dust);
          if (t.byUser) { t.byUser = false; Nest.emit('toyPlayed', t); }
          save();
        }
      }
    }
  }

  const drawables = () => list.map((t) => ({
    y: P.layerY(t),
    draw: (ctx) => P.drawSprite(ctx, spriteOf(t), t),
  }));

  Nest.toys = { list, handles, bat, pick, update, drawables };
})();
