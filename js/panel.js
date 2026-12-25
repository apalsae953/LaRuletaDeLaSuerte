// Panel de 52 casillas (filas de 12, 14, 14 y 12) y utilidades de letras.
(function (raiz) {
  const RDS = (raiz.RDS = raiz.RDS || {});
  const FILAS = [12, 14, 14, 12];
  const VOCALES = 'AEIOU';
  const CONSONANTES = 'BCDFGHJKLMNÑPQRSTVWXYZ';

  // Quita tildes y diéresis, pero conserva la Ñ como letra propia.
  function base(caracter) {
    const c = caracter.toUpperCase();
    if (c === 'Ñ') return 'Ñ';
    return c.normalize('NFD').replace(/[\u0300-\u036f]/g, '');
  }
  const esLetra = (c) => /^[A-ZÑ]$/.test(base(c));
  const esVocal = (c) => VOCALES.includes(base(c));

  // Deja el texto listo para el panel: mayúsculas, sin punto final ni comillas raras.
  function limpiar(texto) {
    return texto
      .normalize('NFC')
      .toUpperCase()
      .replace(/[«»“”"]/g, '')
      .replace(/[’‘´`]/g, "'")
      .replace(/…/g, '...')
      .replace(/[–—]/g, '-')
      .replace(/\s+/g, ' ')
      .trim()
      .replace(/([^.])\.$/, '$1');
  }

  // Solo las letras, para comparar soluciones.
  const soloLetras = (texto) => [...limpiar(texto)].map(base).filter((c) => /[A-ZÑ0-9]/.test(c)).join('');

  // Reparte las palabras en las filas indicadas dejando los renglones equilibrados.
  function repartir(palabras, filas) {
    let mejor = null;
    const anchoMedio = palabras.join(' ').length / filas.length;
    (function probar(i, f, lineas, coste) {
      if (mejor && coste >= mejor.coste) return;
      if (f === filas.length) {
        if (i === palabras.length) mejor = { lineas: [...lineas], coste };
        return;
      }
      let linea = '';
      for (let j = i; j < palabras.length; j++) {
        linea = linea ? linea + ' ' + palabras[j] : palabras[j];
        if (linea.length > FILAS[filas[f]]) break;
        lineas.push(linea);
        probar(j + 1, f + 1, lineas, coste + (linea.length - anchoMedio) ** 2);
        lineas.pop();
      }
    })(0, 0, [], 0);
    return mejor;
  }

  // Devuelve las 52 casillas colocadas, o null si el texto no cabe.
  function componer(textoOriginal) {
    const texto = limpiar(textoOriginal);
    const palabras = texto.split(' ').filter(Boolean);
    if (!palabras.length) return null;
    for (const filas of [[1], [1, 2], [0, 1, 2], [1, 2, 3], [0, 1, 2, 3]]) {
      const reparto = repartir(palabras, filas);
      if (!reparto) continue;
      const celdas = [];
      FILAS.forEach((ancho, f) => {
        const linea = reparto.lineas[filas.indexOf(f)] || '';
        const inicio = Math.floor((ancho - linea.length) / 2);
        for (let c = 0; c < ancho; c++) {
          const caracter = linea[c - inicio];
          const vacia = !caracter || caracter === ' ';
          const letra = !vacia && esLetra(caracter);
          celdas.push({
            fila: f, columna: c,
            caracter: vacia ? '' : caracter,
            base: letra ? base(caracter) : '',
            tipo: vacia ? 'vacia' : letra ? 'letra' : 'signo',
            visible: !vacia && !letra,
          });
        }
      });
      return celdas;
    }
    return null;
  }

  // El panel en una línea para el móvil: letras a la vista, lo escrito y huecos.
  function lineaPanel(celdas, escrito) {
    let texto = '';
    let i = 0;
    for (const ancho of FILAS) {
      for (let c = 0; c < ancho; c++, i++) texto += celdas[i].tipo === 'vacia' ? ' ' : celdas[i].visible ? celdas[i].caracter : escrito.get(i) || '_';
      texto += ' ';
    }
    return texto.replace(/ +/g, ' ').trim();
  }

  Object.assign(RDS, { lineaPanel, FILAS, VOCALES, CONSONANTES, base, esLetra, esVocal, limpiar, soloLetras, componer });
})(typeof window !== 'undefined' ? window : globalThis);
