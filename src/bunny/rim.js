(() => {
  const tinted = new Map();
  function tint(im, color) {
    const key = `${im.src}|${color}`;
    let cv = tinted.get(key);
    if (cv) return cv;
    cv = document.createElement('canvas');
    cv.width = im.width; cv.height = im.height;
    const c = cv.getContext('2d');
    c.drawImage(im, 0, 0);
    c.globalCompositeOperation = 'source-in';
    c.fillStyle = color;
    c.fillRect(0, 0, im.width, im.height);
    tinted.set(key, cv);
    return cv;
  }

  class Rim {
    init() { this.rimK = 0; this.rimColor = null; }
    tick(dt) {
      const at = this.state === 'held' ? { x: Nest.hand.x, y: Nest.hand.y + 7 } : { x: this.x, y: this.y - 6 };
      const { k, color } = Nest.light.rimAt(at.x, at.y);
      if (k > 0.02) this.rimColor = color;
      this.rimK += (k - this.rimK) * Math.min(1, dt * 1.5);
    }
    sprite(ctx, im, ...args) {
      this.blit(ctx, im, ...args);
      if (this.rimK < 0.02 || !im.rim || !this.rimColor) return;
      ctx.globalAlpha = this.rimK;
      this.blit(ctx, tint(im.rim, this.rimColor), ...args);
      ctx.globalAlpha = 1;
    }
  }

  Nest.Bunny.part(Rim);
})();
