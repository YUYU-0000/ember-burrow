(() => {
  const { clamp } = Nest;
  const SPOT = Nest.room.SPOT;

  function giftReaction(bunny, box, kind) {
    const h = () => bunny.head();
    if (kind === 'ghost') {
      return [
        { img: 'gift_startle', d: 0.72, sq: 2.2, fn: () => Nest.fx.exclaim(h().x, h().y) },
        { img: 'blink', d: 0.2 },
        { img: 'gift_peek', d: 1.2, fn: () => Nest.fx.dots(h().x, h().y) },
      ];
    }
    if (kind === 'fish') {
      return [
        { img: 'gift_awe', d: 0.5, sq: 1.2 },
        { img: 'leap', d: 0.4, dy: (t) => Math.sin(Math.PI * t / 0.4) * 6, fn: () => Nest.fx.heart(h().x, h().y) },
        { img: 'happy', d: 0.9, sq: 2 },
      ];
    }
    if (kind === 'star') {
      return [
        { img: 'gift_awe', d: 0.95, sq: 1, fn: () => Nest.fx.sparkle(h().x, h().y, 3) },
        { img: 'happy', d: 0.85, sq: 1.5, fn: () => Nest.fx.heart(h().x, h().y) },
      ];
    }
    if (kind === 'sparkles') {
      return [
        { img: 'gift_awe', d: 0.85, fn: () => { Nest.fx.question(h().x, h().y); Nest.fx.sparkle(box.x + box.w / 2, box.y - 3, 3); } },
        { img: 'twitch', d: 0.24, sq: 1 },
        { img: 'gift_peek', d: 0.85, fn: () => Nest.fx.sparkle(box.x + box.w / 2, box.y - 4, 2) },
      ];
    }
    if (kind === 'ginger' || kind === 'candy') {
      return [
        { img: 'gift_yum', d: 0.85, sq: 1.5, fn: () => Nest.fx.heart(h().x, h().y) },
        { img: 'gift_peek', d: 0.35 },
        { img: 'gift_yum', d: 0.75, sq: 1 },
      ];
    }
    return [
      { img: 'twitch', d: 0.24, sq: 1 }, { img: 'gift_awe', d: 0.35 },
      { img: 'twitch', d: 0.24, sq: 1 },
      { img: 'happy', d: 0.85, sq: 1.5, fn: () => Nest.fx.heart(h().x, h().y) },
    ];
  }

  class Play {
    init() {
      this.playing = null;
      this.sniffing = false;
      this.openedGiftBox = -1;
      this.watchingGiftBox = -1;
      this.giftBurst = 0;
      this.giftBurstAt = 0;
      this.giftSeq = 0;
      this.giftCoolUntil = 0;
      this.toyCoolUntil = 0;
    }

    stop() {
      this.playing = null;
      this.sniffing = false;
      this.watchingGiftBox = -1;
      if (this.openedGiftBox >= 0) {
        const idx = this.openedGiftBox;
        this.openedGiftBox = -1;
        Nest.gifts.close(idx);
      }
    }

    watchOpenGift(boxIdx, box, kind) {
      this.face = box.x + box.w / 2 >= this.x ? 1 : -1;
      this.watchingGiftBox = boxIdx;
      Nest.gifts.keepOpen(3.4, boxIdx);
      this.play([
        { img: 'gift_peek', d: 0.35 },
        ...giftReaction(this, box, kind),
        { img: 'sit', d: 0.25 },
      ], () => { this.watchingGiftBox = -1; });
    }

    openGift() {
      const boxes = Nest.gifts.BOXES;
      const boxIdx = Nest.forced('giftBox', () => Math.floor(Math.random() * boxes.length));
      const box = boxes[boxIdx];
      this.goTo(clamp(box.x - 5, 76, 102), 77, this.guard(() => {
        const opened = Nest.gifts.current();
        if (opened && opened.boxIdx === boxIdx) return this.watchOpenGift(boxIdx, box, opened.kind);
        this.face = box.x + box.w / 2 >= this.x ? 1 : -1;
        const kind = Nest.pick(Nest.gifts.ITEMS, 'gift');
        this.play([
          { img: 'sit', d: 0.25 },
          { img: 'gift_open', d: 0.4, sq: 1.5, fn: () => {
            const live = Nest.gifts.current();
            if (live && live.boxIdx === boxIdx) return this.watchOpenGift(boxIdx, box, live.kind);
            this.openedGiftBox = boxIdx;
            this.watchingGiftBox = boxIdx;
            Nest.gifts.open(boxIdx, kind);
          } },
          { img: 'gift_peek', d: 0.5 },
          ...giftReaction(this, box, kind),
          { img: 'gift_open', d: 0.35, sq: 1.2, fn: () => { this.openedGiftBox = -1; this.watchingGiftBox = -1; Nest.gifts.close(boxIdx); } },
          { img: 'sit', d: 0.25 },
        ]);
      }));
    }

    giftOpened(boxIdx) {
      if (this.watchingGiftBox >= 0 && this.watchingGiftBox !== boxIdx) {
        this.openedGiftBox = -1;
        this.watchingGiftBox = -1;
        if (this.state === 'act') this.idle(0.3);
      }
      if (!this.free()) return;
      this.giftBurst = Nest.clock - this.giftBurstAt < 4 ? this.giftBurst + 1 : 1;
      this.giftBurstAt = Nest.clock;
      const seq = ++this.giftSeq, burst = this.giftBurst;
      Nest.after(0.45, () => {
        if (seq !== this.giftSeq || !this.free() || Nest.clock < this.giftCoolUntil) return;
        const cur = Nest.gifts.current();
        if (!cur || !Nest.roll(burst >= 2 ? 0.65 : 0.36, 'giftNotice')) return;
        this.giftCoolUntil = Nest.clock + Nest.rnd(16, 26);
        this.reactToGift(cur);
      }, this);
    }

    reactToGift(cur) {
      const { box, boxIdx, kind } = cur;
      const dist = Math.hypot(box.x + box.w / 2 - this.x, box.y + box.h - this.y);
      this.interrupt();
      if (dist > 36) return this.watchOpenGift(boxIdx, box, kind);
      Nest.gifts.keepOpen(4.2, boxIdx);
      this.goTo(clamp(box.x - 5, 76, 102), 77, this.guard(() => {
        if (!Nest.gifts.isOpen(boxIdx)) return this.idle(0.3);
        const live = Nest.gifts.current();
        this.watchOpenGift(boxIdx, box, live && live.boxIdx === boxIdx ? live.kind : kind);
      }));
    }

    giftClosed(boxIdx) {
      if (this.watchingGiftBox !== boxIdx && this.openedGiftBox !== boxIdx) return;
      this.openedGiftBox = -1;
      this.watchingGiftBox = -1;
      if (this.state === 'act') {
        this.interrupt();
        this.play([{ img: 'sit', d: 0.3 }]);
      }
    }

    toyPlayed(toy) {
      if (!this.free() || Nest.clock < this.toyCoolUntil) return;
      const c = toy.center(), dist = Math.hypot(c.x - this.x, c.y - this.y);
      if (dist > 40 || !Nest.roll(0.4, 'toyNotice')) return;
      this.toyCoolUntil = Nest.clock + Nest.rnd(14, 22);
      this.interrupt();
      if (dist > 22 && Nest.roll(0.5, 'toyChase')) {
        this.face = c.x >= this.x ? 1 : -1;
        return this.play([{ img: 'twitch', d: 0.24, sq: 1 }, { img: 'sit', d: 0.45 }]);
      }
      this.playToy(toy.id, 1);
    }

    playToy(toyId, totalRounds = 2) {
      const toy = Nest.toys.pick(toyId);
      if (!toy) return this.idle();
      const approach = (rounds) => {
        if (toy.state !== 'rest') { this.playing = null; return this.idle(); }
        this.playing = toy;
        const c = toy.center();
        const tx = c.x < 28 ? Math.max(12, c.x - 7)
          : c.x > 92 ? Math.min(108, c.x + 7)
          : clamp(c.x + (this.x < c.x ? -8 : 8), 12, 108);
        this.goTo(tx, clamp(toy.bottom(), 77, 84), this.guard(() => {
          if (toy.state !== 'rest') { this.playing = null; return this.idle(); }
          this.playing = toy;
          const cur = toy.center();
          const dir = cur.x < 28 ? 1 : cur.x > 92 ? -1 : (cur.x >= this.x ? 1 : -1);
          this.face = dir;
          const steps = [
            { img: 'bat0', d: 0.28, sq: 1 },
            { img: 'bat1', d: 0.3, sq: 2, fn: () => {
              const p = toy.center();
              if (toy.state !== 'rest' || Math.hypot(p.x - this.x, toy.bottom() - this.y) >= 20) return this.gone();
              Nest.toys.bat(toy, dir, false);
            } },
            { img: 'sit', d: toy.kind === 'wobble' ? 0.85 : 0.65 },
          ];
          if (rounds > 1) this.play(steps, this.guard(() => approach(rounds - 1)));
          else this.play([...steps, { img: 'happy', d: 0.7, sq: 1.5, fn: () => { this.playing = null; Nest.fx.heart(this.head().x, this.head().y); } }, { img: 'sit', d: 0.2 }]);
        }));
      };
      approach(totalRounds);
    }

    lostToy(toy) {
      if (this.playing !== toy || !['act', 'hop'].includes(this.state)) return;
      this.interrupt();
      this.gone();
    }

    kneadBed() {
      const b = SPOT.bed;
      this.goTo(b.x, b.y, this.guard(() => {
        this.face = 1;
        this.play([
          { img: 'sit', d: 0.25 },
          { img: 'knead0', d: 0.34, sq: 1.2 }, { img: 'knead1', d: 0.34, sq: 1.2 },
          { img: 'knead0', d: 0.34, sq: 1.2, fn: () => Nest.fx.sparkle(b.x + 2, b.y - 4, 2) },
          { img: 'knead1', d: 0.34, sq: 1.2 },
          { img: 'knead0', d: 0.34, sq: 1.2 }, { img: 'knead1', d: 0.34, sq: 1.2 },
          { img: 'happy', d: 0.7, sq: 1.5, fn: () => Nest.fx.heart(this.head().x, this.head().y) },
          { img: 'sit', d: 0.22 },
        ]);
      }), null, true);
    }

    chaseAmbient() {
      const n = Nest.ambient.chaseTarget();
      this.goTo(clamp(n.x - 8, 76, 104), 78, this.guard(() => {
        this.face = n.x >= this.x ? 1 : -1;
        const h = this.head();
        this.play([
          { img: 'stalk', d: 0.5, sq: 1.5, fn: () => Nest.fx.exclaim(h.x, h.y) },
          { img: 'pounce', d: 0.38, vx: this.face * 14, dy: (t) => Math.sin(Math.PI * t / 0.38) * 4 },
          { img: 'gift_peek', d: 0.5, sq: 2, fn: () => Nest.fx.dust(this.x, this.y, 3) },
          { img: 'twitch', d: 0.24, sq: 1, fn: () => Nest.fx.question(this.head().x, this.head().y) },
          { img: 'sit', d: 0.25 },
        ]);
      }));
    }

    sniffCocoa() {
      if (Nest.room.curt !== 'open') return this.peek();
      this.goTo(41, 78, this.guard(() => {
        if (Nest.room.curt !== 'open') return this.peek();
        this.face = -1;
        this.sniffing = true;
        const h = () => this.head();
        this.play([
          { img: 'sit', d: 0.22 },
          { img: 'sniff0', d: 0.6, sq: 1.2 },
          { img: 'sniff1', d: 0.7, sq: 1, fn: () => Nest.fx.tilde(h().x, h().y - 1) },
          { img: 'sniff0', d: 0.5, sq: 1 },
          { img: 'sniff1', d: 0.8, sq: 1.5, fn: () => Nest.fx.heart(h().x, h().y) },
          { img: 'sit', d: 0.25 },
        ], () => { this.sniffing = false; });
      }));
    }
  }

  Nest.Bunny.part(Play);
})();
