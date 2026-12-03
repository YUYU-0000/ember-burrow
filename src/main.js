(() => {
  const params = new URLSearchParams(location.search);
  Nest.minutes = () => {
    if (!params.has('hour')) { const d = new Date(); return d.getHours() * 60 + d.getMinutes() + d.getSeconds() / 60; }
    return (+params.get('hour') * 60 + Nest.clock * (+params.get('warp') || 0)) % 1440;
  };
  Nest.clock = 0;

  const bunny = Nest.bunny = new Nest.Bunny();
  Nest.hand.onDown((x, y) => Nest.food.release(x, y));
  Nest.hand.addHandles(bunny, Nest.food.handles, () => Nest.food.cookieHandles(), Nest.toys.handles);
  Nest.hand.onClick((x, y) => Nest.gifts.click(x, y));
  Nest.hand.onClick((x, y) => Nest.room.click(x, y));
  Nest.food.feedAt = (x, y) => bunny.takeCookie(x, y);

  Nest.on('meteor', () => bunny.meteor());
  Nest.on('fire', (lit) => { bunny.fireChanged(lit); if (lit) bunny.lightChanged(1); });
  Nest.on('tree', (on) => { bunny.treeChanged(); if (on) bunny.lightChanged(0.4); });
  Nest.on('curtain', (curt) => { bunny.curtainChanged(curt); if (curt === 'open' && Nest.room.daylight()) bunny.lightChanged(0.7); });
  Nest.on('thud', (x) => bunny.heardThud(x));
  Nest.on('cookieLanded', (c) => bunny.cookieDropped(c));
  Nest.on('milkPlaced', (milk) => bunny.milkPlaced(milk));
  Nest.on('foodTaken', (it) => bunny.lostFood(it));
  Nest.on('toyTaken', (t) => bunny.lostToy(t));
  Nest.on('toyPlayed', (t) => bunny.toyPlayed(t));
  Nest.on('giftOpened', (i, kind) => bunny.giftOpened(i, kind));
  Nest.on('giftClosed', (i) => bunny.giftClosed(i));

  const ctx = document.getElementById('room').getContext('2d');
  ctx.imageSmoothingEnabled = false;

  function update(dt) {
    Nest.clock += dt;
    Nest.hand.update();
    Nest.room.update(dt);
    Nest.ambient.update(dt);
    Nest.bunny.update(dt);
    Nest.food.update(dt);
    Nest.toys.update(dt);
    Nest.gifts.update(dt);
    Nest.runTimers();
    Nest.fx.update(dt);
    Nest.log.watch(dt);
  }

  function render() {
    Nest.room.draw(ctx);
    Nest.food.drawBurning(ctx);
    Nest.ambient.drawWindow(ctx);
    Nest.gifts.draw(ctx);
    const by = bunny.state === 'held' ? 1000 : bunny.state === 'fall' ? 998 : bunny.y;
    const drawables = [
      ...Nest.food.drawables(),
      ...Nest.toys.drawables(),
      { y: by, draw: (c) => bunny.draw(c) },
    ];
    drawables.sort((a, b) => a.y - b.y);
    for (const d of drawables) d.draw(ctx);
    Nest.food.drawCarry(ctx);
    Nest.fx.draw(ctx);
    Nest.room.drawGlow(ctx);
  }

  Nest.loadAll().then(() => {
    if (params.has('preview')) {
      window.__step = (dt) => { update(dt); render(); };
      window.__ready = true;
      return;
    }
    update(0);
    render();
    if (window.desk) window.desk.ready();
    let last = performance.now();
    requestAnimationFrame(function frame(now) {
      try {
        update(Math.min(0.1, (now - last) / 1000));
        render();
      } catch (e) {
        Nest.log.error(e);
      }
      last = now;
      requestAnimationFrame(frame);
    });
  });
})();
