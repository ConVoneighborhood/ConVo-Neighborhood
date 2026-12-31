// The parts client work breaks into, with starter tasks. The lead can add, rename or remove any of them on the project.
export const MADE_BY = {
  team: 'Our own team',
  freelancer: 'Freelancer',
  ai_mockup: 'AI mock-up only',
  ai_then_freelancer: 'AI mock-up, then a freelancer',
};
export const AREAS = {
  Branding: {
    'Logo building': { tasks: ['Mock-ups to show the client', 'Final logo design', 'Client approval and final files'], tip: 'No logo designer on the team yet: an AI mock-up first, then a freelancer.' },
    'Graphic design': { tasks: ['First draft', 'Final files'] },
    Voiceover: { tasks: ['Write the script', 'Record the voice', 'Edit the audio'] },
    Commercial: { tasks: ['Script and storyboard', 'Film or build the scenes', 'Edit the final cut'] },
    Jingle: { tasks: ['Idea and lyrics', 'Record the jingle', 'Final mix'] },
  },
  Website: {
    'Front end': { tasks: ['Page layout and look', 'Build the pages', 'Check it on phones'] },
    'Back end': { tasks: ['Logins and database', 'Forms and payments', 'Test everything'] },
    Systems: { tasks: ['Map the system the client needs', 'Build the system', 'Show the client how to use it'] },
  },
};
