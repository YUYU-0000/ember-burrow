(() => {
  const { clamp } = Nest;
  const B = () => Nest.room.BOUNDS;

  function create(id, w, h, x, y, extra = {}) {
    return Object.assign({
      id, w, h, x, y, vx: 0, vy: 0, state: 'rest', hop: 0, thudded: false,
      ox: 0, ovx: 0, oy: 0, ovy: 0, ax: null, ay: null, avx: 0, avy: 0,
      bottom() { return this.y + this.h; },
      center() { return { x: this.x + this.w / 2, y: this.y + this.h / 2 }; },
    }, extra);
  }

  function still(it) {
    it.ox = it.ovx = it.oy = it.ovy = 0;
    it.ax = null;
  }

  function follow(it, x, y, dt) {
    if (it.ax === null || dt <= 0) { it.ax = x; it.ay = y; it.avx = it.avy = 0; }
    const vx = (x - it.ax) / Math.max(dt, 1e-3), vy = (y - it.ay) / Math.max(dt, 1e-3);
    const fx = -(vx - it.avx) * 0.6, fy = -(vy - it.avy) * 0.6;
    it.ax = x; it.ay = y; it.avx = vx; it.avy = vy;
    it.ovx += (-140 * it.ox - 9 * it.ovx + fx) * dt;
    it.ox = clamp(it.ox + it.ovx * dt, -2, 2);
    it.ovy += (-140 * it.oy - 9 * it.ovy + fy) * dt;
    it.oy = clamp(it.oy + it.ovy * dt, -2, 2);
    it.x = Math.round(x - it.w / 2);
    it.y = Math.round(y - it.h / 2);
  }

  function relax(it, dt) {
    if (!it.oy && !it.ovy) return;
    it.ovy += (-120 * it.oy - 14 * it.ovy) * dt;
    it.oy = clamp(it.oy + it.ovy * dt, -0.3, 1.4);
    if (Math.abs(it.oy) < 0.03 && Math.abs(it.ovy) < 0.2) it.oy = it.ovy = 0;
  }

  function floorMinAt(cx) {
    const b = B();
    return cx < b.tentX ? b.floorTent : b.floorMin;
  }

  function floorAt(cx, bottomY) {
    const b = B();
    const min = floorMinAt(cx);
    if (bottomY < min) return cx < b.tentX ? b.floorTent : b.floorDef;
    return Math.min(b.floorMax, Math.round(bottomY));
  }

  function clampSaved(it, allowPad = false) {
    const b = B();
    it.x = clamp(it.x, b.wallL, b.wallR - it.w);
    const cx = it.x + it.w / 2;
    const onPad = allowPad && cx >= b.pad.x0 && cx <= b.pad.x1 && Math.abs(it.bottom() - b.pad.top) <= 1;
    const minB = floorMinAt(cx);
    if (!onPad && it.bottom() < minB) it.y = minB - it.h;
    if (it.bottom() > b.floorMax) it.y = b.floorMax - it.h;
  }

  function drop(it, vx, vy) {
    const b = B();
    still(it);
    it.state = 'fall';
    it.thudded = false;
    it.vx = clamp(vx * 0.6, -100, 100);
    it.vy = clamp(vy * 0.6, -120, 120);
    return clamp(Math.round(it.bottom()), b.floorDef, b.floorMax);
  }

  function bounceWalls(it, wallBounce) {
    const b = B();
    if (it.x < b.wallL || it.x + it.w > b.wallR) {
      it.x = clamp(it.x, b.wallL, b.wallR - it.w);
      it.vx = -it.vx * wallBounce;
    }
    if (it.y < b.ceil && it.vy < 0) {
      it.y = b.ceil;
      it.vy = -it.vy * wallBounce;
    }
  }

  function stepSlide(it, { drag, wall, leftWall, rightWall, onMove }, dt) {
    const b = B();
    it.x += it.vx * dt;
    if (onMove) onMove(dt);
    const minX = it.bottom() < 83 ? b.tentWalkX : (leftWall ?? b.wallL);
    const maxX = rightWall ?? b.wallR;
    if (it.x < minX) { it.x = minX; it.vx = -it.vx * wall; }
    if (it.x > maxX - it.w) { it.x = maxX - it.w; it.vx = -it.vx * wall; }
    it.vx *= Math.exp(-drag * dt);
    if (Math.abs(it.vx) < 2) { it.vx = 0; it.state = 'rest'; return true; }
    return false;
  }

  const layerY = (it) => (it.state === 'held' ? 999 : it.state === 'fall' ? 998 : it.bottom());

  function handle(it, hooks = {}) {
    const valid = () => it.state !== 'held' && (!hooks.canHit || hooks.canHit());
    return {
      item: it,
      valid,
      hit(px, py) {
        if (!valid()) return false;
        const c = it.center(), hw = Math.max(it.w, 7) / 2, hh = Math.max(it.h, 9) / 2;
        return Math.abs(px - c.x) <= hw && Math.abs(py - c.y) <= hh;
      },
      center: () => it.center(),
      pickUp() {
        it.state = 'held';
        it.hop = 0;
        still(it);
        if (hooks.onPickUp) hooks.onPickUp();
      },
      throwAt(x, y, vx, vy) {
        it.x = Math.round(x - it.w / 2);
        it.y = Math.round(y - it.h / 2);
        if (hooks.onThrow) hooks.onThrow(vx, vy);
      },
      poke() { if (hooks.onPoke) hooks.onPoke(); },
    };
  }

  function drawSprite(ctx, im, it) {
    Nest.light.draw(ctx, im, Math.round(it.x + it.ox), Math.round(it.y + it.oy - (it.hop > 0.05 ? 1 : 0)));
  }

  Nest.prop = { create, still, follow, relax, floorMinAt, floorAt, clampSaved, drop, bounceWalls, stepSlide, layerY, handle, drawSprite };
})();
