// Shared by the Home and Blog steps: keep /Home/scenes.ts and /Blog/scenes.ts identical.
// The little ASCII scenes for the bottom-right corner of every page; theme.tsx picks one at random
// for each visit and animates it gently. Each scene is one or more frames, shown in turn. On top
// of that, every `*` twinkles (drawn in the theme's --pop color), and lines made only of `~` and
// spaces drift slowly sideways like water, alternating direction from one such line to the next.
// Keep scenes under about 28 characters wide so they fit beside the page column on wide screens.
const art = (strings: TemplateStringsArray) => strings.raw[0].replace(/^\n/, '').replace(/\n\s*$/, '');

export const SCENES: { name: string; frames: string[] }[] = [
  {
    name: 'moonrise',
    frames: [art`
  .         .-.        *
      *    (   )   .
            '-'          .
   .     /\        *
        /  \  /\
       /    \/  \      .
      /      \   \
     /        \   \
 ~~ ~~~  ~~  ~~~ ~~  ~~~ ~
`],
  },
  {
    name: 'sunset',
    frames: [art`
          \   |   /
       '.  \  |  /  .'
     --  .-'''''''-.  --
  ______(___________)______
  ~~  ~~~  ~~ ~~~~  ~~  ~~~
    ~~~  ~~  ~~~  ~~~  ~~
`],
  },
  {
    name: 'cairn',
    frames: [art`
             .-.
            (___)
          (_______)
        (___________)
      (_______________)
  ~~~   ~~~~   ~~~   ~~~~
     ~~    ~~~    ~~
`],
  },
  {
    name: 'koi pond',
    frames: [art`
   ~      ~~        ~
        ><((('>       ~
  ~~          ~
     ~     <')))><    ~~
 ~~     ~         ~~     ~
`],
  },
  {
    name: 'tea',
    frames: [art`
       ( (
        ) )
     .______.
     |      |]
     \      /
      '----'
`, art`
        ) )
       ( (
     .______.
     |      |]
     \      /
      '----'
`],
  },
  {
    name: 'pines',
    frames: [art`
   *      .        *     .
      ^        .      ^
     /|\    ^        /|\
    //|\\  /|\   ^  //|\\
   ///|\\\//|\\ /|\///|\\\
      |     |    |    |
  ,,,,|,,,,,|,,,,|,,,,|,,,,
`],
  },
  {
    name: 'tree',
    frames: [art`
          .-~~~~-.
       .-~  .  '  ~-.
      (  '   .   '   )
       '-.  \ | /  .-'
          '-.\|/.-'
              |
              |
  ,,,_,,_,,,__|__,,_,,,_,,,
`],
  },
  {
    name: 'mushrooms',
    frames: [art`
        .-'''''-.
       / o    o  \
      '-._______.-'
          |   |       .-.
          |   |      (___)
          |   |       | |
  ,,,,,,,,|___|,,,,,,,|_|,,,
`],
  },
  {
    name: 'sailboat',
    frames: [art`
    v
            |\         v
       v    | \
            |  \
            |   \
       _____|____\___
       \____________/
 ~~  ~~~~  ~~~ ~~~  ~~~~ ~
   ~~~  ~~  ~~~~  ~~ ~~~
`],
  },
  {
    name: 'fireflies',
    frames: [art`
  .     *        *     .
      *     .       *
   *      *      .
        .     *       *
   \|/    \|/   ,  \|/  \|/
 wWvVwWvwWvVwWvwWvVwWvwWvVw
`],
  },
  {
    name: 'nap',
    frames: [art`

     /\_/\
    ( -.- )  z
     > ^ <
    /     \
   (_)---(_)~
`, art`

     /\_/\      z
    ( -.- )  z
     > ^ <
    /     \
   (_)---(_)~
`, art`
                 Z
     /\_/\      z
    ( -.- )  z
     > ^ <
    /     \
   (_)---(_)~
`],
  },
  {
    name: 'clouds',
    frames: [art`
                    .-'-.
      .--.         /     \
   .-(    ).       \     /
  (___.__)__)       '. .'
                     |_|
          .-.
       .-(   ).
      (___(___)
`],
  },
];
