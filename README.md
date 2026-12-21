# Friday Deploy

It is Friday, 16:55, and someone started a deploy. Stop the bugs before they reach production, and let the features through.

**[Play it](https://bitcrafta.com/open-source/friday-deploy/)** · [Igraj na srpskom](https://bitcrafta.com/sr/otvoreni-kod/deploy-u-petak/)

A small browser game in plain TypeScript and canvas. No game engine and no framework, so a beginner can read all of the code in one evening. We made it at [Bitcrafta](https://bitcrafta.com) as a first project for students and junior developers who want to try contributing to open source.

## Run it

You need [Node.js](https://nodejs.org) 22.18 or newer.

```
npm install
npm start
```

Then open http://localhost:4173, or http://localhost:4173/?lang=sr for Serbian. After a change, stop the server and run `npm start` again.

Run the tests with `npm test`.

## How the code is organised

| File | What it does |
| --- | --- |
| `src/game.ts` | The rules: items, speed, points, releases. No canvas and no DOM, so it is easy to test. |
| `src/render.ts` | Draws the game on the canvas. It reads the state and does not change the rules. |
| `src/main.ts` | Page elements, mouse, touch and keyboard, and the game loop. |
| `src/i18n.ts` | All texts, in English and Serbian. |
| `test/game.test.ts` | Tests for the rules. |

Every frame does the same three things: `update` moves the game forward, `draw` shows it, and the browser is asked for the next frame. Start reading at `loop` in `src/main.ts`.

## Rules

- A bug in production costs one uptime point. The game ends after three.
- A feature that reaches production gives 5 points. Hitting it by mistake costs 10 and ends your streak.
- Five fixes in a row double the points, ten triple them, up to five times.
- Ten fixes in a row also earn a rollback, which clears all bugs from the screen.
- Every 12 items start a new release: faster, with new kinds of bugs.

## Contributing

Pick an issue marked [good first issue](https://github.com/bokunda/friday-deploy/issues?q=is%3Aissue+is%3Aopen+label%3A%22good+first+issue%22) and read [CONTRIBUTING.md](CONTRIBUTING.md). You can write in English or Serbian.

## Licence

[MIT](LICENSE)
