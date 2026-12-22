
// All texts of the game. To add a language, copy `en`, translate it and add it to `strings`.

const en = {
  title: 'Friday Deploy',
  intro: 'It is Friday, 16:55, and someone started a deploy. Stop the bugs before they reach production. Let the features through.',
  feature: 'Feature: let it through',
  bug: 'Bug: one hit',
  race: 'Race condition: fast',
  heisenbug: 'Heisenbug: fades away',
  legacy: 'Legacy bug: two hits',
  controls: 'Click or tap a bug. On a keyboard: 1–4 hit the first item in a lane, Space is rollback, P is pause.',
  start: 'Start the deploy',
  again: 'Deploy again',
  difficulty: 'Choose difficulty',
  easy: 'Easy',
  normal: 'Normal',
  hard: 'Hard',
  paused: 'Paused',
  resume: 'Continue',
  score: 'Score',
  best: 'Best',
  release: 'Release',
  uptime: 'Uptime',
  streak: 'Streak',
  rollback: 'Rollback',
  production: 'PRODUCTION',
  over: 'Production is down',
  overText: 'Score {score}, release {release}. The weekend is cancelled.',
  record: 'New best score!',
  canvas: 'Game field: four pipeline lanes leading to production',
};

export type Strings = typeof en;

const sr: Strings = {
  title: 'Deploy u petak',
  intro: 'Petak je, 16:55, i neko je pokrenuo deploy. Zaustavi bagove pre nego što stignu na produkciju. Nove funkcije pusti da prođu.',
  feature: 'Nova funkcija: pusti je',
  bug: 'Bag: jedan udarac',
  race: 'Race condition: brz',
  heisenbug: 'Heisenbug: nestaje',
  legacy: 'Legacy bag: dva udarca',
  controls: 'Klikni ili dodirni bag. Na tastaturi: 1–4 gađa prvi paket u traci, razmak je rollback, P je pauza.',
  start: 'Pokreni deploy',
  again: 'Deploy ponovo',
  difficulty: 'Choose difficulty',
  easy: 'Easy',
  normal: 'Normal',
  hard: 'Hard',
  paused: 'Pauza',
  resume: 'Nastavi',
  score: 'Poeni',
  best: 'Rekord',
  release: 'Verzija',
  uptime: 'Uptime',
  streak: 'Niz',
  rollback: 'Rollback',
  production: 'PRODUKCIJA',
  over: 'Produkcija je pala',
  overText: 'Poeni: {score}, verzija {release}. Vikend je otkazan.',
  record: 'Novi rekord!',
  canvas: 'Polje igre: četiri trake koje vode ka produkciji',
};

export const strings = { en, sr };
export type Lang = keyof typeof strings;
