(() => {
  const { rnd, clamp } = Nest;
  const { X_MIN, X_MAX, Y_BACK, Y_FRONT } = Nest.Bunny.AREA;
  const SPOT = Nest.room.SPOT;
  const REST_ACTS = ['sitAround', 'loaf', 'flop', 'wander'];
  const SHAKE_BEFORE = ['wash', 'zoom', 'binky', 'flop'];

  class Acts {
    init() {
      this.watching = false;
      this.waitingFire = false;
      this.warming = false;
      this.pokes = [];
      this.roughThrows = [];
      this.recent = [];
      this.restStreak = 0;
      this.envCoolUntil = 0;
      this.mood = Math.random() < 0.55 ? 'lively' : 'cozy';
      this.moodUntil = Nest.clock + rnd(50, 100);
    }

    stop() {
      this.watching = false;
      this.waitingFire = false;
      this.warming = false;
    }

    updateMood() {
      if (Nest.clock < this.moodUntil) return;
      const h = Nest.minutes() / 60;
      const livelyBias = (h >= 7.5 && h < 11.5) ? 0.65 : (h >= 21 || (h >= 13 && h < 16)) ? 0.45 : 0.55;
      const flip = Math.random() < 0.72;
      this.mood = flip ? (this.mood === 'lively' ? 'cozy' : 'lively') : (Math.random() < livelyBias ? 'lively' : 'cozy');
      this.moodUntil = Nest.clock + rnd(45, 105);
    }

    idleDelay() {
      this.updateMood();
      return this.mood === 'lively' ? rnd(0.7, 1.4) : rnd(1.3, 2.2);
    }

    think() {
      if (this.thinkSleep() || this.thinkWarm()) return;
      this.updateMood();

      const lively = this.mood === 'lively';
      const canEat = Nest.food.canEat() && !this.full();
      const lit = Nest.room.lit;
      const open = Nest.room.curt === 'open';
      const warm = lit ? 'fire' : 'waitFire';
      const win = open ? 'window' : 'peek';

      let pool = lively
        ? [
          ['playToy', 1.3], ['openGift', 1.2], ['kneadBed', 1.0], ['chaseAmbient', 1.0],
          ['sniffCocoa', open ? 1.0 : 0], ['eat', canEat ? 1.1 : 0],
          ['tree', 0.9], [win, 0.9], [warm, lit ? 0.9 : 0.6],
          ['wash', 0.9], ['binky', 0.8], ['twitch', 0.7], ['zoom', 0.15],
          ['wander', 0.9], ['loaf', 0.8], ['flop', 0.7], ['sitAround', 0.6],
        ]
        : [
          ['playToy', 1.0], ['openGift', 1.0], ['kneadBed', 1.0], ['chaseAmbient', 0.7],
          ['sniffCocoa', open ? 1.0 : 0], ['eat', canEat ? 1.0 : 0],
          ['tree', 0.9], [win, 1.1], [warm, lit ? 1.3 : 0.7],
          ['wash', 1.0], ['binky', 0.4], ['twitch', 0.7], ['zoom', 0.06],
          ['wander', 0.9], ['loaf', 1.2], ['flop', 1.1], ['sitAround', 0.9],
        ];

      if (this.fluffy) {
        pool = pool.map(([k, w]) => [k, w * (k === warm ? 1.35 : k === 'loaf' ? 1.15 : k === 'zoom' ? 0.4 : 1)]);
      }
      pool = pool.filter(([, w]) => w > 0);

      const maxRest = lively ? 1 : 2;
      if (this.restStreak >= maxRest) {
        const active = pool.filter(([k]) => !REST_ACTS.includes(k));
        if (active.length) pool = active;
      }

      const fresh = pool.filter(([k]) => !this.recent.includes(k));
      const choice = Nest.pick(fresh.length ? fresh : pool, 'act');
      this.recent.push(choice);
      if (this.recent.length > 3) this.recent.shift();
      this.restStreak = REST_ACTS.includes(choice) ? this.restStreak + 1 : 0;
      this.doThing(choice);
    }

    doThing(what) {
      if (this.fluffy && SHAKE_BEFORE.includes(what)) {
        return this.shakeOff(() => this.doThing(what));
      }
      this[what]();
    }

    wander() {
      const d = Math.random() < 0.25 ? rnd(28, 56) : rnd(12, 26);
      let tx = this.x + (Math.random() < 0.5 ? -d : d);
      if (tx < X_MIN || tx > X_MAX) tx = this.x - (tx - this.x);
      this.goTo(tx, clamp(this.y + rnd(-3, 3), Y_BACK + 1, Y_FRONT));
    }

    sitAround() {
      const steps = [];
      let left = this.mood === 'lively' ? rnd(2.2, 3.6) : rnd(3.2, 5.0);
      while (left > 0) {
        const a = rnd(1.1, 2.2);
        steps.push({ img: 'sit', d: a }, Nest.pick([
          [{ img: 'blink', d: 0.14 }, 3],
          [{ img: 'sit', d: 0.1, fn: () => { this.face = -this.face; } }, 2],
          [{ img: 'twitch', d: 0.22, sq: 1 }, 2],
        ]));
        left -= a;
      }
      this.play(steps);
    }

    wash() {
      this.play([
        { img: 'sit', d: 0.22 },
        { img: 'wash0', d: 0.3, sq: 1.5 }, { img: 'wash1', d: 0.3, sq: 1 }, { img: 'wash0', d: 0.3, sq: 1 },
        { img: 'wash1', d: 0.3, sq: 1 }, { img: 'wash0', d: 0.3, sq: 1 }, { img: 'wash1', d: 0.36, sq: 1 },
        { img: 'happy', d: 0.65, sq: 2 }, { img: 'sit', d: 0.25, sq: 1 },
      ]);
    }

    loaf() {
      const dur = this.mood === 'lively' ? rnd(2.5, 4.2) : rnd(3.8, 6.2);
      this.play([{ img: 'loaf', d: 0.3, sq: 2 }, ...this.still('loaf', dur, 'sleep'), { img: 'sit', d: 0.3, sq: 2 }]);
    }

    twitch() {
      this.play([{ img: 'twitch', d: 0.22, sq: 1 }, { img: 'sit', d: 0.2 }, { img: 'twitch', d: 0.22, sq: 1 }, { img: 'sit', d: 0.35 }]);
    }

    binky(n = Nest.pick([[1, 2], [2, 1]])) {
      const leap = Nest.pick([['leap', 1], ['leap_tuck', 1]], 'leap');
      const once = [
        { img: 'sit', d: 0.12, sq: 2.5 },
        { img: leap, d: 0.42, dy: (t) => Math.sin(Math.PI * t / 0.42) * 9, fn: () => { if (Math.random() < 0.5) this.face = -this.face; } },
        { img: 'sit', d: 0.22, sq: 3, fn: () => Nest.fx.dust(this.x, this.y, 4) },
      ];
      const steps = [];
      for (let i = 0; i < n; i++) steps.push(...once);
      steps.push({ img: 'happy', d: 0.7, fn: () => Nest.fx.heart(this.head().x, this.head().y) }, { img: 'sit', d: 0.2 });
      this.play(steps);
    }

    zoom() {
      Nest.fx.exclaim(this.head().x, this.head().y);
      let laps = Nest.pick([[2, 3], [3, 1]]);
      const run = this.guard(() => {
        if (laps-- <= 0) { this.cold = Math.max(0, this.cold - 40); return this.flop(); }
        this.goTo(this.x < 60 ? rnd(98, X_MAX) : rnd(X_MIN, 22), rnd(Y_BACK + 2, Y_FRONT), run, 'zoom');
      });
      this.play([{ img: 'sit', d: 0.3, sq: 2 }], run);
    }

    flop() {
      const look = Nest.pick([['flop', 1], ['flop_long', 1]], 'flop');
      const dur = this.mood === 'lively' ? rnd(3, 5.2) : rnd(4.5, 7.2);
      this.play([
        { img: 'sit', d: 0.2 },
        { img: look, d: dur, sq: 3, fn: () => Nest.fx.dust(this.x, this.y, 3) },
        { img: 'sit', d: 0.3, sq: 2 },
      ]);
    }

    fire() {
      const s = SPOT.fire;
      this.goTo(s.x + rnd(-6, 6), s.y + rnd(0, 3), this.guard(() => {
        if (!Nest.room.lit) return this.waitFire();
        this.face = Math.random() < 0.5 ? 1 : -1;
        this.warming = true;
        const how = this.fluffy ? 'warm' : Nest.pick([['warm', 2], ['flop', 1]], 'fireDo');
        const dur = this.mood === 'lively' ? rnd(3.5, 6) : rnd(5, 8.5);
        if (how === 'flop') {
          const look = Nest.pick([['flop', 1], ['flop_long', 1]], 'flop');
          return this.play([
            { img: 'sit', d: 0.2 },
            { img: look, d: dur, sq: 3, fn: () => Nest.fx.dust(this.x, this.y, 3) },
            { img: 'sit', d: 0.3, sq: 2 },
          ], () => { this.warming = false; });
        }
        this.play([{ img: 'loaf', d: 0.3, sq: 2 }, ...this.still('loaf', dur, 'sleep'), { img: 'sit', d: 0.3, sq: 2 }],
          () => { this.warming = false; });
      }));
    }

    tree() {
      const s = SPOT.tree;
      this.goTo(s.x, s.y, this.guard(() => {
        this.face = 1;
        this.play([
          { img: 'sit', d: 0.35 }, { img: 'twitch', d: 0.24, sq: 1 }, { img: 'sit', d: 0.2 }, { img: 'twitch', d: 0.24, sq: 1 },
          { img: 'sit', d: 0.25 }, { img: 'happy', d: 0.85, sq: 2, fn: () => Nest.fx.heart(this.head().x, this.head().y) },
        ]);
      }));
    }

    window() {
      const s = SPOT.window;
      this.goTo(s.x, s.y, this.guard(() => {
        if (Nest.room.curt !== 'open') return this.peek();
        this.face = -1;
        this.sawStar = false;
        const dur = this.mood === 'lively' ? rnd(3, 5.2) : rnd(4.5, 7.2);
        this.play([{ img: 'sit', d: 0.2, fn: () => { this.watching = true; } }, ...this.still('sit', dur)],
          this.guard(() => { this.watching = false; if (this.sawStar) this.binky(1); }));
      }));
    }

    peek() {
      const s = SPOT.window;
      this.goTo(s.x, s.y, this.guard(() => {
        if (Nest.room.curt === 'open') return this.window();
        this.face = -1;
        this.play([
          { img: 'sit', d: 0.28 }, { img: 'reach', d: 0.9, sq: 1.5 }, { img: 'twitch', d: 0.24, sq: 1 },
          { img: 'reach', d: 0.7, sq: 1 }, { img: 'sit', d: 0.45, sq: 1.5, fn: () => Nest.fx.dots(this.head().x, this.head().y) },
        ]);
      }));
    }

    waitFire() {
      const s = SPOT.fire;
      this.goTo(s.x + rnd(-4, 4), s.y + rnd(0, 2), this.guard(() => {
        if (Nest.room.lit) return this.fire();
        this.face = Math.random() < 0.5 ? 1 : -1;
        this.waitingFire = true;
        this.play([{ img: 'sit', d: 0.3 }, ...this.still('sit', rnd(3, 5.5)), { img: 'twitch', d: 0.24, sq: 1 }, { img: 'sit', d: 0.3 }],
          () => { this.waitingFire = false; });
      }));
    }

    glanceAt(tx) {
      if (this.sleepBusy() || this.state !== 'idle' || Nest.clock < this.envCoolUntil || !Nest.roll(0.32, 'envGlance')) return;
      this.envCoolUntil = Nest.clock + rnd(16, 24);
      this.face = tx >= this.x ? 1 : -1;
      this.play([{ img: 'twitch', d: 0.24, sq: 1 }, { img: 'sit', d: 0.55 }]);
    }

    fireChanged(lit) {
      if (!lit && this.warming && this.state === 'act') {
        this.interrupt();
        const h = this.head();
        return this.play([{ img: 'sit', d: 0.35, sq: 1.5, fn: () => Nest.fx.question(h.x, h.y) }, { img: 'twitch', d: 0.24 }, { img: 'sit', d: 0.3 }]);
      }
      if (lit && this.waitingFire && this.state === 'act') {
        this.interrupt();
        this.warming = true;
        const h = this.head();
        return this.play([
          { img: 'happy', d: 0.8, sq: 2.5, fn: () => Nest.fx.heart(h.x, h.y) },
          { img: 'loaf', d: 0.3, sq: 2 }, ...this.still('loaf', rnd(4, 7), 'sleep'), { img: 'sit', d: 0.3, sq: 2 },
        ], () => { this.warming = false; });
      }
      this.glanceAt(SPOT.fire.x);
    }

    curtainChanged(curt) {
      if (curt === 'closed' && (this.watching || this.sniffing) && this.state === 'act') {
        this.interrupt();
        const h = this.head();
        return this.play([{ img: 'sit', d: 0.45, sq: 1, fn: () => Nest.fx.dots(h.x, h.y) }, { img: 'sit', d: 0.25 }]);
      }
      this.glanceAt(22);
    }

    treeChanged() { this.glanceAt(100); }

    meteor() {
      if (!this.watching) return;
      this.sawStar = true;
      this.perk(10);
      Nest.fx.exclaim(this.head().x, this.head().y);
    }

    noteRoughThrow(hardest) {
      if (hardest < 100) return false;
      this.roughThrows = this.roughThrows.filter((t) => Nest.clock - t < 20).concat(Nest.clock);
      if (this.roughThrows.length < 4) return false;
      this.roughThrows = [];
      const h = this.head();
      Nest.fx.angry(h.x, h.y);
      this.goTo(this.x < 60 ? rnd(80, X_MAX) : rnd(X_MIN, 40), this.y);
      return true;
    }

    poke() {
      if (['held', 'fall'].includes(this.state)) return;
      if (this.sleeping()) return this.pokeSleeping();
      this.interrupt();
      if (this.pokeNight()) return;
      const h = this.head();
      this.pokes = this.pokes.filter((t) => Nest.clock - t < 2.5).concat(Nest.clock);
      if (this.pokes.length >= 4) {
        this.pokes = [];
        Nest.fx.angry(h.x, h.y);
        return this.goTo(this.x < 60 ? rnd(80, X_MAX) : rnd(X_MIN, 40), this.y);
      }
      if (this.fluffy) {
        this.cold = Math.max(0, this.cold - 8);
        return this.play([{ img: 'blink', d: 0.85, sq: 1.5, fn: () => Nest.fx.heart(h.x, h.y) }, { img: 'sit', d: 0.2 }]);
      }
      const how = Nest.pick([['love', 4], ['twitch', 2.5], ['binky', 2], ['wash', 1.5]], 'poke');
      if (how === 'love') return this.play([{ img: 'happy', d: 0.85, sq: 2, fn: () => Nest.fx.heart(h.x, h.y) }, { img: 'sit', d: 0.2 }]);
      this[how]();
    }
  }

  Nest.Bunny.part(Acts);
})();
