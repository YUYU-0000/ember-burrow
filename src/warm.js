(() => {
  const { clamp } = Nest;
  const store = Nest.store('burrow.form');
  const SPOT = Nest.room.SPOT;
  class Warm {
    init() {
      const s = store.load() || {};
      this.fluffy = !!s.fluffy;
      this.heavy = !!s.heavy;
      this.cold = s.cold != null && Number.isFinite(+s.cold) ? +s.cold : 30;
      this.saveT = 0;
    }
    tick(dt) { this.updateCold(dt); }
    pose(name) {
      if (!this.fluffy) return name;
      const base = this.heavy ? 'fluff' : 'fluff_soft';
      return {
        sit: base, blink: `${base}_blink`, loaf: `${base}_loaf`, sleep: `${base}_sleep`,
        happy: `${base}_blink`, twitch: base, leap: base, leap_tuck: base, flop: `${base}_loaf`, flop_long: `${base}_loaf`,
        chew0: 'fluff_chew0', chew1: 'fluff_chew1', reach: base, stretch: base,
        drowsy: `${base}_drowsy`, loaf_drowsy: `${base}_loaf_drowsy`, tuck_a: 'fluff_tuck', tuck_b: 'fluff_tuck', tuck_c: 'fluff_tuck',
        gift_open: base, gift_peek: base, gift_startle: base, gift_awe: base, gift_yum: `${base}_blink`,
        bat0: base, bat1: `${base}_blink`, knead0: `${base}_blink`, knead1: `${base}_blink`,
        stalk: base, pounce: `${base}_blink`, sniff0: base, sniff1: `${base}_blink`,
      }[name] || base;
    }
    gait() { return this.fluffy ? 'fluffy' : null; }
    save() { store.save({ fluffy: this.fluffy, heavy: this.heavy, cold: Math.round(this.cold) }); }

    thinkWarm() {
      if (this.fluffy && this.cold < 25) { this.shakeOff(() => this.idle(0.3)); return true; }
      if (!this.fluffy && this.cold > 70 && Nest.roll(0.4, 'cold')) { this.fluffUp(() => this.idle(0.5)); return true; }
      if (!this.fluffy && Nest.roll(0.025, 'burst')) { this.cold = 75; this.fluffUp(() => this.idle(0.5)); return true; }
      return false;
    }

    fluffUp(then) {
      const heavy = Nest.roll(Nest.room.night() || this.watching ? 0.7 : 0.35, 'heavy');
      this.play([
        { img: 'sit', d: 0.15 },
        { img: 'sit', d: 0.5, wig: 1 },
        { img: 'loaf', d: 0.18, sq: 2.5 },
        { img: 'sit', d: 0.6, sq: -3, fn: () => {
          this.fluffy = true; this.heavy = heavy; this.save();
          for (let i = 0; i < 5; i++) Nest.fx.fur(this.x, this.y - 8, true);
        } },
        { img: 'blink', d: 0.15 }, { img: 'sit', d: 0.4 },
      ], then);
    }
    shakeOff(then) {
      this.play([
        { img: 'sit', d: 0.55, wig: 2, fn: () => { for (let i = 0; i < 6; i++) Nest.fx.fur(this.x, this.y - 8, false); } },
        { img: 'sit', d: 0.3, sq: 2.5, fn: () => { this.fluffy = false; this.cold = Math.max(0, this.cold - 20); this.save(); } },
        { img: 'twitch', d: 0.25 }, { img: 'sit', d: 0.2 },
      ], then);
    }
    updateCold(dt) {
      const nearFire = Nest.room.lit && Math.abs(this.x - SPOT.fire.x) < 16 && this.y <= 82 && !['held', 'fall'].includes(this.state);
      const inBed = this.asleep() && Math.abs(this.x - SPOT.bed.x) < 6;
      let rate = (Nest.room.night() ? 0.45 : 0.18) + (Nest.room.lit ? 0 : 0.3);
      if (this.watching) rate += 1.2;
      if (nearFire) rate = -8;
      else if (inBed) rate = -0.3;
      this.cold = clamp(this.cold + rate * dt, 0, 100);
      this.saveT += dt;
      if (this.saveT > 30) { this.saveT = 0; this.save(); }
    }
  }

  Nest.Bunny.part(Warm);
})();
