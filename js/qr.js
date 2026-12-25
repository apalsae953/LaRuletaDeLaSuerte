// Código QR mínimo: modo byte, corrección L, versiones 1 a 5 (hasta 106 caracteres).
(function (raiz) {
  const RDS = (raiz.RDS = raiz.RDS || {});
  const VERSIONES = [null, [19, 7], [34, 10], [55, 15], [80, 20], [108, 26]]; // [datos, corrección]
  const EXP = []; const LOG = [];
  for (let i = 0, x = 1; i < 255; i++) { EXP[i] = x; LOG[x] = i; x <<= 1; if (x & 256) x ^= 0x11d; }
  const por = (a, b) => (a && b ? EXP[(LOG[a] + LOG[b]) % 255] : 0);

  // Reed-Solomon: resto de dividir los datos entre el polinomio generador.
  function correccion(datos, n) {
    let g = [1];
    for (let i = 0; i < n; i++) { const s = new Array(g.length + 1).fill(0); g.forEach((c, k) => { s[k] ^= c; s[k + 1] ^= por(c, EXP[i]); }); g = s; }
    const r = [...datos, ...new Array(n).fill(0)];
    for (let i = 0; i < datos.length; i++) { const c = r[i]; if (c) g.forEach((x, k) => { r[i + k] ^= por(x, c); }); }
    return r.slice(datos.length);
  }
  const MASCARAS = [
    (f, c) => (f + c) % 2 === 0, (f) => f % 2 === 0, (f, c) => c % 3 === 0, (f, c) => (f + c) % 3 === 0,
    (f, c) => (Math.floor(f / 2) + Math.floor(c / 3)) % 2 === 0, (f, c) => ((f * c) % 2) + ((f * c) % 3) === 0,
    (f, c) => (((f * c) % 2) + ((f * c) % 3)) % 2 === 0, (f, c) => (((f + c) % 2) + ((f * c) % 3)) % 2 === 0,
  ];
  function castigo(m) {
    const n = m.length; let p = 0; let negros = 0;
    for (const t of [m, m[0].map((_, c) => m.map((f) => f[c]))]) {
      for (const fila of t) {
        for (let i = 0, k = 1; i < n; i++, k++) if (i === n - 1 || fila[i + 1] !== fila[i]) { if (k >= 5) p += k - 2; k = 0; }
        const s = fila.map(Number).join('');
        for (const x of ['10111010000', '00001011101']) for (let i = s.indexOf(x); i >= 0; i = s.indexOf(x, i + 1)) p += 40;
      }
    }
    for (let f = 0; f < n; f++) for (let c = 0; c < n; c++) { negros += m[f][c]; if (f && c && m[f][c] === m[f - 1][c] && m[f][c] === m[f][c - 1] && m[f][c] === m[f - 1][c - 1]) p += 3; }
    return p + Math.floor(Math.abs((negros * 100) / (n * n) - 50) / 5) * 10;
  }

  function matrizQR(texto) {
    const bytes = [...new TextEncoder().encode(texto)];
    const v = VERSIONES.findIndex((x) => x && bytes.length <= x[0] - 2);
    if (v < 0) throw new Error('Texto demasiado largo para el QR');
    const [nd, nc] = VERSIONES[v];
    let bits = '0100' + bytes.length.toString(2).padStart(8, '0') + bytes.map((b) => b.toString(2).padStart(8, '0')).join('');
    bits += '0'.repeat(Math.min(4, nd * 8 - bits.length));
    bits += '0'.repeat((8 - (bits.length % 8)) % 8);
    const datos = bits.match(/.{8}/g).map((b) => parseInt(b, 2));
    for (let i = 0; datos.length < nd; i++) datos.push(i % 2 ? 17 : 236);
    const flujo = [...datos, ...correccion(datos, nc)].map((b) => b.toString(2).padStart(8, '0')).join('');

    const n = 17 + 4 * v;
    const m = Array.from({ length: n }, () => new Array(n).fill(null));
    const poner = (f, c, x) => { if (f >= 0 && c >= 0 && f < n && c < n) m[f][c] = x ? 1 : 0; };
    for (const [f0, c0] of [[0, 0], [0, n - 7], [n - 7, 0]]) {
      for (let f = -1; f < 8; f++) for (let c = -1; c < 8; c++) { const d = Math.max(Math.abs(f - 3), Math.abs(c - 3)); poner(f0 + f, c0 + c, d !== 2 && d !== 4); }
    }
    if (v > 1) for (let f = -2; f < 3; f++) for (let c = -2; c < 3; c++) poner(n - 7 + f, n - 7 + c, Math.max(Math.abs(f), Math.abs(c)) !== 1);
    for (let i = 8; i < n - 8; i++) { m[6][i] = m[i][6] = (i + 1) % 2; }
    // Huecos del formato: corrección L con cada máscara.
    const formato = (mascara, destino) => {
      const d = (1 << 3) | mascara; let r = d << 10;
      for (let i = 14; i >= 10; i--) if (r & (1 << i)) r ^= 0x537 << (i - 10);
      const x = ((d << 10) | r) ^ 0x5412;
      for (let i = 0; i < 15; i++) {
        const b = (x >> i) & 1;
        if (i < 6) destino[i][8] = b; else if (i < 8) destino[i + 1][8] = b; else destino[n - 15 + i][8] = b;
        if (i < 8) destino[8][n - 1 - i] = b; else if (i === 8) destino[8][7] = b; else destino[8][14 - i] = b;
      }
      destino[n - 8][8] = 1;
    };
    formato(0, m);
    const libres = [];
    for (let c = n - 1, sube = true; c > 0; c -= 2, sube = !sube) {
      if (c === 6) c--;
      for (let k = 0; k < n; k++) for (const d of [c, c - 1]) { const f = sube ? n - 1 - k : k; if (m[f][d] === null) libres.push([f, d]); }
    }
    let mejor = null;
    MASCARAS.forEach((tapa, i) => {
      const x = m.map((f) => [...f]);
      libres.forEach(([f, c], k) => { x[f][c] = Number(flujo[k] || 0) ^ (tapa(f, c) ? 1 : 0); });
      formato(i, x);
      const p = castigo(x);
      if (!mejor || p < mejor.p) mejor = { p, x };
    });
    return mejor.x;
  }
  function dibujarQR(svg, texto) {
    const m = matrizQR(texto);
    const n = m.length;
    svg.setAttribute('viewBox', `-3 -3 ${n + 6} ${n + 6}`);
    svg.innerHTML = `<rect x="-3" y="-3" width="${n + 6}" height="${n + 6}" fill="#fff"/><path fill="#0a0a0c" shape-rendering="crispEdges" d="${m.map((f, y) => f.map((b, x) => (b ? `M${x} ${y}h1v1h-1z` : '')).join('')).join('')}"/>`;
  }
  Object.assign(RDS, { matrizQR, dibujarQR });
})(typeof window !== 'undefined' ? window : globalThis);
