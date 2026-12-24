import { call } from './posts';
import { readImage } from './image';
import { auth } from './firebase';
import { t } from './i18n';

/** Profile photo: asks the server to check it; the Firestore rules then accept exactly this image. */
export async function approveAvatar(dataUrl: string) {
  await call('/api/photo', { kind: 'avatar', image: dataUrl });
}

/** Photo in a conversation: checked and stored by the server (the browser cannot write image messages itself). */
export async function sendPhotoMessage(to: string, file: File) {
  if (!auth.currentUser) throw new Error(t("Please sign in again."));
  const img = await readImage(file, 800, 300_000);
  if (!img) throw new Error(t("Could not read this image."));
  const d = (await call('/api/photo', { kind: 'chat', to, image: img.data, ratio: img.ratio })) as { chatId?: string };
  return d.chatId as string;
}
