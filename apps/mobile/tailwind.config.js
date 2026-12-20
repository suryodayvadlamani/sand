const { default: sanvad } = require('@sanvad/theme/nativewind');

/** Colours, radii and type sizes all come from @sanvad/theme. */
module.exports = {
  content: ['./src/**/*.{ts,tsx}'],
  presets: [require('nativewind/preset'), sanvad],
};
