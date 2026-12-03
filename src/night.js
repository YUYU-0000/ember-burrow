(() => {
  const { rnd } = Nest;
  const SPOT = Nest.room.SPOT;
  const SLEEP = 15, HALF = 45, BRIGHT = 70;
  const FAST = 0.45, SLOW = 0.05;
  const SELF_WAKE = 0.2;
  const CURTAIN_SHIFT = 15;
  const ANNOY_DECAY = 40;
  const ANNOY_LIMIT = 3.6;
  const TUCKS = [['tuck_a', 1], ['tuck_b', 1], ['tuck_c', 1], ['turn', 1]];
  const noon = () => (Nest.minutes() + 720) % 1440;

  class Night {
    init() {
      this.alert = 0;
      this.groggyUntil = 0;
      this.napUntil = 0;
      this.floorWakeAt = 0;
      this.sleepPose = null;
      this.sleepingFlag = false;
      this.goingToBed = false;
      this.lastZ = 0;
      this.annoy = 0;
      this.annoyT = 0;
      this.nightPulls = 0;
      this.pullNight = null;
      this.dragAcc = 0;
      this.clearedSleep = false;
    }

    sleeping() { return this.state === 'sleep' || this.sleepingFlag; }
    sleepBusy() { return this.sleeping() || this.goingToBed || (this.sleepTime() && this.alert < BRIGHT); }
    stop() { this.sleepingFlag = false; this.goingToBed = false; this.napUntil = 0; }
    tick(dt) { this.updateAlert(dt); }
    pose(name) { return this.dozy() ? { sit: 'drowsy', loaf: 'loaf_drowsy' }[name] || name : name; }
    gait() { return this.dozy() ? 'dozy' : null; }

    resetSleepFlags() {
      this.sleepingFlag = false;
      this.goingToBed = false;
      this.napUntil = 0;
      this.floorWakeAt = 0;
      this.sleepPose = null;
    }

    bumpAnnoy(amt) {
      const elapsed = Math.max(0, Nest.clock - this.annoyT);
      this.annoy = Math.max(0, this.annoy - elapsed / ANNOY_DECAY) + amt;
      this.annoyT = Nest.clock;
      return this.annoy;
    }

    clearSleepiness() {
      this.resetSleepFlags();
      this.annoy = 0;
      this.alert = Math.max(this.alert, rnd(88, 100));
    }

    stirNight(alertAdd, annoyAdd, forceWake = false) {
      this.alert = Math.min(100, this.alert + alertAdd);
      if (forceWake || this.bumpAnnoy(annoyAdd) >= ANNOY_LIMIT || this.alert >= 84) {
        this.clearedSleep = true;
        this.clearSleepiness();
      }
    }

    lifted() {
      const wasSleeping = this.sleeping() || this.goingToBed;
      this.resetSleepFlags();
      this.dragAcc = 0;
      if (!this.sleepTime()) return;
      const p = this.plan();
      if (this.pullNight !== p.night) { this.pullNight = p.night; this.nightPulls = 0; }
      const fromBed = wasSleeping || this.alert <= SLEEP;
      if (fromBed) {
        this.nightPulls++;
        this.alert = Math.max(this.alert, rnd(52, 66));
      } else {
        this.alert = Math.min(100, Math.max(this.alert + 22, HALF + 10));
      }
      this.stirNight(0, fromBed ? 1.8 : 1.4, this.nightPulls >= 2);
    }

    onDragged(dist) {
      if (!this.sleepTime()) return;
      this.dragAcc += dist;
      if (this.dragAcc < 15) return;
      this.dragAcc -= 15;
      this.stirNight(10, 0.55);
    }

    onJolt() {
      if (!this.sleepTime()) return;
      this.stirNight(16, 1.2);
    }

    onLanded(hardest) {
      if (this.sleepTime()) {
        this.perk(hardest > 130 ? 18 : 8);
        if (this.clearedSleep) {
          this.clearedSleep = false;
          const h = this.head();
          this.play([
            { img: 'sit', d: 0.25, sq: 2, fn: () => Nest.fx.angry(h.x, h.y) },
            { img: 'twitch', d: 0.24, sq: 1 },
            { img: 'sit', d: 0.3 },
          ]);
          return true;
        }
        return false;
      }
      return this.noteRoughThrow ? this.noteRoughThrow(hardest) : false;
    }

    plan() {
      const night = Math.floor((Date.now() / 6e4 - new Date().getTimezoneOffset() - 720) / 1440);
      if (this.nightPlan?.night === night) return this.nightPlan;
      const r = (k) => { const s = Math.sin(night * 12.9898 + k * 78.233) * 43758.5453; return s - Math.floor(s); };
      const bed = 600 + r(1) * 180, wake = 1110 + r(2) * 90;
      const selfWake = r(3) < SELF_WAKE ? bed + 60 + r(4) * (wake - bed - 120) : null;
      this.nightPlan = { night, bed, wake, selfWake };
      return this.nightPlan;
    }

    sleepTime() {
      const p = this.plan(), m = noon();
      return m >= p.bed && m < p.wake + (Nest.room.curt === 'open' ? -CURTAIN_SHIFT : CURTAIN_SHIFT);
    }

    awakeAtNight() { return this.sleepTime() && this.alert > SLEEP; }
    dozy() { return (this.awakeAtNight() && this.alert < BRIGHT) || this.groggyUntil > Nest.clock; }
    perk(amt) { if (this.awakeAtNight()) this.alert = Math.min(100, this.alert + amt); }

    updateAlert(dt) {
      if (!this.sleepTime()) {
        this.alert = 0;
        this.clearedSleep = false;
        if (!this.sleeping()) this.annoy = 0;
        return;
      }
      if (this.sleeping() || this.state === 'held' || this.state === 'fall' || this.alert <= 0) return;
      const brightRoom = Nest.room.lit || Nest.room.treeOn ? 0.6 : 1;
      const rate = (this.alert >= HALF ? SLOW : FAST) * brightRoom;
      this.alert = Math.max(0, this.alert - rate * dt);
    }

    thinkSleep() {
      if (this.sleepTime()) {
        if (this.alert <= SLEEP) { this.toBed(); return true; }
        if (this.alert < HALF) { this.doze(); return true; }
        if (this.alert < BRIGHT) { this.drowsyThing(); return true; }
        return false;
      }
      if (this.groggyUntil > Nest.clock) { this.drowsyThing(); return true; }
      const m = Nest.minutes();
      if (m >= 13 * 60 && m < 16 * 60 && Nest.roll(0.04, 'nap')) {
        this.napUntil = Nest.clock + rnd(180, 480);
        this.goBed();
        return true;
      }
      return false;
    }

    toBed() {
      this.goingToBed = true;
      if (Math.abs(this.x - SPOT.bed.x) < 10) return this.goBed();
      this.play([...this.yawn(), ...this.nod(), ...this.nod()], () => this.goBed());
    }

    doze() {
      const steps = [{ img: 'loaf', d: 0.3, sq: 2 }];
      for (let n = Math.floor(rnd(2, 4)); n > 0; n--) steps.push(...this.nod('loaf'));
      this.play(steps, () => {
        if (this.alert < 25 && Nest.roll(0.4, 'dozeOff')) return this.sleepHere();
        this.idle(rnd(1, 2));
      });
    }

    drowsyThing() {
      this.doThing(Nest.pick([
        ['drowsySit', 8], ['loaf', 6], [Nest.room.lit ? 'fire' : 'waitFire', 6],
        [Nest.room.curt === 'open' ? 'window' : 'peek', 3], ['wander', 4],
      ], 'drowsy'));
    }

    drowsySit() {
      const steps = [];
      let left = rnd(3, 6);
      while (left > 0) {
        const a = rnd(1.2, 2.2);
        const turn = [{ img: 'sit', d: 0.1, fn: () => { this.face = -this.face; } }];
        steps.push({ img: 'sit', d: a }, ...Nest.pick([[this.nod(), 3], [this.yawn(), 2], [turn, 1]]));
        left -= a;
      }
      this.play(steps);
    }

    nod(base = 'sit') {
      const open = base === 'loaf' ? 'loaf_drowsy' : 'drowsy', shut = base === 'loaf' ? 'sleep' : 'blink';
      return [{ img: open, d: rnd(0.8, 1.5) }, { img: shut, d: rnd(0.5, 0.9), sq: 1 }, { img: open, d: 0.45, sq: -1.5 }];
    }

    yawn() {
      return [
        { img: 'blink', d: 0.8, sq: -3, fn: () => { const h = this.head(); Nest.fx.tilde(h.x, h.y - 2); } },
        { img: 'drowsy', d: 0.55, sq: 1.5 },
      ];
    }

    goBed() {
      const b = SPOT.bed;
      this.floorWakeAt = 0;
      this.sleepingFlag = false;
      this.goingToBed = true;
      this.goTo(b.x, b.y, this.guard(() => {
        this.face = 1;
        this.play([{ img: 'sit', d: 0.3 }, { img: 'loaf', d: 0.8, sq: 2 }, { img: 'sleep', d: 0.1 }], () => this.startSleep());
      }), null, true);
    }

    startSleep() {
      this.setState('sleep');
      this.alert = 0;
      this.sleepingFlag = true;
      this.goingToBed = false;
      this.sleepPose = null;
      this.deepAt = Nest.clock + (this.napUntil ? rnd(120, 300) : rnd(900, 2400));
      this.jerkAt = Nest.clock + rnd(8, 20);
    }

    updateSleep(dt) {
      this.t += dt;
      if (Nest.clock - this.lastZ > 2.6) { this.lastZ = Nest.clock; Nest.fx.z(this.x + this.face * 4, this.y - 11); }
      if (Nest.clock > this.jerkAt) { this.jerkAt = Nest.clock + rnd(8, 25); this.sqv += 1.6; }
      if (!this.sleepPose && !this.fluffy && Nest.clock > this.deepAt) {
        this.deepAt = Infinity;
        if (Nest.roll(0.6, 'deep')) { this.sleepPose = Nest.pick([['flop', 1], ['flop_long', 1]], 'flop'); this.sqv += 2; }
      }
      if (this.floorWakeAt && Nest.clock > this.floorWakeAt) return this.creepToBed();
      if (this.selfWakeDue()) return this.wakeSelf();
      const napping = this.napUntil && Nest.clock < this.napUntil;
      if (napping || (!this.napUntil && this.sleepTime())) return;
      const nap = this.napUntil, lying = this.sleepPose;
      this.resetSleepFlags();
      if (!nap) this.groggyUntil = Nest.clock + rnd(40, 100);
      this.play([
        ...(lying ? [{ img: lying, d: 0.6 }] : []),
        { img: 'loaf', d: 1.2 }, { img: 'sleep', d: 0.2 }, { img: 'loaf', d: 0.6 },
        { img: 'sit', d: 0.4, sq: 2 }, { img: 'twitch', d: 0.25 }, { img: 'sit', d: 0.3 },
      ], () => (nap ? this.wash() : this.morningUp()));
    }

    tuckBack(startImg = 'sleep') {
      const h = this.head(), tuck = Nest.pick(TUCKS, 'tuck');
      const steps = [{ img: startImg, d: 0.24, wig: 1 }];
      if (tuck === 'turn') steps.push({ img: 'loaf', d: 0.15, sq: 1.5 }, { img: 'sleep', d: 0.55, sq: -1, fn: () => { this.face = -this.face; Nest.fx.dots(h.x, h.y); } });
      else steps.push({ img: tuck, d: 0.6, sq: 1.5, fn: () => Nest.fx.dots(h.x, h.y) });
      this.sleepingFlag = true;
      this.play(steps, () => { this.setState('sleep'); this.sleepingFlag = true; this.sleepPose = tuck === 'turn' ? null : tuck; });
    }

    pokeNight() {
      if (!this.sleepTime()) return false;
      this.alert = Math.min(100, Math.max(this.alert, 40) + 14);
      if (this.bumpAnnoy(1.0) >= ANNOY_LIMIT) { this.wakeAnnoyed(); return true; }
      if (this.alert < BRIGHT) {
        const h = this.head();
        this.play([{ img: 'drowsy', d: 0.75, sq: 1, fn: () => Nest.fx.question(h.x, h.y) }, { img: 'sit', d: 0.25 }]);
        return true;
      }
      return false;
    }

    pokeSleeping() {
      const h = this.head();
      if (this.napUntil) {
        this.resetSleepFlags();
        this.task++;
        return this.play([{ img: 'loaf', d: 0.5, sq: 2, fn: () => Nest.fx.exclaim(h.x, h.y) }, { img: 'sit', d: 0.3, sq: 1.5 }]);
      }
      this.task++;
      const a = this.bumpAnnoy(1.4);
      if (a >= ANNOY_LIMIT) return this.wakeAnnoyed();
      if (a >= 2.2) return this.tuckBack('sleep');
      this.sleepingFlag = true;
      this.play([
        { img: 'loaf_drowsy', d: 0.85, sq: 1, fn: () => Nest.fx.question(h.x, h.y) },
        { img: 'sleep', d: 0.15 },
      ], () => { this.setState('sleep'); this.sleepingFlag = true; this.sleepPose = null; });
    }

    lightChanged(strong) {
      if (this.sleeping()) this.disturbed(Nest.roll(0.15 + 0.25 * strong, 'lightWake'), 'light');
    }

    heardThud(x) {
      if (this.sleeping() && Math.abs(x - this.x) < 20) this.disturbed(Nest.roll(0.45, 'thudWake'), 'thud');
    }

    disturbed(wake, how) {
      this.task++;
      const h = this.head(), lying = this.sleepPose;
      if (this.bumpAnnoy(how === 'thud' ? 1.5 : 1.3) >= ANNOY_LIMIT) return this.wakeAnnoyed();
      if (!wake) return this.tuckBack(lying || 'sleep');
      this.resetSleepFlags();
      if (this.sleepTime()) this.alert = Math.max(this.alert, rnd(48, 66));
      const start = how === 'thud'
        ? [{ img: 'loaf', d: 0.7, sq: 2.5, fn: () => Nest.fx.exclaim(h.x, h.y) }]
        : [{ img: lying || 'sleep', d: 0.25, wig: 1 }];
      this.play([...start, { img: 'loaf_drowsy', d: 0.9, fn: () => Nest.fx.dots(h.x, h.y) }, { img: 'sit', d: 0.35, sq: 2 }]);
    }

    wakeAnnoyed() {
      this.clearSleepiness();
      const h = this.head();
      this.play([
        { img: 'loaf', d: 0.3, sq: 2, fn: () => Nest.fx.angry(h.x, h.y) },
        { img: 'sit', d: 0.35, sq: 2 },
        { img: 'twitch', d: 0.24, sq: 1 },
        { img: 'sit', d: 0.3 },
      ]);
    }

    sleepHere() {
      this.alert = 0;
      this.goingToBed = true;
      this.play([{ img: 'sleep', d: 0.2 }], () => { this.startSleep(); this.floorWakeAt = Nest.clock + rnd(60, 180); });
    }

    creepToBed() {
      this.resetSleepFlags();
      this.goingToBed = true;
      this.alert = rnd(18, 24);
      this.play([{ img: 'sleep', d: 0.8 }, { img: 'loaf_drowsy', d: 1.2, sq: 1 }, { img: 'sleep', d: 0.6 }, { img: 'loaf_drowsy', d: 0.6 }],
        () => this.goBed());
    }

    selfWakeDue() {
      const p = this.plan();
      if (this.napUntil || p.selfWake === null || this.selfWoke === p.night || noon() < p.selfWake) return false;
      this.selfWoke = p.night;
      return this.sleepTime();
    }

    wakeSelf() {
      this.resetSleepFlags();
      this.alert = rnd(52, 70);
      this.play([
        { img: 'sleep', d: 0.8 }, { img: 'loaf', d: 1.2, sq: 1 }, { img: 'sit', d: 0.4, sq: 2 },
        { img: 'sit', d: 0.8, fn: () => { this.face = -this.face; } }, { img: 'sit', d: 0.8, fn: () => { this.face = -this.face; } },
      ]);
    }

    morningUp() {
      const stretch = this.fluffy ? [] : [{ img: 'sit', d: 0.3 }, { img: 'stretch', d: 1.4, sq: 1.5 }, { img: 'sit', d: 0.4, sq: 2 }];
      this.play([...stretch, ...this.yawn()], () => this.wash());
    }
  }

  Nest.Bunny.part(Night);
})();
