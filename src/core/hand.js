(() => {
  const { clamp } = Nest;
  const EDGE_ZONE = 12;
  const HOLD_SEC = 0.25, HOLD_MOVE = 2;
  const MAX_V = 260;
  const HOLD = { x0: 10, x1: 110, y0: 6, y1: 83 };

  Nest.onEdge = (ev) => ev.clientX < EDGE_ZONE || ev.clientY < EDGE_ZONE
    || ev.clientX > innerWidth - EDGE_ZONE || ev.clientY > innerHeight - EDGE_ZONE;

  const sources = [];
  const downHooks = [];
  const clickHooks = [];
  const hand = { x: 0, y: 0, holding: null, trail: [], press: null, pending: null };

  hand.addHandles = (...items) => { for (const h of items.flat()) sources.push(h); };
  hand.onDown = (fn) => { downHooks.push(fn); };
  hand.onClick = (fn) => { clickHooks.push(fn); };
  const allHandles = () => sources.flatMap((s) => (typeof s === 'function' ? s() : s));

  const clampHold = () => {
    const y1 = hand.holding && hand.holding.holdY1 != null ? hand.holding.holdY1 : HOLD.y1;
    hand.x = clamp(hand.x, HOLD.x0, HOLD.x1);
    hand.y = clamp(hand.y, HOLD.y0, y1);
  };

  function grab(who) {
    hand.pending = null;
    if (who.valid && !who.valid()) return;
    hand.holding = who;
    clampHold();
    hand.trail = [{ x: hand.x, y: hand.y, t: Nest.clock }];
    who.pickUp();
  }

  hand.down = (x, y) => {
    hand.x = x; hand.y = y;
    for (const fn of downHooks) if (fn(x, y)) return true;
    const dist = (h) => { const c = h.center(); return Math.hypot(c.x - x, c.y - y); };
    const who = allHandles().filter((h) => h.hit(x, y))
      .reduce((best, h) => (!best || dist(h) < dist(best) ? h : best), null);
    if (!who) { hand.press = { x, y }; return false; }
    hand.pending = { who, x, y, t: Nest.clock };
    return true;
  };

  hand.update = () => {
    const p = hand.pending;
    if (p && Nest.clock - p.t >= HOLD_SEC) grab(p.who);
  };

  hand.move = (x, y) => {
    hand.x = x; hand.y = y;
    const p = hand.pending;
    if (p && Math.hypot(x - p.x, y - p.y) >= HOLD_MOVE) grab(p.who);
    if (!hand.holding) return;
    clampHold();
    hand.trail.push({ x: hand.x, y: hand.y, t: Nest.clock });
    while (hand.trail.length > 2 && Nest.clock - hand.trail[0].t > 0.1) hand.trail.shift();
  };

  hand.up = () => {
    const p = hand.press;
    hand.press = null;
    if (p && Math.hypot(hand.x - p.x, hand.y - p.y) < 3) {
      for (const fn of clickHooks) if (fn(p.x, p.y)) break;
    }
    if (hand.pending) {
      const who = hand.pending.who;
      hand.pending = null;
      if (!who.valid || who.valid()) who.poke();
    }
    const who = hand.holding;
    if (!who) return;
    hand.holding = null;
    const a = hand.trail[0], dt = Math.max(0.016, Nest.clock - a.t);
    who.throwAt(hand.x, hand.y - 1, clamp((hand.x - a.x) / dt, -MAX_V, MAX_V), clamp((hand.y - a.y) / dt, -MAX_V, MAX_V));
  };

  hand.cancel = () => {
    hand.press = null;
    hand.pending = null;
    const who = hand.holding;
    if (!who) return;
    hand.holding = null;
    who.throwAt(hand.x, hand.y - 1, 0, 0);
  };

  const cvs = document.getElementById('room');
  const toCanvas = (ev) => {
    const r = cvs.getBoundingClientRect();
    return [(ev.clientX - r.left) * 120 / r.width, (ev.clientY - r.top) * 90 / r.height];
  };
  cvs.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0 || Nest.onEdge(ev)) return;
    hand.down(...toCanvas(ev));
    cvs.setPointerCapture(ev.pointerId);
  });
  cvs.addEventListener('pointermove', (ev) => hand.move(...toCanvas(ev)));
  cvs.addEventListener('pointerup', (ev) => { if (ev.button === 0) hand.up(); });
  cvs.addEventListener('pointercancel', () => hand.cancel());
  cvs.addEventListener('lostpointercapture', () => hand.cancel());
  window.addEventListener('blur', () => hand.cancel());

  Nest.hand = hand;
})();
