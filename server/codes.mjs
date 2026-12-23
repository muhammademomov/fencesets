/* Product codes and photo names that visitors and search engines see carry our own name.
   Older codes (in the private price list, the database, saved versions and old links) are read as the current ones, so nothing saved earlier has to be changed. */
const PHOTO = { fll: 'fleur-lattice', gdt: 'garden-trellis', hrp: 'heritage-privacy', hrs: 'heritage-semi-privacy', hzs: 'horizon-semi-privacy',
  lbp: 'liberty-privacy', lbs: 'liberty-shadowline', mtp: 'metro-privacy', rpl: 'ripple-lattice', sks: 'skyline-slat' };
export const newCodes = t => String(t).replace(/\bUSG-(?=[A-Z0-9])/g, 'FS-').replace(/\bUSGF(?=\d)/g, 'FSF')
  .replace(/\busg-([a-z]{3})-(\d)\.jpg/g, (m, c, h) => PHOTO[c] ? `${PHOTO[c]}-composite-fence-${h}ft.jpg` : m);
export const oldCode = sku => sku.replace(/^FS-/, 'USG-').replace(/^FSF(?=\d)/, 'USGF');
export const renewed = v => JSON.parse(newCodes(JSON.stringify(v)));
