/* The planet scene behind the page: Earth, Moon, Sun and stars, drawn with one
   WebGL2 shader. Every section names a scene in data-scene, and scrolling moves
   smoothly from one scene to the next. */
(() => {
  const canvas = document.querySelector("[data-space]");
  if (!canvas) return;
  const still = window.matchMedia("(prefers-reduced-motion: reduce)");
  let working = true;

  // When the planet does not move with the page, fade it back behind the text
  const dim = () => {
    const fixed = still.matches || !working;
    canvas.style.opacity = fixed && window.scrollY > window.innerHeight * 0.35 ? 0.15 : 1;
  };
  window.addEventListener("scroll", dim, { passive: true });
  dim();

  const giveUp = () => {
    working = false;
    document.documentElement.classList.add("no-webgl");
    dim();
  };
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false });
  if (!gl) return giveUp();

  const VERTEX = `#version 300 es
  void main() {
    vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
    gl_Position = vec4(p * 2.0 - 1.0, 0.0, 1.0);
  }`;

  const FRAGMENT = `#version 300 es
  precision highp float;
  uniform vec2 uSize;      // canvas size, pixels
  uniform vec3 uEarth;     // centre x, centre y, radius (pixels, y up)
  uniform vec3 uView;      // longitude, latitude facing us, and roll (radians)
  uniform vec3 uLight;     // direction towards the Sun
  uniform vec3 uMoon;      // centre x, centre y, radius
  uniform vec4 uSun;       // centre x, centre y, radius, brightness
  uniform float uDrift;    // slow cloud movement
  uniform float uReady;    // fades the scene in once the images have loaded
  uniform float uPixel;    // canvas pixels per CSS pixel
  uniform sampler2D uDay, uNight, uCloud, uMoonMap;
  out vec4 color;
  const float PI = 3.14159265;

  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }

  float stars(vec2 p, float cell) {
    vec2 id = floor(p / cell);
    vec2 at = (vec2(hash(id), hash(id + 7.0)) * 0.8 + 0.1) * cell;
    float size = 0.5 + 0.7 * hash(id + 3.0);
    return step(0.72, hash(id + 11.0)) * smoothstep(size + 0.6, size - 0.4, length(p - id * cell - at)) * (0.25 + 0.6 * hash(id + 5.0));
  }

  // textureLod avoids a visible seam where the map's two edges meet
  vec3 map(sampler2D t, vec2 uv, float radius) {
    float texels = float(textureSize(t, 0).x) / (2.0 * PI * radius);
    return textureLod(t, uv, max(0.0, log2(texels))).rgb;
  }

  vec2 toMap(vec3 n) { return vec2(atan(n.x, n.z) / (2.0 * PI) + 0.5, 0.5 - asin(clamp(n.y, -1.0, 1.0)) / PI); }

  void main() {
    vec2 p = gl_FragCoord.xy;
    vec3 c = mix(vec3(0.014, 0.028, 0.07), vec3(0.045, 0.095, 0.21), pow(p.y / uSize.y, 2.2));
    c += stars(p / uPixel, 74.0) * vec3(0.75, 0.86, 1.0);

    float sd = length(p - uSun.xy) / uSun.z;
    c += uSun.w * (vec3(1.0, 0.93, 0.78) * smoothstep(1.03, 0.97, sd)
      + vec3(1.0, 0.62, 0.25) * (0.5 * exp(-max(sd - 1.0, 0.0) * 1.6) + 0.12 / (1.0 + sd * sd * 0.12)));

    vec2 mq = (p - uMoon.xy) / uMoon.z;
    float md = length(mq);
    if (md < 1.0) {
      vec3 n = vec3(mq, sqrt(1.0 - md * md));
      float light = max(0.0, dot(n, normalize(vec3(0.75, 0.45, 0.5))));
      vec3 moon = map(uMoonMap, toMap(n), uMoon.z) * vec3(1.1, 1.12, 1.15) * light * 1.5 + 0.012;
      c = mix(c, moon, smoothstep(1.0, 1.0 - 1.5 / uMoon.z, md));
    }

    vec2 q = (p - uEarth.xy) / uEarth.z;
    float d = length(q);
    vec3 rim = vec3(0.10, 0.42, 1.0);
    float outside = max(d - 1.0, 0.0);
    float facing = smoothstep(-0.45, 0.5, dot(normalize(vec3(q, 0.0001)), uLight));
    c += rim * facing * (0.75 * exp(-outside * 55.0) + 0.16 * exp(-outside * 9.0));
    if (d < 1.0) {
      vec3 n = vec3(q, sqrt(1.0 - d * d));
      float cr = cos(uView.z), sr = sin(uView.z), cl = cos(uView.y), sl = sin(uView.y);
      vec3 w = vec3(cr * n.x + sr * n.y, cr * n.y - sr * n.x, n.z);
      w = vec3(w.x, cl * w.y + sl * w.z, cl * w.z - sl * w.y);
      float detail = uEarth.z * max(n.z, 0.06); // softer near the edge, where the map is squeezed
      vec2 uv = toMap(w) + vec2(uView.x / (2.0 * PI), 0.0);

      float sunlit = dot(n, uLight);
      float day = smoothstep(-0.12, 0.35, sunlit);
      vec3 ground = map(uDay, uv, detail);
      ground = mix(vec3(dot(ground, vec3(0.3, 0.6, 0.1))), ground, 0.75) * vec3(0.85, 1.0, 1.25);
      float cloud = smoothstep(0.12, 0.95, map(uCloud, uv + vec2(uDrift, 0.0), detail).r);
      float shade = map(uCloud, uv + vec2(uDrift + 0.0015, -0.0015), detail).r;
      vec3 lit = mix(ground * 1.5 * (1.0 - 0.4 * shade), vec3(0.72, 0.83, 1.0), cloud * 0.8);
      lit *= 0.08 + 1.05 * max(sunlit, 0.0);
      float water = smoothstep(0.02, 0.12, ground.b - ground.r);
      lit += vec3(0.7, 0.85, 1.0) * water * 0.22 * pow(max(0.0, dot(reflect(-uLight, n), vec3(0, 0, 1))), 18.0);

      vec3 glow = map(uNight, uv, detail);
      float city = smoothstep(0.1, 0.36, min(glow.r, glow.g * 1.15));
      vec3 dark = ground * vec3(0.035, 0.06, 0.13) + vec3(0.004, 0.01, 0.028);
      dark += vec3(1.0, 0.66, 0.28) * city * 1.9 * (1.0 - 0.5 * cloud);
      vec3 earth = mix(dark, lit, day);

      float edge = pow(1.0 - n.z, 2.6);
      earth += rim * edge * (0.10 + 1.25 * smoothstep(-0.35, 0.5, sunlit));
      c = mix(c, earth, smoothstep(1.0, 1.0 - 1.5 / uEarth.z, d));
    }
    c = mix(vec3(0.02, 0.04, 0.095), c, uReady);
    color = vec4(c + (hash(p) - 0.5) / 255.0, 1.0);
  }`;

  const compile = (type, source) => {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    return shader;
  };
  const program = gl.createProgram();
  gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return giveUp();
  gl.useProgram(program);
  gl.bindVertexArray(gl.createVertexArray());
  const at = (name) => gl.getUniformLocation(program, name);
  const U = Object.fromEntries(
    ["uSize", "uEarth", "uView", "uLight", "uMoon", "uSun", "uDrift", "uReady", "uPixel", "uDay", "uNight", "uCloud", "uMoonMap"].map((n) => [n, at(n)])
  );

  const loadTexture = async (unit, uniform, url) => {
    const image = new Image();
    image.src = url;
    await image.decode();
    gl.activeTexture(gl.TEXTURE0 + unit);
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, image);
    gl.generateMipmap(gl.TEXTURE_2D);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.uniform1i(U[uniform], unit);
  };

  /* Scenes. x, y and sizes are in CSS pixels from the top left.
     lon/lat: the place on Earth facing us. light: where sunlight comes from. */
  const scene = (name, w, h) => {
    const tall = h > w * 1.05;
    const far = { mx: -0.2 * w, my: 0.4 * h, mr: 20, sx: 1.3 * w, sy: 0.4 * h, sr: 24, si: 0 };
    const big = Math.max(0.36 * w, 0.42 * h);
    switch (name) {
      case "right": {
        const r = tall ? 0.33 * w : Math.min(0.21 * w, 0.36 * h);
        return { ...far, x: tall ? 0.5 * w : 0.73 * w, y: tall ? 0.29 * h : 0.52 * h, r, lon: 45, lat: 14, roll: -20, lx: -0.62, ly: 0.5, lz: 0.6, mx: tall ? 0.9 * w : 0.94 * w, my: tall ? 0.16 * h : 0.24 * h, mr: 0.055 * r + 8 };
      }
      case "surface": {
        const r = tall ? 0.8 * h : Math.max(0.85 * w, 1.05 * h);
        return { ...far, x: 0.5 * w, y: (tall ? 0.36 : 0.5) * h, r, lon: 82, lat: 22, roll: 0, lx: -0.86, ly: 0.5, lz: -0.12 };
      }
      case "horizon": {
        const r = Math.max(0.75 * w, 0.6 * h);
        // On phones the list scrolls over the planet, so only its rim is lit there
        return { ...far, x: 0.5 * w, y: (tall ? 0.84 : 0.76) * h + r, r, lon: 20, lat: -15, roll: 12, lx: -0.55, ly: 0.75, lz: tall ? -0.75 : 0.35 };
      }
      case "left": {
        const r = tall ? 0.33 * w : Math.min(0.23 * w, 0.4 * h);
        return { ...far, x: tall ? 0.5 * w : 0.25 * w, y: tall ? 0.29 * h : 0.52 * h, r, lon: 100, lat: 10, roll: 18, lx: 0.7, ly: 0.45, lz: 0.5 };
      }
      case "sunrise": {
        const r = Math.max(0.8 * w, 0.6 * h);
        const top = 0.83 * h;
        return { ...far, x: 0.5 * w, y: top + r, r, lon: 80, lat: -25, roll: 0, lx: 0, ly: 0.8, lz: -0.6, sx: 0.5 * w, sy: top + 2, sr: 0.035 * h, si: 1 };
      }
      default: // "rise"
        return { ...far, x: 0.5 * w, y: 0.68 * h + big, r: big, lon: 70, lat: -28, roll: 8, lx: 0.12, ly: 0.72, lz: 0.68, mx: 0.01 * w, my: 0.57 * h, mr: Math.max(26, 0.04 * w), sx: 1.0 * w, sy: 0.57 * h, sr: Math.max(16, 0.022 * w), si: 0.85 };
    }
  };

  const sections = [...document.querySelectorAll("[data-scene]")];
  let stops = [];
  let width = 0;
  let height = 0;
  let quality = Math.min(window.devicePixelRatio || 1, 1.5);

  const resize = () => {
    canvas.width = Math.round(width * quality);
    canvas.height = Math.round(height * quality);
    gl.viewport(0, 0, canvas.width, canvas.height);
  };
  const measure = () => {
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    resize();
    stops = sections.map((el) => ({
      at: Math.max(0, el.offsetTop + el.offsetHeight / 2 - window.innerHeight / 2),
      half: Math.max(0, (el.offsetHeight - window.innerHeight) / 2),
      state: scene(el.dataset.scene, width, height),
    }));
  };

  // Each scene holds while its section fills the screen, then eases into the next.
  const target = () => {
    if (still.matches) return stops[0].state;
    const y = window.scrollY;
    for (let i = 0; i < stops.length - 1; i++) {
      const from = stops[i].at + stops[i].half;
      const to = stops[i + 1].at - stops[i + 1].half;
      if (y <= from) return stops[i].state;
      if (y < to) {
        const t = (y - from) / (to - from);
        const e = t * t * (3 - 2 * t);
        const a = stops[i].state;
        const b = stops[i + 1].state;
        return Object.fromEntries(Object.keys(a).map((k) => [k, a[k] + (b[k] - a[k]) * e]));
      }
    }
    return stops[stops.length - 1].state;
  };

  let now = null;
  let last = 0;
  let ready = 0;
  let spin = 0;
  let slow = 0;
  let running = false;
  const RAD = Math.PI / 180;

  const draw = () => {
    const k = canvas.width / width;
    // Past the last scene, the sky scrolls up with the page to make room for the footer
    const lift = still.matches ? 0 : Math.max(0, window.scrollY - stops[stops.length - 1].at);
    const flip = (y) => (height - y + lift) * k;
    const s = now;
    const length = Math.hypot(s.lx, s.ly, s.lz) || 1;
    gl.uniform2f(U.uSize, canvas.width, canvas.height);
    gl.uniform3f(U.uEarth, s.x * k, flip(s.y), s.r * k);
    gl.uniform3f(U.uView, (s.lon - spin) * RAD, s.lat * RAD, s.roll * RAD);
    gl.uniform3f(U.uLight, s.lx / length, s.ly / length, s.lz / length);
    gl.uniform3f(U.uMoon, s.mx * k, flip(s.my), s.mr * k);
    gl.uniform4f(U.uSun, s.sx * k, flip(s.sy), s.sr * k, s.si);
    gl.uniform1f(U.uDrift, spin * 0.0006);
    gl.uniform1f(U.uReady, ready);
    gl.uniform1f(U.uPixel, k);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  };

  const frame = (time) => {
    if (!running) return;
    const gap = time - last;
    const dt = Math.min(gap, 100) / 1000;
    last = time;
    const goal = target();
    const follow = still.matches ? 1 : 1 - Math.exp(-dt * 6);
    for (const key in goal) now[key] += (goal[key] - now[key]) * follow;
    ready = still.matches ? 1 : Math.min(1, ready + dt / 1.2);
    // A gentle sway instead of a full turn, so each scene keeps its chosen view
    if (!still.matches) spin = 9 * Math.sin(time / 26000);

    // On slower devices, draw fewer pixels rather than drop frames
    slow = gap > 30 && gap < 400 ? slow + 1 : Math.max(0, slow - 1);
    if (slow > 25 && quality > 0.6) {
      quality = Math.max(0.6, quality * 0.8);
      slow = 0;
      resize();
    }
    draw();
    if (still.matches) running = false;
    else requestAnimationFrame(frame);
  };
  const start = () => {
    if (running || !now || document.hidden) return;
    running = true;
    last = performance.now();
    requestAnimationFrame(frame);
  };

  const size = window.innerWidth * (window.devicePixelRatio || 1) > 1200 ? "" : "-small";
  Promise.all([
    loadTexture(0, "uDay", `assets/earth-day${size}.webp`),
    loadTexture(1, "uNight", `assets/earth-night${size}.webp`),
    loadTexture(2, "uCloud", "assets/earth-clouds.webp"),
    loadTexture(3, "uMoonMap", "assets/moon.webp"),
  ]).then(() => {
    measure();
    now = { ...target() };
    new ResizeObserver(() => {
      measure();
      start();
    }).observe(document.body);
    window.addEventListener("resize", () => {
      measure();
      start();
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) running = false;
      else start();
    });
    still.addEventListener("change", () => {
      dim();
      start();
    });
    start();
  }, giveUp);

  canvas.addEventListener("webglcontextlost", () => {
    running = false;
    now = null;
    giveUp();
  });
})();
