# Contributing

This project is meant for first contributions, so no question is too basic. English and Serbian are both fine.

1. Pick an issue and leave a comment, so two people do not work on the same thing. Have your own idea? Open an issue first.
2. Fork the repository and create a branch, for example `sound-effects`.
3. Make the change. Keep it small: one pull request, one idea.
4. Run `npm run build` and `npm test`. If you changed a rule in `src/game.ts`, add a test for it.
5. Play a round with the mouse, with the keyboard and in a narrow window.
6. Open a pull request. Say what changed and why, and add a screenshot if something looks different.

We review the code and explain what we suggest and why. Changes after a review are normal and happen to everyone.

## A few rules

- No runtime dependencies. The game should stay plain TypeScript.
- Rules go in `src/game.ts`, drawing goes in `src/render.ts`.
- Every new text goes in `src/i18n.ts`, in both languages. If you do not speak Serbian, leave the English text and we will translate it.
- Only add sounds or images that you made yourself or that have a free licence, and name the source.
