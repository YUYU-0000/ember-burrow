window.Nest = {};

(() => {
  const TIMES = ['deep', 'dawn', 'morning', 'day', 'dusk', 'night'];
  const POSES = ['sit', 'blink', 'happy', 'twitch', 'leap', 'leap_tuck', 'wash0', 'wash1', 'loaf', 'flop', 'flop_long', 'sleep',
    'fluff', 'fluff_blink', 'fluff_loaf', 'fluff_sleep', 'fluff_soft', 'fluff_soft_blink', 'fluff_soft_loaf', 'fluff_soft_sleep',
    'reach', 'chew0', 'chew1', 'fluff_chew0', 'fluff_chew1', 'drowsy', 'loaf_drowsy', 'stretch',
    'fluff_drowsy', 'fluff_loaf_drowsy', 'fluff_soft_drowsy', 'fluff_soft_loaf_drowsy', 'tuck_a', 'tuck_b', 'tuck_c', 'fluff_tuck',
    'gift_open', 'gift_peek', 'gift_startle', 'gift_awe', 'gift_yum',
    'bat0', 'bat1', 'knead0', 'knead1', 'stalk', 'pounce', 'sniff0', 'sniff1'];
  const HELD = ['kick0', 'kick1', 'stun', 'happy', 'shy', 'daze', 'fluff_stun', 'fluff_cozy'];
  const GLYPHS = ['z', 'heart', 'angry', 'exclaim', 'question', 'dots', 'star', 'tilde'];
  const files = [];
  const add = (dir, list) => { for (const name of list) files.push([name, `${dir}/${name}`]); };

  const roomNames = [];
  for (const t of TIMES) for (const l of ['on', 'off']) for (const c of ['open', 'closed']) for (const f of ['lit', 'out']) roomNames.push(`room_${t}_${l}_${c}_${f}`);
  for (let k = 0; k < 6; k++) roomNames.push(`fire_${k}`);
  roomNames.push('tree_star0', 'tree_star1');
  add('room', roomNames);

  const skyNames = ['sky_sun', 'sky_moon', 'sky_stars0', 'sky_stars1', 'sky_bars', 'sky_frost'];
  for (let s = 0; s < 11; s++) skyNames.push(`sky_bg${s}`, `sky_land${s}`);
  add('sky', skyNames);

  const BUNNY = [...POSES.map((p) => `bunny_${p}`), ...HELD.map((h) => `held_${h}`)];
  add('bunny', BUNNY.flatMap((b) => [b, `${b}_rim`]));

  add('fx', GLYPHS.map((g) => `glyph_${g}`));

  const itemNames = [
    'tin_closed', 'tin_open0', 'tin_open1', 'tin_open2', 'tin_open3', 'tin_lid',
    'milk0', 'milk1', 'milk2', 'milk_jug_shell', 'milk_jug_fill',
    'cookie', 'cookie_char', 'cookie_ember', 'cookie_ash',
    'gift_ginger', 'gift_bell', 'gift_candy', 'gift_star', 'gift_fish', 'gift_ghost', 'gift_sparkles',
    'toy_snowman0', 'toy_snowman1', 'toy_snowman2', 'toy_jingle0', 'toy_jingle1', 'toy_jingle2',
    'toy_carrot0', 'toy_carrot1', 'toy_carrot2',
  ];
  for (let b = 0; b < 4; b++) for (let k = 0; k < 3; k++) itemNames.push(`gift_lid${b}_${k}`);
  add('items', itemNames);

  const img = {};
  function load([name, rel]) {
    return new Promise((ok, bad) => {
      const im = new Image();
      im.onload = () => { img[name] = im; ok(); };
      im.onerror = () => bad(new Error(`找不到图片 ${rel}.png`));
      im.src = `assets/${rel}.png`;
    });
  }

  Nest.img = img;
  Nest.loadAll = () => Promise.all(files.map(load)).then(() => {
    for (const b of BUNNY) { img[b].rim = img[`${b}_rim`]; img[b].bunny = true; }
  });
})();
