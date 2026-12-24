# Santa's Run

A top-down stealth game built with Phaser 4 and TypeScript. Fly Santa's sleigh over four towns and deliver to every decorated house without getting arrested.

```
npm install
npm run dev        # play at http://localhost:5173
npm test           # Jest unit tests
npm run typecheck  # TypeScript only
npm run build      # static site in dist/
```

GitHub Actions runs the type check and the unit tests on every push (`.github/workflows/checks.yml`).

**Controls:** WASD or arrows to fly, Space to land and take off, M for sound. On a phone, drag anywhere to steer and tap the round button.

## Rules

| Santa lands on | What happens |
| --- | --- |
| A dark, decorated house | He goes down the chimney and the house gets a green present badge. |
| A house without decorations, a school, a church or a business | The alarm rings, and its lights and those of the buildings directly beside it come on. Stay over 4 seconds and police race over. Once he leaves, the lights go out after 9 seconds. |
| Any building with its lights on | He is caught. Police race to him and the game is lost. |

Police cars patrol the streets near their marker with their lights off until they are called. They do not notice Santa on patrol. Sirens sound whenever they are searching or racing. Snowmen throw snowballs at any police car that passes; the police ignore them.

Staying in one place for 8 seconds starts a police search of the nearby streets. After 7 more seconds they find him. Moving on calls them off. Deliver to every decorated house to win. Each game decorates a new random 60 to 80% of the houses in each town.

All the numbers are in `src/logic/config.ts`.

## Editing the map in Tiled

Open `public/assets/maps/santas-run.json` in [Tiled](https://www.mapeditor.org), edit, save, then run `npm test`: the tests check that every building can be reached by road and that the towns are complete.

| Layer | Contents |
| --- | --- |
| `ground`, `props`, `trees` | Scenery. Snowmen placed in `props` throw snowballs at passing police cars. |
| `roads` | Any tile here is a road that police can drive on. Use the "Roads" terrain brush. |
| `buildings` | Tile objects. Drop one in from the `houses` or `civic` tileset with Insert Tile; the tile already knows whether it is a house, school, church or business. The second row of `houses` faces up the screen, for the street above. |
| `landmarks` | Town trees, fountains, ponds, gazebos. Birds fly out of every decorated Christmas tree. |
| `towns` | One named rectangle per town. Every building must be inside one. |
| `markers` | Points of class `santa` (start) and `police` (where each patrol car starts) |

Keep the tilesets embedded, the layer format CSV, and the map finite.

## Layout

- `src/logic/`: all game rules. No Phaser, fully unit tested.
- `src/scenes/`: Phaser scenes that draw the state of the rules and pass input to them.
- `public/assets/`: sprite sheets, bitmap font and map.
- `tools/`: the Python (Pillow) scripts that drew the sprites and laid out the first map. `make_map.py` will not overwrite the map unless given `--force`.

Music and sound effects are synthesised in the browser (`src/music.ts`, `src/sound.ts`). The carols are Deck the Halls, Jingle Bells and Silent Night, all in the public domain; the notes are in `src/logic/soundtrack.ts`.

Fonts: Fredoka (SIL OFL 1.1) and Mountains of Christmas (Apache 2.0); licences are in `tools/fonts`.
