import type { Person } from '../types';

// SAMPLE PEOPLE — shown in Social until enough real users exist.
export const SAMPLE_PEOPLE: Person[] = [
  { id: 'sample:u1', name: 'Léa Dubois', username: 'lea.d', bio: 'Design student. Collecting light.', interests: ['Photography', 'Travel', 'Culture'], hue: 330, photo: null, sample: true, sampleBoards: ['Golden Hours', 'Paris Walks'] },
  { id: 'sample:u2', name: 'Noah Kim', username: 'noahk', bio: 'Building small apps at night.', interests: ['Technology', 'Business'], hue: 215, photo: null, sample: true, sampleBoards: ['Side Projects', 'Desk Setup'] },
  { id: 'sample:u3', name: 'Sofia Rossi', username: 'sofia.r', bio: 'Trail runner, slow traveller.', interests: ['Sports', 'Travel'], hue: 160, photo: null, sample: true, sampleBoards: ['Trails', 'Road Trip 2027'] },
  { id: 'sample:u4', name: 'Marcus Lee', username: 'marcus', bio: 'MBA applicant. Coffee enthusiast.', interests: ['Business', 'Education'], hue: 30, photo: null, sample: true, sampleBoards: ['Career Moves', 'Reading List'] },
  { id: 'sample:u5', name: 'Amina Diallo', username: 'amina.d', bio: 'Writing my way through a masters.', interests: ['Education', 'Personal development'], hue: 285, photo: null, sample: true, sampleBoards: ['Study Aesthetic', 'Journals'] },
  { id: 'sample:u6', name: 'Théo Martin', username: 'theo.m', bio: 'Film nerd and vinyl hoarder.', interests: ['Culture', 'Photography'], hue: 5, photo: null, sample: true, sampleBoards: ['Cinema Nights', 'Record Shops'] },
];

export const SAMPLE_BY_ID: Record<string, Person> = Object.fromEntries(SAMPLE_PEOPLE.map(p => [p.id, p]));
