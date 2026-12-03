(() => {
  const { clamp, easeOut, rnd } = Nest;
  const P = Nest.prop;
  const FX = Nest.foodFx;
  const B = Nest.room.BOUNDS;
  const PAD = B.pad;
  const H = Nest.room.HEARTH;
  const COOKIE_GRAV = 260;
  const MAX_FLOOR = 10;

  const MAT = {
    tin:  { grav: 310, bounce: 0.18, minVy: 85,  dampX: 0.35, wall: 0.3,  dust: 3, hop: 0.1,  slideAfter: false },
    lid:  { grav: 240, bounce: 0.42, minVy: 42,  dampX: 0.68, wall: 0.55, dust: 1, hop: 0.14, slideAfter: true },
    milk: { grav: 300, bounce: 0.10, minVy: 120, dampX: 0.25, wall: 0.2,  dust: 1, hop: 0.06, slideAfter: false },
  };
  const store = Nest.store('burrow.food');

  const tin = P.create('tin', 9, 8, 54, 66, { open: false, cookies: 3 });
  const lid = P.create('lid', 3, 7, 63, 67, { onTin: true, closeT: 0, sx: 0, sy: 0 });
  const milk = P.create('milk', 4, 7, 66, 67, { level: 2 });
  const items = [tin, lid, milk];
  const floor = [];
  const food = { tin, lid, milk, floor, carry: null, refillDay: 0, feedAt: () => false };

  const inFire = (x, y) => Nest.room.lit && x >= H.x0 && x <= H.x1 && y >= H.y0 + 1 && y <= H.y1 - 1;
  const clampCookieX = (x) => clamp(x, B.wallL + 1, B.wallR - 2);
  const landingY = (x, y) => (x >= PAD.x0 && x <= PAD.x1 && y < PAD.top ? PAD.top - 1 : Math.min(B.floorMax - 1, P.floorAt(x, y)));

  function makeCookie(x, y, vx = 0, vy = 0, rest = false) {
    const cx = clampCookieX(x);
    const cy = rest ? clamp(y, PAD.top - 1, B.floorMax - 1) : y;
    const c = P.create('cookie', 3, 3, cx, cy, {
      vx, vy, rest, state: rest ? 'rest' : 'fall', at: landingY(cx, cy), fade: 1, fading: false,
    });
    c.center = function center() { return { x: this.x, y: this.y }; };
    return c;
  }

  function addFloorCookie(x, y, vx = 0, vy = 0, rest = false) {
    const c = makeCookie(x, y, vx, vy, rest);
    floor.push(c);
    const active = floor.filter((k) => !k.fading);
    if (active.length > MAX_FLOOR) {
      const oldest = active.find((k) => k.rest && k !== c);
      if (oldest) oldest.fading = true;
    }
    return c;
  }

  const save = () => store.save({
    tin: [tin.x, tin.y, tin.open, tin.cookies],
    lid: [lid.x, lid.y, lid.onTin],
    milk: [milk.x, milk.y, milk.level],
    floor: floor.filter((c) => c.rest && !c.fading).map((c) => [Math.round(c.x), Math.round(c.y)]),
    refillDay: food.refillDay,
  });

  const saved = store.load();
  if (saved) {
    [tin.x, tin.y, tin.open, tin.cookies] = saved.tin;
    [lid.x, lid.y, lid.onTin] = saved.lid;
    [milk.x, milk.y, milk.level] = saved.milk;
    for (const it of items) if (!(it === lid && lid.onTin)) P.clampSaved(it, true);
    for (const [x, y] of (saved.floor || []).slice(-MAX_FLOOR)) {
      const cx = clampCookieX(x);
      const onPad = cx >= PAD.x0 && cx <= PAD.x1 && Math.abs(y - (PAD.top - 1)) <= 2;
      const cy = onPad ? PAD.top - 1 : clamp(y, P.floorMinAt(cx), B.floorMax - 1);
      floor.push(makeCookie(cx, cy, 0, 0, true));
    }
    food.refillDay = saved.refillDay || 0;
  }

  function burnFloorCookie(x, y, srcCookie = null) {
    if (srcCookie) {
      const idx = floor.indexOf(srcCookie);
      if (idx >= 0) floor.splice(idx, 1);
      Nest.emit('foodTaken', srcCookie);
      save();
    }
    FX.burnCookie(x, y);
  }

  food.openTin = () => {
    if (tin.open) return;
    tin.open = true;
    tin.hop = 0.14;
    lid.onTin = false;
    P.still(lid);
    lid.x = tin.x + 4;
    lid.y = tin.y - 2;
    lid.state = 'fall';
    lid.thudded = false;
    lid.vx = tin.x + tin.w + lid.w <= B.wallR - 2 ? 26 : -26;
    lid.vy = -48;
    lid.floorY = clamp(Math.round(tin.bottom()), B.floorMin, B.floorMax);
    save();
  };

  food.refillMilk = (delay = 0) => FX.startMilkRefill(milk, delay);
  food.refill = () => {
    const started = FX.startTinRefill(tin, lid, save);
    FX.startMilkRefill(milk, started ? 0.62 : 0);
  };

  food.takeOne = () => {
    if (!tin.open || tin.cookies <= 0) return false;
    tin.cookies--;
    tin.hop = 0.12;
    save();
    return true;
  };

  food.sipOnce = () => {
    if (milk.level <= 0) return;
    milk.level--;
    milk.hop = 0.1;
    Nest.fx.add({ x: milk.x + 2, y: milk.y + 1, vx: rnd(-3, 3), vy: -6, g: 40, life: 0.35, color: '#FFFFFF', lit: true });
    save();
  };

  food.tinReady = () => tin.cookies > 0 && tin.state === 'rest' && !FX.isTinBusy();
  food.canEat = () => food.tinReady() || floor.some((c) => c.rest && !c.fading);
  food.takeCarry = () => { const c = food.carry; food.carry = null; return c; };
  food.eatFloor = (c) => {
    const i = floor.indexOf(c);
    if (i < 0) return;
    Nest.fx.crumb(c.x, c.y, c.y + 2);
    floor.splice(i, 1);
    save();
  };
  food.flyToMouth = (x, y, targetFn) => FX.flyToMouth(x, y, targetFn);

  const emitThud = (it, cx = it.x + it.w / 2) => {
    if (!it.thudded) { it.thudded = true; Nest.emit('thud', cx); }
  };

  function settle(it, surfaceY, onPad = false, impactVy = 0) {
    const m = MAT[it.id];
    it.y = surfaceY - it.h;
    it.vy = 0;
    emitThud(it);
    if (!onPad && m.dust) Nest.fx.dust(it.x + it.w / 2, it.bottom(), m.dust);
    if (!onPad && m.slideAfter && Math.abs(it.vx) > 6) { it.state = 'slide'; return; }
    it.state = 'rest';
    it.vx = 0;
    if (onPad) {
      it.hop = 0;
      it.oy = clamp(impactVy * 0.008, 0.75, 1.25);
      it.ovy = 0;
    } else {
      it.hop = m.hop;
    }
    if (it === milk) Nest.emit('milkPlaced', milk);
    save();
  }

  function lidCatch(before) {
    if (!tin.open || tin.state !== 'rest' || Math.abs(lid.x + 1 - (tin.x + 4)) > 3) return false;
    const mouth = tin.y + 1;
    if (before > mouth || lid.bottom() < mouth) return false;
    lid.state = 'close';
    lid.closeT = 0;
    lid.sx = lid.x;
    lid.sy = lid.y;
    lid.vx = lid.vy = 0;
    return true;
  }

  const shake = { last: 0, dir: 0, t: 0, n: 0 };
  food.handles = items.map((it) => P.handle(it, {
    canHit: () => !(it === lid && lid.onTin) && it.state !== 'close' && it.state !== 'refill',
    onPickUp() {
      if (it === tin) {
        FX.cancelTin(tin, lid, save);
        if (lid.state === 'close') { lid.onTin = false; lid.floorY = P.drop(lid, 0, 0); }
        shake.last = Nest.hand.x; shake.dir = 0; shake.n = 0; shake.t = Nest.clock;
      }
      if (it === milk) FX.cancelMilk(milk, save);
      Nest.emit('foodTaken', it);
    },
    onThrow(vx, vy) { it.floorY = P.drop(it, vx, vy); },
    onPoke() {
      if (it === milk) {
        if (FX.isMilkBusy()) return;
        if (milk.level <= 0) return food.refillMilk();
        it.hop = 0.14;
        return;
      }
      if (it !== tin) { it.hop = 0.15; return; }
      if (FX.isTinBusy()) return;
      if (!tin.open) return food.openTin();
      if (tin.cookies <= 0) return food.refill();
      food.takeOne();
      food.carry = { x: tin.x + 4, y: tin.y + 1 };
    },
  }));

  food.cookieHandles = () => floor.filter((c) => !c.fading && c.state !== 'held').map((c) => {
    const valid = () => floor.includes(c) && !c.fading && c.state !== 'held';
    return {
      item: c,
      valid,
      hit(px, py) { return valid() && Math.abs(px - c.x) <= 4 && Math.abs(py - c.y) <= 4; },
      center: () => ({ x: c.x, y: c.y }),
      pickUp() {
        c.state = 'held';
        c.rest = false;
        c.vx = c.vy = 0;
        P.still(c);
        Nest.emit('foodTaken', c);
      },
      throwAt(x, y, vx, vy) {
        P.still(c);
        c.x = x; c.y = y;
        if (food.feedAt(x, y)) {
          const idx = floor.indexOf(c);
          if (idx >= 0) floor.splice(idx, 1);
          save();
          return;
        }
        if (inFire(x, y)) { burnFloorCookie(x, y, c); return; }
        c.state = 'fall';
        c.rest = false;
        c.vx = clamp(vx * 0.65, -110, 110);
        c.vy = clamp(vy * 0.65, -130, 130);
        c.at = landingY(clampCookieX(x), y);
      },
      poke() {
        if (c.state !== 'rest') return;
        c.state = 'fall';
        c.rest = false;
        c.vx = rnd(-24, 24);
        c.vy = -44;
        c.at = landingY(c.x, c.y);
      },
    };
  });

  food.release = (x, y) => {
    if (!food.carry) return false;
    const from = food.carry;
    food.carry = null;
    if (food.feedAt(x, y)) return true;
    if (inFire(x, y)) { burnFloorCookie(x, y); return true; }
    addFloorCookie(from.x, from.y, 0, 0, false);
    return true;
  };

  function updateItems(dt, hand) {
    for (const it of items) {
      if (it.hop > 0) it.hop = Math.max(0, it.hop - dt);
      if (it === lid && lid.onTin) { lid.x = tin.x + 3; lid.y = tin.y; continue; }
      if (it === lid && lid.state === 'close') {
        lid.closeT += dt;
        const p = Math.min(1, lid.closeT / 0.12), e = easeOut(p);
        lid.x = lid.sx + (tin.x + 3 - lid.sx) * e;
        lid.y = lid.sy + (tin.y - lid.sy) * e;
        if (p >= 1) {
          tin.open = false;
          lid.onTin = true;
          lid.state = 'rest';
          tin.hop = 0.15;
          Nest.fx.dust(tin.x + 4, tin.y + 3, 2);
          save();
        }
        continue;
      }
      if (it.state === 'held') { P.follow(it, hand.x, hand.y, dt); continue; }
      P.relax(it, dt);
      if (it.state === 'slide') { if (P.stepSlide(it, { drag: 8, wall: 0.4 }, dt)) save(); continue; }
      if (it.state !== 'fall') continue;

      const m = MAT[it.id], before = it.bottom();
      it.vy += m.grav * dt;
      it.x += it.vx * dt;
      it.y += it.vy * dt;
      P.bounceWalls(it, m.wall);
      if (it === lid && it.vy > 0 && lidCatch(before)) continue;

      const cx = it.x + it.w / 2;
      if (it.vy > 0 && before <= PAD.top + 1 && it.bottom() >= PAD.top && cx >= PAD.x0 && cx <= PAD.x1) {
        const hitVy = it.vy;
        it.y = PAD.top - it.h;
        emitThud(it, cx);
        if (it === milk && milk.level > 0 && hitVy > 110) Nest.fx.splash(cx, it.y, PAD.top);
        if (it === lid && hitVy > 155) { it.vy = -Math.min(54, hitVy * 0.34); it.vx *= 0.3; continue; }
        settle(it, PAD.top, true, hitVy);
        continue;
      }

      const floorY = Math.max(it.floorY || B.floorDef, P.floorMinAt(cx));
      if (it.vy > 0 && it.bottom() >= floorY) {
        it.y = floorY - it.h;
        emitThud(it, cx);
        if (it === milk && milk.level > 0 && it.vy > 85) Nest.fx.splash(cx, it.y, floorY);
        if (it === tin && tin.open && tin.cookies > 0 && it.vy > 110) Nest.fx.crumb(cx, it.y + 1, floorY);
        if (it.vy > m.minVy) {
          it.vy = -it.vy * m.bounce;
          it.vx *= m.dampX;
          if (m.dust) Nest.fx.dust(cx, floorY, m.dust);
          continue;
        }
        settle(it, floorY, false);
      }
    }
  }

  function updateShake() {
    if (tin.state !== 'held' || Nest.clock - shake.t < 0.5) return;
    const x = Nest.hand.x, d = x - shake.last;
    if (Math.abs(d) < 6) return;
    const dir = Math.sign(d);
    shake.last = x;
    if (dir === shake.dir) return;
    const turned = shake.dir !== 0;
    shake.dir = dir;
    if (!turned) return;
    shake.n++;
    if (!tin.open) { if (shake.n >= 2) food.openTin(); return; }
    if (food.takeOne()) addFloorCookie(tin.x + 4, tin.y + 2, rnd(-16, 16), -14, false);
  }

  function updateCookies(dt, hand) {
    if (food.carry) {
      const k = Math.min(1, dt * 22);
      food.carry.x += (hand.x - food.carry.x) * k;
      food.carry.y += (hand.y - food.carry.y) * k;
    }
    for (let i = floor.length - 1; i >= 0; i--) {
      const c = floor[i];
      if (c.fading) {
        c.fade -= dt * 1.6;
        if (c.fade <= 0) { floor.splice(i, 1); save(); }
        continue;
      }
      if (c.state === 'held') { P.follow(c, hand.x, hand.y, dt); c.x = hand.x; c.y = hand.y; continue; }
      P.relax(c, dt);
      if (c.rest) continue;
      const beforeY = c.y;
      c.vy += COOKIE_GRAV * dt;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      if (c.x < B.wallL + 1 || c.x > B.wallR - 2) { c.x = clampCookieX(c.x); c.vx = -c.vx * 0.45; }
      if (c.y < B.ceil && c.vy < 0) { c.y = B.ceil; c.vy = -c.vy * 0.45; }
      if (inFire(c.x, c.y)) { burnFloorCookie(c.x, c.y, c); continue; }
      const onPad = c.x >= PAD.x0 && c.x <= PAD.x1 && beforeY <= PAD.top && c.y >= PAD.top - 1;
      const targetY = onPad ? PAD.top - 1 : Math.min(B.floorMax - 1, P.floorAt(c.x, Math.max(c.at, c.y)));
      if (c.vy > 0 && c.y >= targetY) {
        const hitVy = c.vy;
        c.y = targetY;
        if (onPad) {
          if (hitVy > 140) { c.vy = -hitVy * 0.18; c.vx *= 0.25; continue; }
          c.oy = clamp(hitVy * 0.007, 0.65, 1.0);
          c.ovy = 0;
        } else if (hitVy > 55) {
          c.vy = -hitVy * 0.28; c.vx *= 0.55; Nest.fx.crumb(c.x, c.y - 1, targetY + 1); continue;
        }
        c.vx = c.vy = 0;
        c.rest = true;
        c.state = 'rest';
        Nest.emit('cookieLanded', c);
        save();
      }
    }
  }

  function checkDailyRefill() {
    const now = new Date();
    const day = now.getFullYear() * 10000 + (now.getMonth() + 1) * 100 + now.getDate();
    const still = tin.state === 'rest' && milk.state === 'rest' && (lid.onTin || lid.state === 'rest');
    if (day !== food.refillDay && Nest.minutes() >= 7 * 60 && still) { food.refillDay = day; food.refill(); }
  }

  food.update = (dt) => {
    const hand = Nest.hand;
    FX.update(dt, tin, lid, milk, save);
    updateItems(dt, hand);
    updateShake();
    updateCookies(dt, hand);
    checkDailyRefill();
  };

  food.drawBurning = (ctx) => FX.drawBurning(ctx);
  food.drawables = () => {
    const list = [];
    const lidY = lid.state === 'refill' || lid.state === 'close' ? tin.bottom() + 1 : P.layerY(lid);
    if (!lid.onTin) list.push({ y: lidY, draw: (ctx) => P.drawSprite(ctx, Nest.img.tin_lid, lid) });
    list.push({ y: P.layerY(tin), draw: (ctx) => P.drawSprite(ctx, Nest.img[tin.open ? `tin_open${tin.cookies}` : 'tin_closed'], tin) });
    list.push({ y: P.layerY(milk), draw: (ctx) => FX.drawMilk(ctx, milk) });
    for (const c of floor) {
      list.push({
        y: c.state === 'held' ? 999 : c.rest ? c.y + 2 : 998,
        draw: (ctx) => {
          if (c.fade < 1) ctx.globalAlpha = Math.max(0, c.fade);
          Nest.light.draw(ctx, Nest.img.cookie, Math.round(c.x + c.ox) - 1, Math.round(c.y + c.oy) - 1);
          if (c.fade < 1) ctx.globalAlpha = 1;
        },
      });
    }
    return list;
  };
  food.drawCarry = (ctx) => {
    FX.drawOverlay(ctx, milk);
    if (food.carry) Nest.light.draw(ctx, Nest.img.cookie, Math.round(food.carry.x) - 1, Math.round(food.carry.y) - 1);
  };

  Nest.food = food;
})();
