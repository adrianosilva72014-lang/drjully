// Recorta as capturas do Instagram enviadas e gera as imagens iniciais do site (uso único).
const sharp = require('sharp');
const path = require('path');
const src = process.argv[2];
const out = path.join(__dirname, '..', 'seed', 'images');
const BA = (y0, y1) => ({ left: 60, top: y0, width: 600, height: y1 - y0 });
const FULL = (y0, y1) => ({ left: 0, top: y0, width: 720, height: y1 - y0 });
const jobs = [
  ['19540bd0', 'dra-retrato', FULL(0, 1500)],
  ['8e423f7f', 'dra-recepcao', FULL(0, 1500)],
  ['cfb9271a', 'dra-toxina', FULL(0, 1500)],
  ['f0c5e25a', 'dra-produtos', FULL(405, 1305)],
  ['48b86726', 'dra-atendimento', FULL(236, 1136)],
  ['1ad00f2b', 'dra-labios', FULL(236, 1060)],
  ['7c9474d4', 'clinica-logo', FULL(262, 1035)],
  ['e09c2755', 'clinica-sala', FULL(262, 1050)],
  ['2871c641', 'resultado-01', BA(345, 1070)],
  ['ebbdb789', 'resultado-02', BA(345, 1070)],
  ['04ed67d3', 'resultado-03', BA(320, 1045)],
  ['f222f7d0', 'resultado-04', BA(320, 1045)],
  ['c0a1794b', 'resultado-05', BA(482, 1205)],
  ['4a9aaeaf', 'resultado-06', BA(320, 1045)],
  ['100f30f1', 'resultado-07', BA(463, 1186)],
  ['f058e73e', 'resultado-08', BA(386, 1110)],
  ['36a1831b', 'resultado-09', BA(320, 1045)],
  ['b7e8dc81', 'resultado-10', BA(428, 1152)],
  ['eec97b94', 'resultado-11', BA(288, 1012)],
  ['9c8ee250', 'resultado-12', BA(351, 1075)],
];
(async () => {
  for (const [id, name, box] of jobs) {
    await sharp(path.join(src, `${id}-image.png`)).extract(box).webp({ quality: 86 }).toFile(path.join(out, `${name}.webp`));
  }
  // emblema circular do logotipo (placa iluminada)
  await sharp(path.join(src, '7c9474d4-image.png')).extract({ left: 200, top: 440, width: 440, height: 580 }).webp({ quality: 88 }).toFile(path.join(out, 'logo-placa.webp'));
  console.log('ok', jobs.length + 1);
})();
