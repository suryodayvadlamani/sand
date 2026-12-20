export type PostSection = { heading: string; paragraphs: string[] };
export type Post = {
  slug: string;
  title: string;
  description: string;
  published: string;
  updated: string;
  intro: string;
  sections: PostSection[];
};

/** Articles are plain data so they stay easy to review. Move to a CMS when someone else writes them. */
export const POSTS: readonly Post[] = [
  {
    slug: 'star-method-without-sounding-rehearsed',
    title: 'Using the STAR method without sounding rehearsed',
    description: 'How to give interview answers a clear shape while still sounding like yourself.',
    published: '2026-12-20',
    updated: '2026-12-20',
    intro:
      'Situation, task, action, result is good advice that often produces stiff answers. The shape is there to help the listener, not to be heard.',
    sections: [
      {
        heading: 'Spend most of your time on the action',
        paragraphs: [
          'Many answers use half their length on background. The interviewer needs only enough context to understand why the problem was hard, and one or two sentences usually do that.',
          'What they are really listening for is what you did. Aim to spend more than half of the answer there.',
        ],
      },
      {
        heading: 'Say “I” when it was you',
        paragraphs: [
          '“We fixed the issue” is polite, but it leaves the interviewer guessing. Give your team credit, then be exact about your part: “The team rebuilt the page. I found that the slow part was the image service and rewrote it.”',
        ],
      },
      {
        heading: 'Prepare points, not sentences',
        paragraphs: [
          'Memorised sentences sound memorised, and forgetting one throws you off. Write down four things for each story: the problem, your two main actions, and the result. Then say it in different words each time you practise.',
        ],
      },
      {
        heading: 'Finish on the result',
        paragraphs: [
          'End when you reach the outcome. If you have a number, give it. If not, describe what changed: “The support team stopped getting those calls.” Then stop talking.',
        ],
      },
    ],
  },
  {
    slug: 'when-you-do-not-have-numbers',
    title: 'What to say when you do not have impressive numbers',
    description: 'Ways to show real results in an interview when nobody measured them.',
    published: '2026-12-20',
    updated: '2026-12-20',
    intro:
      'Interview advice says to quantify everything. Plenty of good work was never measured, and inventing a figure is the worst way out. There are honest alternatives.',
    sections: [
      {
        heading: 'Describe before and after',
        paragraphs: [
          '“New joiners used to wait for someone to set up their laptop. After my checklist, they did it themselves on the first morning.” There is no percentage in that, and it is still easy to believe.',
        ],
      },
      {
        heading: 'Use counts you actually know',
        paragraphs: [
          'You may not know the revenue effect, but you often know how many people used something, how many steps it removed, or how often a problem came back. Small true numbers beat large vague ones.',
        ],
      },
      {
        heading: 'Say how you know',
        paragraphs: [
          '“My manager asked the other two teams to copy it” is evidence. So is “the client renewed and asked for me by name”. Say who noticed and what they did next.',
        ],
      },
      {
        heading: 'Label estimates as estimates',
        paragraphs: [
          '“Roughly two hours a week, going by my own calendar” is a fair answer. It also prepares you for the follow-up question, which is nearly always “how did you measure that?”',
        ],
      },
    ],
  },
  {
    slug: 'how-to-practise-in-a-week',
    title: 'A one-week interview practice plan for busy people',
    description: 'Thirty minutes a day, seven days, and a small set of stories you can rely on.',
    published: '2026-12-20',
    updated: '2026-12-20',
    intro:
      'If the interview is next week and you have a job to do meanwhile, practise fewer things, more than once.',
    sections: [
      {
        heading: 'Days 1 and 2: choose five stories',
        paragraphs: [
          'Pick one each for a hard problem, a disagreement, a mistake, leading something, and the work you are proudest of. Write four bullet points for each. These five will cover most questions about your past work.',
        ],
      },
      {
        heading: 'Days 3 and 4: answer out loud, then fix one thing',
        paragraphs: [
          'Answer a question without stopping. Find the weakest part and change only that, then answer again. Trying to fix everything at once usually makes the second attempt worse.',
        ],
      },
      {
        heading: 'Day 5: the opening',
        paragraphs: [
          '“Tell me about yourself” comes up in almost every interview. Practise a version about a minute long: what you do now, what led there, and why this role is next.',
        ],
      },
      {
        heading: 'Days 6 and 7: mix and rest',
        paragraphs: [
          'On day six, answer questions in a random order so you practise choosing a story quickly. On day seven, read your bullet points once and stop. Sleep will help more than another hour.',
        ],
      },
    ],
  },
];

export const findPost = (slug: string): Post | undefined =>
  POSTS.find((post) => post.slug === slug);

export const formatDate = (isoDate: string): string =>
  new Intl.DateTimeFormat('en-IN', { dateStyle: 'long', timeZone: 'Asia/Kolkata' }).format(
    new Date(isoDate),
  );
