// Practice passages and scoring for the Typing Room. One word is five characters, the usual standard.
export const PASSAGES = [
  'A good conversation starts with listening. Before you answer a client, read the whole message twice, write down what they need, and ask one clear question if something is missing. People remember how quickly you replied, but they stay because you understood them.',
  'Every project in the Neighborhood begins with a plan. List the pages, name the person responsible for each one, and set a date you can keep. When a date has to move, tell your supervisor early and explain what changed so the team can adjust.',
  'Keep your workspace tidy, even when it is digital. Give files clear names, store them in the right folder, and close the tabs you no longer need. Ten minutes at the end of the day can save an hour the next morning.',
  'Typing well is about rhythm more than speed. Rest your fingers on the home row, keep your eyes on the screen, and let accuracy come first. Speed grows on its own once your hands know where to go.',
  'Write every email as if a busy person will read it on a phone. Put the reason in the first line, keep each paragraph short, and end with the one thing you need from them. Then read it out loud before you press send.',
  'Our clients trust us with their ideas, so we protect them. Lock your computer when you step away, never share a password in a message, and check the address before you open a link. If something looks wrong, ask first.',
];
export function score(target, typed, seconds) {
  let right = 0;
  for (let i = 0; i < typed.length; i++) if (typed[i] === target[i]) right++;
  const minutes = Math.max(seconds, 1) / 60;
  return { wpm: Math.min(250, Math.round(right / 5 / minutes)), accuracy: typed.length ? Math.round((100 * right) / typed.length) : 0 };
}
