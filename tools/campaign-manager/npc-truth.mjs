import { readPrivateNote, savePrivateNote } from './private-note.mjs';
export const readNpcTruth = (root, campaign, npc) =>
  readPrivateNote(root, campaign, npc, 'npc-truth');
export const saveNpcTruth = (root, campaign, npc, data) =>
  savePrivateNote(root, campaign, npc, 'npc-truth', data);
