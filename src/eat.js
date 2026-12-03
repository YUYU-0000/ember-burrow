(() => {
  const { rnd, clamp } = Nest;
  const { X_MIN, Y_BACK, Y_FRONT } = Nest.Bunny.AREA;
  const FULL_N = 5, FULL_SEC = 600;
  const FEED_DIST = 8;

  class Eat {
    init() {
      this.fed = [];
      this.eating = null;
      this.hover = 0;
    }

    stop() { this.eating = null; }
    tick(dt) { this.updateHover(dt); }

    full() { this.fed = this.fed.filter((t) => Nest.clock - t < FULL_SEC); return this.fed.length >= FULL_N; }
    mouth() { return { x: this.x + this.face * 6, y: this.y - 6 }; }
    free() {
      return !this.sleepBusy() && !this.eating && !this.playing && this.openedGiftBox < 0
        && this.watchingGiftBox < 0 && ['idle', 'hop'].includes(this.state);
    }
    canHandFeed() {
      return !this.sleepBusy() && !this.eating && this.openedGiftBox < 0 && this.lift <= 0
        && !['held', 'fall'].includes(this.state);
    }
    milkNear(m, dx = 18, dy = 10) {
      return m.level > 0 && m.state === 'rest' && !Nest.foodFx.isMilkBusy()
        && Math.abs(m.x + 2 - this.x) < dx && Math.abs(m.bottom() - this.y) < dy;
    }

    chew() {
      const crumb = () => Nest.fx.crumb(this.mouth().x, this.mouth().y + 2, this.y);
      return [
        { img: 'chew0', d: 0.35, sq: 1 }, { img: 'chew1', d: 0.35, sq: 1.2, fn: crumb },
        { img: 'chew0', d: 0.35, sq: 1 }, { img: 'chew1', d: 0.35, sq: 1.2, fn: crumb },
        { img: 'chew0', d: 0.35, sq: 1 }, { img: 'chew1', d: 0.4, sq: 1.2, fn: crumb },
        { img: 'happy', d: 0.7, sq: 2, fn: () => { this.fed.push(Nest.clock); this.eating = null; Nest.fx.heart(this.head().x, this.head().y); } },
        { img: 'sit', d: 0.2 },
      ];
    }

    gone() {
      Nest.fx.question(this.head().x, this.head().y);
      this.idle(0.5);
    }

    eat() {
      const F = Nest.food;
      const c = F.floor.filter((k) => k.rest && !k.fading).sort((a, b) => Math.abs(a.x - this.x) - Math.abs(b.x - this.x))[0];
      if (c) return this.eatFloor(c);
      if (F.tinReady()) return this.eatTin();
      this.idle();
    }

    eatTin() {
      const F = Nest.food, tin = F.tin;
      const left = tin.x - 7 >= X_MIN;
      const at = { x: left ? tin.x - 6 : tin.x + tin.w + 6, y: clamp(tin.bottom() + 6, Y_BACK + 3, Y_FRONT) };
      this.eating = tin;
      this.goTo(at.x, at.y, this.guard(() => {
        if (!F.tinReady()) return this.gone();
        this.eating = tin;
        this.face = left ? 1 : -1;
        const steps = [];
        if (!tin.open) steps.push({ img: 'reach', d: 0.4, sq: 1 }, { img: 'reach', d: 0.3, sq: 2, fn: () => F.openTin() });
        steps.push({ img: 'reach', d: 0.35, sq: 1, fn: () => { if (F.takeOne()) this.eating = 'cookie'; else this.gone(); } }, ...this.chew());
        const wantSip = Nest.roll(0.35, 'sip');
        this.play(steps, this.guard(() => {
          const m = F.milk;
          if (!wantSip || !this.milkNear(m)) return this.idle();
          this.eating = m;
          this.face = m.x + 2 > this.x ? 1 : -1;
          this.play([
            { img: 'reach', d: 0.5, sq: 1, fn: () => { if (this.milkNear(m)) F.sipOnce(); else this.gone(); } },
            { img: 'happy', d: 0.5 },
          ]);
        }));
      }));
    }

    eatFloor(c) {
      this.eating = c;
      const side = this.x < c.x ? -6 : 6;
      const near = () => Nest.food.floor.includes(c) && c.rest && !c.fading && Math.abs(c.x - this.x) < 16;
      this.goTo(c.x + side, clamp(c.y + 2, Y_BACK, Y_FRONT), this.guard(() => {
        if (!near()) return this.gone();
        this.eating = c;
        this.face = c.x > this.x ? 1 : -1;
        this.play([{ img: 'loaf', d: 0.3, sq: 2, fn: () => { if (near()) Nest.food.eatFloor(c); else this.gone(); } }, ...this.chew()]);
      }));
    }

    cookieDropped(c) {
      if (!this.free() || this.full()) return;
      Nest.after(rnd(0.3, 0.8), () => {
        if (!this.free() || !Nest.food.floor.includes(c) || !c.rest || c.fading) return;
        this.interrupt();
        this.eatFloor(c);
      }, this);
    }

    takeCookie(x, y) {
      const m = this.mouth();
      if (Math.hypot(x - m.x, y - m.y) > FEED_DIST || ['held', 'fall'].includes(this.state)) return false;
      if (this.sleeping() || this.goingToBed) { this.sqv += 0.6; return false; }
      if (!this.canHandFeed()) return false;
      if (this.full()) { this.refuse(); return false; }
      this.interrupt();
      this.eating = 'hand';
      this.face = x >= this.x ? 1 : -1;
      Nest.food.flyToMouth(x, y, () => this.mouth());
      this.play([{ img: 'reach', d: 0.25, sq: 1.5 }, ...this.chew()]);
      return true;
    }

    refuse() {
      this.interrupt();
      this.play([{ img: 'twitch', d: 0.2 }, { img: 'blink', d: 0.7, fn: () => { this.face = -this.face; Nest.fx.dots(this.head().x, this.head().y); } }, { img: 'sit', d: 0.3 }]);
    }

    updateHover(dt) {
      const c = Nest.food.carry, m = this.mouth();
      if (!c || Math.hypot(c.x - m.x, c.y - m.y) > FEED_DIST) { this.hover = 0; return; }
      this.hover += dt;
      if (this.sleeping() || this.goingToBed) { if (this.hover > 0.8) { this.hover = 0; this.sqv += 0.6; } return; }
      if (this.hover < 0.35 || !this.canHandFeed()) return;
      this.hover = -3;
      if (this.full()) return this.refuse();
      const carried = Nest.food.takeCarry();
      this.takeCookie(carried ? carried.x : m.x, carried ? carried.y : m.y);
    }

    milkPlaced(milk) {
      if (!this.free() || !this.milkNear(milk, 16, 8)) return;
      this.interrupt();
      this.eating = milk;
      this.face = milk.x + 2 > this.x ? 1 : -1;
      this.play([
        { img: 'sit', d: 0.3 },
        { img: 'reach', d: 0.6, sq: 1, fn: () => { if (this.milkNear(milk)) Nest.food.sipOnce(); else this.gone(); } },
        { img: 'happy', d: 0.6, sq: 1.5 },
      ]);
    }

    lostFood(it) {
      if (this.eating !== it || !['act', 'hop'].includes(this.state)) return;
      this.interrupt();
      this.gone();
    }
  }

  Nest.Bunny.part(Eat);
})();
