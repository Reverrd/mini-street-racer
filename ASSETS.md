# The game's pictures and 3D models, and how to change them

Everything you see is an ordinary file in `public/assets/`. To change one, replace it with your own file **of the same name** and refresh the page. No code needed. For sounds, see [AUDIO_ASSETS.md](AUDIO_ASSETS.md).

If a file is missing or broken the game still runs: it uses a plain stand-in and names the file in the browser console.

**The published game** does not change until you publish again.

## Where things are

```
public/assets/
  models/vehicles/       pip  brute  wren  yokai  apogee            (.glb)
  models/environment/    trees, rocks, lamps, containers, boats ... (.glb)
  models/traffic/        sedan  hatch  suv  pickup  van  truck  dumper  bus (.glb)
  models/people/         the crowd (people.*) and the story's cast (.bin and .webp), LICENSE.txt
  images/people/         portraits for the story                    (.webp)
  models/buildings/      warehouse  villa-a  villa-b  roadhouse     (.glb)
  textures/roads/        asphalt-color  asphalt-normal  asphalt-orm (.webp)
  textures/environment/  skies, ground surfaces, building fronts    (.webp)
  textures/vehicles/     empty: car paint is a colour, not a picture
  images/backgrounds/    one picture per track, for menus and loading (.webp)
  images/interface/      empty: spare folder for your own icons
  audio/                 see AUDIO_ASSETS.md
```

The full list, by job, is in `src/data/visualAssets.js`.

## The people

They come from [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox) (MIT licence: keep `LICENSE.txt` beside them). `tools/people.js` shrinks the originals, about 430 MB, to about 7 MB; how to run it is at the top of that file. The story's cast have 28 face shapes each, close-up skin detail (`-skin.webp`) and share recorded movement for each mood (`acting.bin`). A portrait can be replaced with any square picture of the same name.

## Replace a car

Export your model from Blender (or any 3D tool) as **glTF binary (.glb)**, name it after the car, for example `brute.glb`, and put it in `models/vehicles/`.

- Size in metres, about 4.3 long. Nose toward **+Z**, up is **+Y**, centred on the middle of the car, tyres touching height 0.
- Name the parts (objects) like this:

| Part name | What it is | Needed? |
|---|---|---|
| `body` | The whole car without wheels | Yes |
| `wheel` | One right-hand wheel, centred on its own axle, outside face toward +X. The game copies it four times | For turning wheels |
| `brake` | Disc and caliper, centred like the wheel. Does not spin | No |
| `inside` | The cabin you see from your own car: dash, seats, doors | No |
| `steer` | The steering wheel, centred on its own axle. It turns, and the driver's hands follow it | No |
| `seats` | A simple cabin for everybody else's car | No |
| `body_lod1`, `wheel_lod1` | Simple versions for far away | No, but faster |

- Name the materials like this, and the game makes them work:

| Material name | What the game does with it |
|---|---|
| `paint` | Takes the car's or rival's colour, with clear coat |
| `glass`, `lens` | See-through and reflective |
| `headlight`, `taillight`, `indicator` | Light up: tail lamps brighten when braking, indicators flash at the finish |
| anything else | Keeps its own colour, roughness and metalness. A material with a picture on it is used as it is |

- If the wheels sit wrong, change `wheelR` (radius), `wheelZ` and `hubX` for that car in `src/data/cars.js`. `eye` there is the bonnet camera.
- Aim for under 40,000 triangles and 2 MB. Speed and handling do not change with the model.

A model without these names still loads, but shows as one solid piece with no turning wheels.

## Replace scenery or a building

Same format and folder rules. Up is +Y, standing on height 0, front toward +Z. Name the main object `lod0`, and a simple far-away version `lod1` if you have one. A material named `light` glows at night. A material named `paint` is recoloured (used for containers). `rooftop-kit` has four objects instead: `ac`, `vent`, `tank`, `antenna`.

## Replace a texture

Each surface is a set of three pictures. Replace `-color` alone for a quick change, or all three for the best result.

| Ending | What it holds |
|---|---|
| `-color` | The colour, evenly lit, with no shadows |
| `-normal` | Bumps (OpenGL style: green points up) |
| `-orm` | Red: shading in the cracks. Green: roughness. Blue: metal |
| `-light` | Building fronts only: what lit windows show at night |

- `.webp`, square, 1024 or 2048 pixels, edges that tile. Keep the name exactly.
- Building fronts cover 12 × 12 metres: 4 windows across, 4 floors up. `facade-shop` covers 16 × 4 metres.
- To turn a photo into `.webp`, use the free site squoosh.app or any image editor.

## Replace a sky

A sky is one wide panorama (equirectangular, twice as wide as high, 2048 × 1024 works well). Where the sun sits in the picture, its light colour, the haze and the street lamps are set per track in `src/render/looks.js`: `skyAz` is how many degrees the sun is right of the picture's centre.

## Replace a track picture

`images/backgrounds/<track>.webp`, 1280 × 800, for the tracks `harbour`, `city`, `pass`, `desert` and `causeway`.

## Make the originals again

The scripts in `tools/` built these files with Blender and Python. **Running one overwrites the files it makes**, including any you have replaced. `tools/pack_models.py` makes finished `.glb` files smaller without changing their shape.

## Where they came from

Cars, scenery, buildings and fronts: made for this game. Skies and ground surfaces: made from [Poly Haven](https://polyhaven.com) photographs, CC0, free for any use with no credit required.
