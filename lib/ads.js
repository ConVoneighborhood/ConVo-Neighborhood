// The ads in the Ad Studio (/referrals/ads). To add an ad, copy a block and change the words.
// scenes: the lines shown one after another in the video. The first line is also the headline of the picture.
// still: the headline for the picture, when the first line needs the second one to make sense.
// price: builds the price line from the website's own price list, so ads never show an old price.
// say: what to say if you film yourself. film: a tip for filming it.
const usd = (n) => `$${n.toLocaleString('en-US')}`;
const low = (P, id) => P?.services?.[id]?.tiers?.reduce((a, t) => (t.price < a.price ? t : a));
const from = (id) => (P) => { const t = low(P, id); return t && { big: `From ${usd(t.price)}`, small: '' }; };

export const ADS = [
  { id: 'key', name: 'Anyone can join', path: '/register', image: '/images/side/digital-key.webp', fit: 'contain',
    scenes: ['Nobody gave us a key either.', 'So we made one.', 'Then we made you one.'], cta: 'The ball is in your hands',
    price: () => ({ big: 'Request yours any time', small: 'Some accounts may wait on compliance checks' }),
    say: ['Nobody handed me a key to anything.', 'These folks made their own, and then they made one for everybody else.', 'You just have to ask. Use my code.'], film: 'Pat your pockets like you lost your keys. Look relieved at the last line.' },
  { id: 'cheat', name: 'The cheat code', path: '/', image: '/images/cvn-coin-256.png', fit: 'contain',
    scenes: ['Want the cheat code to the future?', 'Build your own.', 'With people who really want to build with you.'], cta: 'Make it happen',
    say: ['I found the cheat code. No, not the up-up-down-down one.', 'Build your own thing, with people who sincerely want to build with you.', 'That is it. That is the code. Well, that and mine.'], film: 'Whisper the first line like it is a secret. Say the rest at normal volume.' },
  { id: 'budget', name: 'Check your budget', path: '/build/', image: '/images/characters/consultant-check.webp', fit: 'contain',
    scenes: ['Do the math before the magic.', 'Tap what you need.', 'Watch the price add up.'], cta: 'See your price in minutes',
    price: () => ({ big: '$0 to look', small: 'Nothing is charged until you check out' }),
    say: ['I like to know the price before I fall in love.', 'On this site you tap what you need and the total changes right in front of you.', 'No sales call first. You just see the number.'], film: 'Film your screen while you tap a few boxes on the Build Your Order page.' },
  { id: 'website', name: 'Websites & apps', path: '/services/website/', image: '/images/services/website.webp',
    scenes: ['"Do you have a website?"', '"We have a Facebook from 2014."', 'Friend. Let us help.'], still: '"Do you have a website?" "We have a Facebook from 2014."', cta: 'Get a real website',
    price: (P) => { const t = low(P, 'website'); return t && { big: `From ${usd(t.price)}`, small: `plus care and hosting from ${usd(t.monthly)} a month` }; },
    say: ['Somebody asked for my website and I gave them a screenshot.', 'A screenshot!', 'So I called ConVo Neighborhood. Use my code before you do what I did.'], film: 'Hold up your phone with a blurry screenshot on it.' },
  { id: 'logo', name: 'Logo & brand', path: '/services/logo/', image: '/images/services/logo.webp',
    scenes: ['Your cousin made your logo.', 'In the group chat.', 'We love your cousin.'], cta: 'Now call us', price: from('logo'),
    say: ['My cousin made my first logo. I love my cousin.', 'I just do not love the logo.', 'ConVo Neighborhood does. Logos, I mean. Not my cousin.'], film: 'Cut to a real cousin looking offended, if they agree to it.' },
  { id: 'print', name: 'Print, with money off', path: '/services/print/', image: '/images/services/print.webp',
    scenes: ['Still writing your number on a napkin?', 'Cards. Flyers. Signs. Shirts.', 'The napkin can retire.'], cta: 'Sign up and save',
    price: (P) => {
      const s = P?.services?.print, L = P?.loyalty; const t = s?.tiers.find((x) => L?.tiers.includes(x.id));
      return t && { big: `${usd(L.off)} off`, small: `${t.name} print design: ${usd(t.price)}, you pay ${usd(t.price - L.off)}. Packaging priced separately.${s.soon ? ` ${P.launch}` : ''}` };
    },
    say: ['I used to write my number on napkins.', 'One time somebody sneezed. That was a customer.', 'Get real cards. Sign up and take money off.'], film: 'You need one napkin and a straight face.' },
  { id: 'product', name: 'Packaging', path: '/services/product/', image: '/images/services/product.webp',
    scenes: ['Great product.', 'Why is it naked?', 'Put some clothes on it.'], still: 'Great product. Why is it naked?', cta: 'Get it packaged',
    price: (P) => { const t = low(P, 'product'); return t && { big: `From ${usd(t.price)}`, small: 'Product and packaging design, its own service' }; },
    say: ['I was selling my product in a sandwich bag.', 'A good sandwich bag. But still.', 'Now it looks like it belongs on a shelf.'], film: 'Hold up the sandwich bag. Put it down slowly.' },
  { id: 'social', name: 'Social media look', path: '/services/social/', image: '/images/services/social.webp',
    scenes: ['Five apps.', 'Five different logos.', 'One confused customer.'], still: 'Five apps. Five different logos.', cta: 'Look like one brand', price: from('social'),
    say: ['On one app I am blue. On another I am green.', 'My own mother asked which one was me.', 'Now every page matches. Hi, Mama.'], film: 'Show your real pages, before and after, if you have them.' },
  { id: 'apparel', name: 'Shirts & merch', path: '/services/apparel/', image: '/images/services/apparel.webp',
    scenes: ['Your shirt has somebody else’s name on it.', 'Are they paying you?', 'Wear your own.'], cta: 'Design your merch', price: from('apparel'),
    say: ['I wore another company’s name on my chest for years. Free.', 'Then I did the math.', 'Now the walking billboard works for me.'], film: 'Turn around to show your shirt on the last line.' },
  { id: 'jobs', name: 'Free Job Finder', path: '/job-seekers/', image: '/images/characters/magnifier-man.webp', fit: 'contain',
    scenes: ['"Entry level."', '"Ten years of experience."', 'Yeah, we saw that too.'], still: '"Entry level. Ten years of experience."', cta: 'Job hunt with a team',
    price: () => ({ big: 'Free Job Finder', small: 'No one can guarantee a job. We help you look.' }),
    say: ['The job said entry level. Then it said ten years of experience.', 'Entry to what? The museum?', 'Get somebody in your corner. It is free to start.'], film: 'Read the first line off your phone like you cannot believe it.' },
  { id: 'mistakes', name: 'We learned from it', path: '/how-we-work/', image: '/images/cvn-coin-256.png', fit: 'contain',
    scenes: ['Mistakes? We made plenty.', 'Now they are history class.', 'And you get the notes for free.'], cta: 'We were all created to create',
    say: ['They told me about their mistakes before I even asked.', 'Not bragging. Teaching.', 'So I got to skip a few. I made new ones. But I skipped a few.'], film: 'Sit down for this one. It is a story.' },
];
export const SIZES = { square: ['Square post', 1080, 1080], story: ['Story or reel', 1080, 1920], wide: ['Wide video', 1920, 1080] };
export const EXPERIENCES = ['Website & app', 'Logo & brand', 'Print design', 'Product & packaging', 'Social media look', 'Shirts & merch', 'Business plan', 'Consulting', 'Job help', 'Working with the team'];
export const DISCLOSURE = 'Ad: I earn a reward if you buy with my code';
export const adLink = (path, code) => `https://convoneighborhood.com${path}?ref=${encodeURIComponent(code)}`;
