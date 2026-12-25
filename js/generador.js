// Generador de frases por combinación: decenas de miles de paneles distintos.
(function (raiz) {
  const RDS = (raiz.RDS = raiz.RDS || {});
  const lista = (t) => t.split('|');

  // Titulares locos: sujeto + acción + remate.
  const T = {
    sujeto: lista('Un pulpo jubilado|Una abuela rockera|Un loro abogado|Un caracol veloz|Una vaca surfista|Un fantasma tímido|Un notario volador|Una oveja negra|Un pirata vegano|Un alcalde sonámbulo|Una gallina astuta|Un robot llorón|Un vikingo friolero|Una monja motera|Un dentista zurdo|Un mago despistado|Una cabra montesa|Un marciano|Un pingüino|Una bruja moderna|Un cartero miope|Un torero vegetariano|Una sirena|Un vampiro anémico|Un burro políglota|Un payaso serio|Una momia presumida|Un gnomo gigante|Un oso panda|Un cactus cariñoso'),
    accion: lista('gana la lotería|roba un tractor|pide la baja|abre una churrería|aprende a bailar jotas|suspende gimnasia|se casa en secreto|gana un concurso de siestas|compra un castillo|canta ópera|vende helados|monta un gimnasio|pierde las gafas|adopta un dinosaurio|da clases de yoga|pilota un avión|dirige una orquesta|se come el jurado|colecciona calcetines|estrena bigote|demanda a su espejo|bate un récord|se cuela en una boda|exige vacaciones|esconde un tesoro'),
    remate: lista('en Cuenca|en Teruel|en Albacete|en Benidorm|en la Luna|por error|sin despeinarse|a medianoche|en pijama|en ayunas|con zuecos|por amor|en el metro|en plena siesta|por una apuesta|en Soria|a la pata coja|sin permiso|bajo la lluvia|en directo'),
  };
  // Noticias amables.
  const N = {
    sujeto: lista('Un pueblo de Soria|Una vecina de Lugo|Un colegio de Jaén|Una panadera|Un taxista|Una clase de infantil|Un abuelo de Huesca|Un barrio de Gijón|Una peluquera|Un club de lectura|Un bombero|Una librera|Un pastor|Una enfermera|Un equipo infantil'),
    accion: lista('regala abrazos|planta mil árboles|salva a un gatito|teje bufandas|reparte pan gratis|devuelve una cartera|pinta sonrisas|invita a merendar|adopta a tres perros|canta a sus mayores|arregla juguetes|cuida un huerto|comparte su premio|estrena biblioteca|limpia la playa'),
    remate: lista('a sus vecinos|cada domingo|por Navidad|en primavera|sin pedir nada|con mucho cariño|desde hace años|entre todos|en vacaciones|con una sonrisa'),
  };
  // Platos para el panel con bote, que en el programa suele ir de comida.
  const C = {
    plato: lista('Solomillo al horno|Merluza a la plancha|Pollo de corral|Bacalao confitado|Lubina a la sal|Costillas asadas|Carrillada ibérica|Cordero lechal|Pimientos rellenos|Berenjenas gratinadas|Canelones caseros|Croquetas de jamón|Albóndigas de la abuela|Calamares en su tinta|Rape a la marinera|Pavo relleno|Conejo al ajillo|Lomo de atún|Pulpo a la brasa|Arroz meloso|Huevos rotos|Ensaladilla rusa|Salmón marinado|Codornices estofadas'),
    con: lista('con patatas panadera|con setas de temporada|con verduras al vapor|con puré de calabaza|con arroz blanco|con cebolla dulce|con almejas frescas|con pasas y piñones|con tomate casero|con espárragos trigueros|con ajos tiernos|con manzana asada|con jamón crujiente|con alcachofas fritas|con guisantes y menta|con pimientos asados'),
    salsa: lista('y salsa de queso|y toque de limón|y aceite de oliva|y pan de pueblo|y salsa verde|y crema de almendras|y reducción de vino|y un poco de romero|y salsa de mostaza|y virutas de trufa'),
  };
  const maestra = {
    titular: [T, 'Titular loco'],
    amable: [N, 'Noticias amables'],
    comida: [C, 'Para chuparse los dedos'],
  };

  function generar(tipo, azar) {
    const [partes, pista] = maestra[tipo];
    const uno = (l) => l[Math.floor(azar() * l.length)];
    for (let intento = 0; intento < 60; intento++) {
      const trozos = Object.values(partes).map(uno);
      if (tipo === 'comida' && azar() < 0.35) trozos.pop();
      const texto = trozos.join(' ');
      if (RDS.componer(texto)) return { texto, pista, categoria: tipo === 'comida' ? 'Panel con bote' : pista };
    }
    return null;
  }
  const combinaciones = () => Object.values(maestra).reduce((s, [p]) => s + Object.values(p).reduce((a, l) => a * l.length, 1), 0);
  RDS.generador = { generar, combinaciones };
})(typeof window !== 'undefined' ? window : globalThis);
