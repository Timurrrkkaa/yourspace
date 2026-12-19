import type { Category, Motif } from '../types';

export const CATS: Category[] = ['Lifestyle', 'Motivation', 'Business', 'Technology', 'Travel', 'Sports', 'Culture', 'Education', 'Photography', 'Personal development'];

export const MOTIF: Record<Category, Motif> = {
  Lifestyle: 'waves', Motivation: 'orbit', Business: 'bars', Technology: 'grid', Travel: 'peaks',
  Sports: 'rings', Culture: 'stripes', Education: 'orbit', Photography: 'lens', 'Personal development': 'waves',
};

export const BLURB: Record<Category, string> = {
  Lifestyle: 'Small, realistic habits and spaces that make everyday life feel a little more intentional.',
  Motivation: 'A short, practical push for the days when starting is the hardest part.',
  Business: 'Lean ideas for people building something of their own, without the jargon.',
  Technology: 'What is changing in the tools we use every day, explained calmly.',
  Travel: 'Places worth the detour, with the details that make a trip easy.',
  Sports: 'Training ideas that respect your time, your body and your schedule.',
  Culture: 'Films, music, art and city life worth your attention this season.',
  Education: 'Evidence-based ways to learn faster and remember more.',
  Photography: 'Light, framing and patience — better pictures with what you already own.',
  'Personal development': 'Reflection prompts and frameworks to design a life you actually want.',
};
