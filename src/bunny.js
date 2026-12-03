(() => {
  const { rnd, clamp } = Nest;
  const X_MIN = 12, X_MAX = 108, Y_BACK = 77, Y_FRONT = 84;
  const GRAV = 260;

  const HOP = [[1.2, 0.8, 0], [0.9, 1.15, 3], [1, 1, 7], [0.92, 1.1, 4], [1.25, 0.75, 0], [1.05, 0.95, 0]];
  const GAIT = {
    hop:    { seq: [0, 1, 2, 2, 3, 4, 5, 5], step: 0.1,   speed: 18, lift: 0.85 },
    fluffy: { seq: [0, 1, 2, 3, 4, 5, 5],    step: 0.1,   speed: 14, lift: 0.6 },
    zoom:   { seq: [0, 1, 2, 3, 4],          step: 0.045, speed: 72, lift: 0.8 },
    dozy:   { seq: [0, 1, 2, 3, 4, 5, 5, 5], step: 0.13,  speed: 11, lift: 0.6 },
  };
  const HELD_NORMAL = ['kick', 'stun', 'happy', 'shy', 'daze'];
  const HELD_FLUFFY = ['fluff_stun', 'fluff_cozy'];
  const HOOKS = ['init', 'tick', 'stop', 'lifted', 'pose', 'gait'];
  const parts = [];
  const scaled = new Map();

  function scaleSprite(im, dw, dh) {
    const key = `${im.src}|${dw}|${dh}`;
    if (scaled.has(key)) return scaled.get(key);
    if (!im.core) {
      const c = Object.assign(document.createElement('canvas'), { width: im.width, height: im.height });
      const cx = c.getContext('2d');
      cx.drawImage(im, 0, 0);
      const id = cx.getImageData(0, 0, c.width, c.height), d = id.data;
      for (let i = 0; i < d.length; i += 4) if (d[i] === 14 && d[i + 1] === 11 && d[i + 2] === 20) d[i + 3] = 0;
      cx.putImageData(id, 0, 0);
      im.core = c;
    }
    const bw = dw + 2, bh = dh + 2;
    const cv = Object.assign(document.createElement('canvas'), { width: bw, height: bh });
    const cx = cv.getContext('2d');
    cx.imageSmoothingEnabled = false;
    cx.drawImage(im.core, 1, 1, dw, dh);
    const src = cx.getImageData(0, 0, bw, bh), sd = src.data;
    const out = cx.createImageData(bw, bh), od = out.data;
    od.set(sd);
    const solid = (x, y) => {
      if (x < 0 || y < 0 || x >= bw || y >= bh) return false;
      const k = (y * bw + x) * 4;
      return sd[k + 3] > 0 && !(sd[k] === 247 && sd[k + 1] === 241 && sd[k + 2] === 235);
    };
    for (let y = 0; y < bh; y++) for (let x = 0; x < bw; x++) {
      const k = (y * bw + x) * 4;
      if (!sd[k + 3] && (solid(x + 1, y) || solid(x - 1, y) || solid(x, y + 1) || solid(x, y - 1))) {
        od[k] = 14; od[k + 1] = 11; od[k + 2] = 20; od[k + 3] = 255;
      }
    }
    cx.putImageData(out, 0, 0);
    scaled.set(key, cv);
    return cv;
  }

  class Bunny {
    constructor() {
      this.holdY1 = 66;
      this.x = 60; this.y = this.floor = 82;
      this.face = 1;
      this.vx = this.vy = 0;
      this.sq = this.sqv = 0;
      this.wig = 0;
      this.lift = 0;
      this.heldLast = null;
      this.task = 0;
      this.hook('init');
      this.idle(rnd(0.5, 1.5));
    }

    static part(Source) {
      const hooks = {};
      for (const k of HOOKS) if (Source.prototype[k]) hooks[k] = Source.prototype[k];
      Nest.mixin(Bunny, Source, HOOKS);
      parts.push(hooks);
    }

    hook(name, ...a) { for (const p of parts) if (p[name]) p[name].apply(this, a); }

    setState(s) { this.state = s; this.t = 0; this.wig = 0; }
    guard(fn) { const task = this.task; return (...a) => { if (this.task === task) fn(...a); }; }
    asleep() { return this.state === 'sleep'; }

    idle(wait) {
      this.setState('idle');
      this.hook('stop');
      this.wait = wait ?? this.idleDelay();
      this.blinkAt = rnd(1.5, 4);
    }

    interrupt() {
      this.task++;
      this.then = null;
      this.done = null;
      this.hook('stop');
    }

    look(pose) {
      for (const p of parts) if (p.pose) pose = p.pose.call(this, pose);
      return pose;
    }

    get img() {
      if (this.state === 'act') return Nest.img[`bunny_${this.look(this.pose)}`];
      if (this.state === 'sleep') return Nest.img[`bunny_${this.look(this.sleepPose || 'sleep')}`];
      if (this.state === 'hop' && !this.fluffy && HOP[this.hopFrame()][2] >= 4) return Nest.img[`bunny_${this.leapImg}`];
      if (this.state === 'fall') return Nest.img[`bunny_${this.look(this.leapImg || 'leap')}`];
      if (this.state === 'idle' && this.blinking > 0) return Nest.img[`bunny_${this.look('blink')}`];
      return Nest.img[`bunny_${this.look('sit')}`];
    }

    goTo(tx, ty, then = null, gait = null, allowTent = false) {
      this.setState('hop');
      this.tx = clamp(tx, X_MIN, X_MAX);
      const minY = !allowTent && this.tx < Nest.room.BOUNDS.tentWalkX ? 82 : Y_BACK;
      this.ty = clamp(ty, minY, Y_FRONT);
      this.then = then;
      this.gait = GAIT[gait || this.pickGait()];
      this.leapImg = Nest.pick([['leap', 1], ['leap_tuck', 1]], 'leap');
      if (Math.abs(this.tx - this.x) > 0.5) this.face = this.tx > this.x ? 1 : -1;
    }

    pickGait() {
      for (const p of parts) { const g = p.gait && p.gait.call(this); if (g) return g; }
      return 'hop';
    }

    hopFrame() { return this.gait.seq[Math.floor(this.t / this.gait.step) % this.gait.seq.length]; }
    hopLift() { return HOP[this.hopFrame()][2] * this.gait.lift; }

    updateHop(dt) {
      this.t += dt;
      const dx = this.tx - this.x, dy = this.ty - this.y, d = Math.hypot(dx, dy);
      if (d > 0.5 && this.hopLift() > 0) {
        const step = Math.min(d, this.gait.speed * dt);
        this.x += dx / d * step; this.y += dy / d * step;
      }
      if (d > 0.5 || Math.floor(this.t / this.gait.step) % this.gait.seq.length !== 0) return;
      this.x = this.tx; this.y = this.floor = this.ty;
      const then = this.then;
      this.then = null;
      if (then) then(); else this.idle();
    }

    play(steps, done) {
      this.setState('act');
      this.steps = steps; this.si = -1; this.done = done;
      this.next();
    }

    next() {
      this.si++;
      if (this.si >= this.steps.length) {
        const done = this.done;
        this.done = null;
        if (done) done();
        if (this.state === 'act' && !this.steps[this.si]) this.idle();
        return;
      }
      const s = this.steps[this.si];
      this.st = 0;
      if (s.fn) s.fn();
      if (this.state !== 'act' || this.steps[this.si] !== s) return;
      if (s.img) this.pose = s.img;
      if (s.sq) this.sqv += s.sq;
    }

    updateAct(dt) {
      const s = this.steps[this.si];
      this.st += dt;
      if (s.vx) this.x = clamp(this.x + s.vx * dt, X_MIN, X_MAX);
      if (s.dy) this.lift = Math.max(0, s.dy(this.st));
      else if (this.lift > 0) this.lift = Math.max(0, this.lift - dt * 65);
      this.wig = s.wig ? Math.round(Math.sin(this.st * 40)) * s.wig : 0;
      if (this.st >= s.d) this.next();
    }

    still(base, sec, blink = 'blink') {
      const steps = [];
      let left = sec;
      while (left > 0) {
        const a = Math.min(left, rnd(1.4, 3.4));
        steps.push({ img: base, d: a }, { img: blink, d: 0.14 });
        left -= a + 0.14;
      }
      return steps;
    }

    head() { return { x: this.x + this.face * 2, y: this.y - 14 }; }

    pickUp() {
      this.task++;
      this.lift = 0;
      this.hook('lifted');
      this.setState('held');
      this.heldLast = { x: Nest.hand.x, y: Nest.hand.y };
      this.then = null; this.done = null;
      this.hook('stop');
      this.heldKind = Nest.forced('heldKind', () => {
        const list = this.fluffy ? HELD_FLUFFY : HELD_NORMAL;
        return list[Math.floor(Math.random() * list.length)];
      });
      if (this.heldKind === 'stun' || this.heldKind === 'fluff_stun') Nest.fx.exclaim(Nest.hand.x + this.face * 3, Nest.hand.y - 5);
      Nest.fx.clear('dizzy');
      this.lastDizzy = -9;
    }

    starAt() {
      if (this.state === 'held') return { x: Nest.hand.x + this.face * 2, y: Nest.hand.y - 3 };
      const h = this.head();
      return { x: h.x, y: h.y - 1 - this.liftNow() };
    }

    throwAt(x, yTop, vx, vy) {
      this.setState('fall');
      this.x = x;
      this.y = yTop + 13;
      this.vx = vx; this.vy = vy;
      this.hardest = 0;
      if (Math.abs(vx) > 5) this.face = Math.sign(vx);
    }

    landFloor() {
      const minY = this.x < Nest.room.BOUNDS.tentWalkX ? 83 : 79;
      return Math.min(Y_FRONT, Math.max(this.floor, minY));
    }

    updateFall(dt) {
      this.vy += GRAV * dt;
      this.x += this.vx * dt;
      this.y += this.vy * dt;
      this.vx *= 0.998;
      if (this.x < X_MIN || this.x > X_MAX) {
        this.x = clamp(this.x, X_MIN, X_MAX);
        this.sqv += Math.min(4, Math.abs(this.vx) / 120);
        this.vx = -this.vx * 0.6;
        if (this.onJolt) this.onJolt();
      }
      if (this.y - 14 < 2 && this.vy < 0) {
        this.y = 16;
        this.sqv += Math.min(4, -this.vy / 120);
        this.vy = -this.vy * 0.5;
        if (this.onJolt) this.onJolt();
      }
      const landY = this.landFloor();
      if (this.y < landY) return;
      this.floor = landY;
      this.y = this.floor;
      this.hardest = Math.max(this.hardest, this.vy);
      if (this.vy > 45) {
        this.sqv += Math.min(11, this.vy / 22);
        Nest.fx.dust(this.x, this.y, Math.min(8, Math.round(this.vy / 30)));
        this.vy = -this.vy * 0.5;
        this.vx *= 0.8;
        return;
      }
      this.vx = this.vy = 0;
      if (this.onLanded && this.onLanded(this.hardest)) return;
      if (this.hardest > 150) {
        return this.play([{ img: 'blink', d: 1.4, fn: () => Nest.fx.dizzy(() => this.starAt()) }, { img: 'sit', d: 0.3, sq: 1 }]);
      }
      this.idle(0.4);
    }

    update(dt) {
      this.updateSquash(dt);
      if (this.state !== 'act' && this.lift > 0) this.lift = Math.max(0, this.lift - dt * 65);
      this.hook('tick', dt);
      switch (this.state) {
        case 'idle':
          this.wait -= dt;
          this.blinking = (this.blinking || 0) - dt;
          if ((this.blinkAt -= dt) <= 0) { this.blinking = 0.14; this.blinkAt = rnd(1.5, 4); }
          if (this.wait <= 0) this.think();
          break;
        case 'hop': this.updateHop(dt); break;
        case 'act': this.updateAct(dt); break;
        case 'sleep': this.updateSleep(dt); break;
        case 'held':
          this.t += dt;
          if (this.heldLast) {
            const d = Math.hypot(Nest.hand.x - this.heldLast.x, Nest.hand.y - this.heldLast.y);
            this.heldLast.x = Nest.hand.x; this.heldLast.y = Nest.hand.y;
            if (d > 0.2 && this.onDragged) this.onDragged(d);
          }
          if (this.heldKind === 'daze' && this.t - this.lastDizzy > 1.6) { this.lastDizzy = this.t; Nest.fx.dizzy(() => this.starAt()); }
          break;
        case 'fall': this.updateFall(dt); break;
      }
    }

    updateSquash(dt) {
      if (!this.sq && !this.sqv) return;
      this.sqv += (-220 * this.sq - 7 * this.sqv) * dt;
      this.sq = clamp(this.sq + this.sqv * dt, -0.35, 0.45);
      if (Math.abs(this.sq) < 0.004 && Math.abs(this.sqv) < 0.05) this.sq = this.sqv = 0;
    }

    liftNow() { return this.state === 'hop' ? this.hopLift() : (this.lift || 0); }

    box() {
      const bottom = this.y - this.liftNow();
      return { x0: this.x - 7, x1: this.x + 7, y0: bottom - 14, y1: bottom };
    }

    hit(px, py) {
      if (this.state === 'held') return false;
      const b = this.box();
      return px >= b.x0 - 1 && px <= b.x1 + 1 && py >= b.y0 - 1 && py <= b.y1 + 1;
    }

    center() { const b = this.box(); return { x: (b.x0 + b.x1) / 2, y: (b.y0 + b.y1) / 2 }; }
    sprite(ctx, im, ...args) { this.blit(ctx, im, ...args); }

    blit(ctx, im, ax, ay, ox, oy, scaleX, scaleY, flip) {
      const w = im.width, h = im.height;
      const dw = Math.max(1, Math.round(w * scaleX)), dh = Math.max(1, Math.round(h * scaleY));
      const left = Math.round(ax - ox * dw / w), top = Math.round(ay - oy * dh / h);
      const scaledIm = im.bunny && (dw !== w || dh !== h) ? scaleSprite(im, dw, dh) : null;
      const drawIm = im.bunny && Nest.light ? Nest.light.lit(scaledIm || im, ax, ay - 6, 0.42) : (scaledIm || im);
      ctx.save();
      if (flip) { ctx.translate(Math.round(ax) * 2, 0); ctx.scale(-1, 1); }
      if (scaledIm) ctx.drawImage(drawIm, left - 1, top - 1);
      else ctx.drawImage(drawIm, left, top, dw, dh);
      ctx.restore();
    }

    drawHeld(ctx) {
      const sec = this.t;
      const lively = ['kick', 'stun', 'fluff_stun'].includes(this.heldKind);
      const name = this.heldKind === 'kick' ? `kick${Math.floor(sec / 0.15) % 2}` : this.heldKind;
      const sq = -0.3 * Math.exp(-sec * 5) * Math.cos(sec * 15);
      const wig = Math.round(Math.sin(sec * (lively ? 22 : 6)));
      this.sprite(ctx, Nest.img[`held_${name}`], Nest.hand.x + wig, Nest.hand.y, 8, 4, (1 + sq * 0.8) * 0.96, (1 - sq) * 1.04, this.face < 0);
    }

    draw(ctx) {
      if (this.state !== 'held') {
        const ground = this.state === 'fall' ? this.landFloor() : this.y;
        const up = this.state === 'fall' ? Math.max(0, ground - this.y) : this.liftNow();
        ctx.fillStyle = `rgba(0,0,0,${Math.max(0.08, 0.3 - up / 80)})`;
        ctx.fillRect(Math.round(this.x) - 5, Math.round(ground), 10, 1);
      }
      if (this.state === 'held') return this.drawHeld(ctx);
      let sx = 1 + this.sq * 0.8, sy = 1 - this.sq;
      if (this.state === 'hop') { const [hx, hy] = HOP[this.hopFrame()]; sx *= hx; sy *= hy; }
      if (this.state === 'fall') { const st = Math.min(0.22, Math.abs(this.vy) / 1100); sx -= st * 0.5; sy += st; }
      if (this.state === 'sleep') { const b = (Math.sin(this.t * 2.1) + 1) / 2; sx *= 1 + 0.02 * b; sy *= 1 + 0.06 * b; }
      this.sprite(ctx, this.img, this.x + this.wig, this.y - this.liftNow(), 8, 16, sx, sy, this.face < 0);
    }
  }

  Bunny.AREA = { X_MIN, X_MAX, Y_BACK, Y_FRONT };
  Nest.Bunny = Bunny;
})();
