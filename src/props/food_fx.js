(() => {
  const { clamp, easeOut, easeIO, rnd } = Nest;

  const burning = [];
  const flying = [];
  let tinRefill = null;
  let milkFill = null;

  const isTinBusy = () => !!tinRefill;
  const isMilkBusy = () => !!milkFill;
  const milkProgress = () => (milkFill && milkFill.t > 0.24 ? easeIO((milkFill.t - 0.24) / 0.78) : 0);

  function startTinRefill(tin, lid, onSave) {
    if (tin.cookies >= 3 || tinRefill || tin.state !== 'rest') return false;
    const B = Nest.room.BOUNDS;
    if (!tin.open || lid.state === 'held') {
      const reopen = tin.open;
      tin.open = false;
      tin.cookies = 3;
      tinRefill = { phase: 'shake', t: 0, reopen, skipLid: lid.state === 'held' };
      onSave();
      return true;
    }
    const rightX = tin.x + tin.w <= B.wallR - lid.w ? tin.x + tin.w : tin.x - lid.w;
    const lidTx = clamp(rightX, B.wallL, B.wallR - lid.w);
    const lidCx = lidTx + lid.w / 2;
    const onPad = lidCx >= B.pad.x0 && lidCx <= B.pad.x1 && Math.abs(tin.bottom() - B.pad.top) <= 1;
    const lidFloor = onPad ? B.pad.top : Math.max(tin.bottom(), Nest.prop.floorMinAt(lidCx));
    Nest.prop.still(lid);
    lid.state = 'refill';
    lid.vx = lid.vy = 0;
    tinRefill = {
      phase: 'close', t: 0, reopen: true,
      lidSx: lid.x, lidSy: lid.y,
      lidTx,
      lidTy: clamp(lidFloor - lid.h, B.pad.top - lid.h, B.floorMax - lid.h),
    };
    return true;
  }

  function cancelTin(tin, lid, onSave) {
    if (!tinRefill) return;
    tin.ox = 0;
    tin.cookies = 3;
    if (lid.state === 'refill') {
      if (tin.open) {
        lid.onTin = false;
        lid.floorY = Nest.prop.drop(lid, 0, 0);
      } else {
        lid.onTin = true;
        lid.state = 'rest';
      }
    }
    tinRefill = null;
    onSave();
  }

  function startMilkRefill(milk, delay = 0) {
    if (milk.level >= 2 || milkFill || milk.state !== 'rest') return;
    milkFill = { t: -delay, fromLevel: milk.level };
  }

  function cancelMilk(milk, onSave) {
    if (!milkFill) return;
    milk.level = 2;
    milkFill = null;
    onSave();
  }

  function burnCookie(x, y) {
    burning.push({
      x, y, sx: x, sy: y,
      tx: clamp(x, 58, 66), ty: rnd(54, 56),
      t: 0, dur: 0.92, sparkT: 0.08, smokeT: 0.14,
    });
    Nest.room.stoke(0.95, 4);
  }

  function flyToMouth(x, y, targetFn) {
    flying.push({ x, y, sx: x, sy: y, t: 0, dur: 0.16, targetFn });
  }

  function update(dt, tin, lid, milk, onSave) {
    if (tinRefill) {
      tinRefill.t += dt;
      if (tinRefill.phase === 'close') {
        const p = Math.min(1, tinRefill.t / 0.28), e = easeOut(p);
        lid.x = tinRefill.lidSx + (tin.x + 3 - tinRefill.lidSx) * e;
        lid.y = tinRefill.lidSy + (tin.y - 1 - tinRefill.lidSy) * e - Math.sin(p * Math.PI) * 2;
        if (p >= 1) {
          tin.open = false;
          tin.cookies = 3;
          lid.onTin = true;
          lid.state = 'rest';
          tinRefill.phase = 'shake';
          tinRefill.t = 0;
          onSave();
        }
      } else if (tinRefill.phase === 'shake') {
        const p = Math.min(1, tinRefill.t / 0.48);
        tin.ox = Math.sin(p * Math.PI * 4) * (1 - p) * 1.2;
        if (p >= 1) {
          tin.ox = 0;
          if (!tinRefill.reopen || tinRefill.skipLid) {
            tin.open = !!tinRefill.reopen;
            tinRefill = null;
          } else {
            tin.open = true;
            lid.onTin = false;
            lid.state = 'refill';
            lid.x = tin.x + 4;
            lid.y = tin.y - 1;
            tinRefill.phase = 'open';
            tinRefill.t = 0;
            for (let k = 0; k < 3; k++) {
              Nest.after(k * 0.14, () => Nest.fx.add({
                x: tin.x + 2 + k * 2, y: tin.y - 1, vy: -3.8, sway: 0.08, life: 0.9, fadeIn: 0.2,
                color: '#FFF6E8', lit: true,
              }));
            }
          }
          onSave();
        }
      } else if (tinRefill.phase === 'open') {
        const p = Math.min(1, tinRefill.t / 0.34), e = easeOut(p);
        lid.x = tin.x + 4 + (tinRefill.lidTx - (tin.x + 4)) * e;
        lid.y = tin.y - 1 + (tinRefill.lidTy - (tin.y - 1)) * p - Math.sin(p * Math.PI) * 3;
        if (p >= 1) {
          lid.x = tinRefill.lidTx;
          lid.y = tinRefill.lidTy;
          lid.state = 'rest';
          tinRefill = null;
          onSave();
        }
      }
    }

    if (milkFill) {
      milkFill.t += dt;
      if (milkFill.t >= 1.48) {
        milk.level = 2;
        milkFill = null;
        onSave();
      }
    }

    for (let i = burning.length - 1; i >= 0; i--) {
      const b = burning[i];
      b.t += dt;
      const e = easeOut(b.t / 0.14);
      b.x = b.sx + (b.tx - b.sx) * e;
      b.y = b.sy + (b.ty - b.sy) * e;
      const p = b.t / b.dur;
      if (Nest.room.lit && p < 0.62 && (b.sparkT -= dt) <= 0) {
        b.sparkT = rnd(0.1, 0.18);
        Nest.fx.spark(false, b.x + rnd(-1.5, 1.5), b.y - 1);
      }
      if (p > 0.12 && p < 0.85 && (b.smokeT -= dt) <= 0) {
        b.smokeT = rnd(0.16, 0.26);
        Nest.fx.smoke(b.x + rnd(-1, 1), b.y - 2);
      }
      if (b.t >= b.dur) burning.splice(i, 1);
    }

    for (let i = flying.length - 1; i >= 0; i--) {
      const f = flying[i];
      f.t += dt;
      const p = Math.min(1, f.t / f.dur), e = easeOut(p);
      const tgt = f.targetFn();
      f.x = f.sx + (tgt.x - f.sx) * e;
      f.y = f.sy + (tgt.y - f.sy) * e;
      if (p >= 1) {
        Nest.fx.crumb(tgt.x, tgt.y + 1, tgt.y + 6);
        flying.splice(i, 1);
      }
    }
  }

  function drawBurning(ctx) {
    if (!burning.length) return;
    const fireK = Nest.room.litK;
    for (const b of burning) {
      const p = Math.min(1, b.t / b.dur);
      const glowA = Math.sin(p * Math.PI) * 0.24 * fireK;
      if (glowA > 0.01) {
        ctx.save();
        ctx.globalCompositeOperation = 'lighter';
        const g = ctx.createRadialGradient(b.x, b.y, 0.5, b.x, b.y, 7);
        g.addColorStop(0, `rgba(255,180,85,${glowA})`);
        g.addColorStop(1, 'rgba(255,120,40,0)');
        ctx.fillStyle = g;
        ctx.fillRect(Math.round(b.x) - 7, Math.round(b.y) - 7, 15, 15);
        ctx.restore();
      }
      const alpha = p > 0.58 ? Math.max(0, 1 - (p - 0.58) / 0.42) : 1;
      const x0 = Math.round(b.x) - 1, y0 = Math.round(b.y) - 1;
      ctx.globalAlpha = alpha;
      if (p < 0.3) {
        ctx.drawImage(Nest.img.cookie, x0, y0);
        ctx.globalAlpha = alpha * (p / 0.3);
        ctx.drawImage(Nest.img.cookie_char, x0, y0);
      } else if (p < 0.62) {
        ctx.drawImage(Nest.img.cookie_char, x0, y0);
        const emberK = Math.sin(((p - 0.3) / 0.32) * Math.PI * 0.5) * fireK;
        if (emberK > 0.01) {
          ctx.globalAlpha = alpha * emberK;
          ctx.drawImage(Nest.img.cookie_ember, x0, y0);
        }
      } else {
        ctx.drawImage(Nest.img.cookie_char, x0, y0);
        if (fireK > 0.01) {
          ctx.globalAlpha = alpha * fireK;
          ctx.drawImage(Nest.img.cookie_ember, x0, y0);
        }
        ctx.globalAlpha = alpha * ((p - 0.62) / 0.38);
        ctx.drawImage(Nest.img.cookie_ash, x0, y0);
      }
      ctx.globalAlpha = 1;
    }
  }

  function drawMilk(ctx, milk) {
    if (!milkFill) { Nest.prop.drawSprite(ctx, Nest.img[`milk${milk.level}`], milk); return; }
    const x = Math.round(milk.x + milk.ox), y = Math.round(milk.y + milk.oy);
    Nest.light.draw(ctx, Nest.img.milk0, x, y);
    const startTop = milkFill.fromLevel === 1 ? 3 : 6;
    const topF = startTop + (1 - startTop) * milkProgress();
    if (topF >= 5.98) return;
    const topY = Math.ceil(topF), frac = topY - topF;
    const full = Nest.light.lit(Nest.img.milk2, x + 2, y + 3);
    if (frac > 0.02 && topY - 1 >= 1 && topY - 1 < 6) {
      ctx.globalAlpha = frac;
      ctx.drawImage(full, 1, 1, 2, 1, x + 1, y + topY - 1, 2, 1);
      ctx.globalAlpha = 1;
    }
    if (topY < 6) {
      const sy = Math.max(1, topY);
      ctx.drawImage(full, 1, sy, 2, 6 - sy, x + 1, y + sy, 2, 6 - sy);
    }
  }

  function drawJug(ctx, milk) {
    if (!milkFill || milkFill.t < 0 || milkFill.t > 1.48) return;
    const lt = milkFill.t, fill = milkProgress();
    const pa = easeOut(lt / 0.22) * easeOut((1.48 - lt) / 0.30);
    if (pa <= 0.01) return;

    const mx = Math.round(milk.x + milk.ox), my = Math.round(milk.y + milk.oy);
    const flip = mx + 9 > 116;
    const jx = flip ? mx - 5 : mx + 2;
    const jy = my - 7;
    const sx = flip ? mx + 2 : mx + 1;

    if (lt >= 0.18 && lt <= 1.04) {
      const sIn = Math.min(1, (lt - 0.18) / 0.12);
      const sOut = Math.max(0, 1 - Math.max(0, lt - 0.92) / 0.12);
      const startTop = milkFill.fromLevel === 1 ? 3 : 6;
      const surfY = my + Math.round(startTop + (1 - startTop) * fill);
      const y0 = jy + 3, y1 = Math.min(surfY, y0 + Math.round(sIn * 8));
      ctx.globalAlpha = 0.92 * sOut;
      ctx.fillStyle = Nest.light.tint('#FFFFFF', mx + 2, jy + 3);
      ctx.fillRect(sx, y0, 1, Math.max(0, y1 - y0 + 1));
    }

    ctx.save();
    if (flip) { ctx.translate(jx + 7, jy); ctx.scale(-1, 1); }
    else ctx.translate(jx, jy);

    ctx.globalAlpha = pa;
    ctx.drawImage(Nest.light.lit(Nest.img.milk_jug_shell, jx + 3, jy + 3), 0, 0);

    const remain = 1 - fill;
    if (remain > 0.005) {
      const fillIm = Nest.light.lit(Nest.img.milk_jug_fill, jx + 3, jy + 3);
      const topF = 5 - 4 * remain;
      const topY = Math.ceil(topF), frac = topY - topF;
      if (frac > 0.02 && topY - 1 >= 1 && topY - 1 < 5) {
        ctx.globalAlpha = pa * frac;
        ctx.drawImage(fillIm, 0, topY - 1, 7, 1, 0, topY - 1, 7, 1);
      }
      if (topY < 5) {
        const sy = Math.max(1, topY);
        ctx.globalAlpha = pa;
        ctx.drawImage(fillIm, 0, sy, 7, 5 - sy, 0, sy, 7, 5 - sy);
      }
    }
    ctx.restore();
    ctx.globalAlpha = 1;
  }

  function drawOverlay(ctx, milk) {
    drawJug(ctx, milk);
    for (const f of flying) Nest.light.draw(ctx, Nest.img.cookie, Math.round(f.x) - 1, Math.round(f.y) - 1);
  }

  Nest.foodFx = {
    isTinBusy, isMilkBusy,
    startTinRefill, cancelTin, startMilkRefill, cancelMilk,
    burnCookie, flyToMouth, update, drawBurning, drawMilk, drawOverlay,
  };
})();
