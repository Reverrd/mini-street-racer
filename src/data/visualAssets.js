// Every picture and 3D model the game loads, by job. Paths are inside public/assets/.
// To change how something looks, replace the file and keep its name (see ASSETS.md).
export const SKY = { harbour: 'textures/environment/sky-harbour.webp', city: 'textures/environment/sky-city.webp', pass: 'textures/environment/sky-pass.webp', desert: 'textures/environment/sky-desert.webp', coast: 'textures/environment/sky-coast.webp' };

// Each surface is three files: <path>-color, <path>-normal (bumps) and <path>-orm (shade, roughness, metal)
export const SURFACE = {
  asphalt: 'textures/roads/asphalt', concrete: 'textures/environment/concrete', grass: 'textures/environment/grass', forest: 'textures/environment/forest',
  gravel: 'textures/environment/gravel', rock: 'textures/environment/rock', sand: 'textures/environment/sand',
};
// Building fronts add <path>-light: what the windows show at night
export const FACADE = { glass: 'textures/environment/facade-glass', concrete: 'textures/environment/facade-concrete', brick: 'textures/environment/facade-brick', render: 'textures/environment/facade-render', shop: 'textures/environment/facade-shop' };

export const VEHICLE = (id) => `models/vehicles/${id}.glb`;
export const CIVILIAN = (id) => `models/traffic/${id}.glb`;
const env = (n) => `models/environment/${n}.glb`, bld = (n) => `models/buildings/${n}.glb`;
export const PROP = Object.fromEntries([
  ...['pine', 'pine-b', 'broadleaf', 'palm', 'saguaro', 'shrub', 'boulder', 'streetlight', 'container', 'gantry-crane', 'turbine-tower', 'turbine-rotor', 'lighthouse', 'boat', 'power-pole', 'tyre-stack', 'bus-shelter', 'rooftop-kit', 'barrier', 'traffic-cone'].map((n) => [n, env(n)]),
  ...['warehouse', 'villa-a', 'villa-b', 'roadhouse'].map((n) => [n, bld(n)]),
]);

// Which files each kind of track needs before it can start. Every track also has roadblocks (see the last line).
export const NEEDS = {
  harbour: { surface: ['asphalt', 'concrete', 'gravel'], facade: [], prop: ['streetlight', 'container', 'gantry-crane', 'warehouse', 'boat', 'tyre-stack', 'power-pole'] },
  city: { surface: ['asphalt', 'concrete', 'gravel'], facade: ['glass', 'concrete', 'brick', 'render', 'shop'], prop: ['streetlight', 'broadleaf', 'bus-shelter', 'rooftop-kit'] },
  pass: { surface: ['asphalt', 'concrete', 'forest', 'rock', 'gravel'], facade: [], prop: ['streetlight', 'pine', 'pine-b', 'boulder', 'shrub', 'power-pole'] },
  desert: { surface: ['asphalt', 'concrete', 'gravel', 'sand', 'rock'], facade: [], prop: ['container', 'streetlight', 'saguaro', 'boulder', 'shrub', 'turbine-tower', 'turbine-rotor', 'roadhouse', 'power-pole'] },
  coast: { surface: ['asphalt', 'concrete', 'grass', 'rock', 'sand', 'gravel'], facade: [], prop: ['streetlight', 'palm', 'shrub', 'villa-a', 'villa-b', 'lighthouse', 'boat', 'boulder'] },
};
for (const n of Object.values(NEEDS)) n.prop.push('barrier', 'traffic-cone');
