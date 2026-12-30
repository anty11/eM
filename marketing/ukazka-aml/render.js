// Ukážka záznamu AML (fiktívny klient) → overenie-ico/public/ukazka-aml-zaznamu.pdf
const { chromium } = require('playwright');
(async () => {
  const b = await chromium.launch();
  const p = await b.newPage();
  await p.goto('file://' + __dirname + '/zaznam.html');
  await p.evaluate(() => document.fonts.ready);
  await p.pdf({ path: __dirname + '/../../overenie-ico/public/ukazka-aml-zaznamu.pdf', format: 'A4', printBackground: true, preferCSSPageSize: true });
  await b.close();
})();
