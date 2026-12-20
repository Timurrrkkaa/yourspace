# Moderation procedure

## Automatic checks (server, before anything is published)
- Photo + caption go to OpenAI moderation. Clear violation → refused. Doubtful → not published, kept in `reviews` until a moderator decides. Fine → published.
- Captions with links or phone numbers are refused (anti-spam). Max 10 posts/day, max 5 photos waiting for review per person. Verified email required.

## Moderator screen
Set `ADMIN_UIDS` (Secret) and `VITE_ADMIN_UIDS` (Config) in Vercel to your Account ID (Profile → Settings → Account), then Redeploy. Profile → Settings → **Moderation** lists:
- doubtful photos (Approve / Delete),
- photos hidden after 3 reports (Restore / Delete).
In the Feed, the ⋯ menu of a community photo shows "Remove this photo (moderator)".

## Routine
1. Open the Moderation panel at least once a day. Member reports: Firebase console → Firestore → `userReports`.
2. Abusive member: Firebase console → Authentication → disable or delete the account.
3. Illegal content: remove within 24 h. Never download or forward child sexual abuse material; report it to Pharos (internet-signalement.gouv.fr).

## Forbidden content
See the in-app Community rules (`#rules`, file `src/pages/Legal.tsx`).

## Profile photos and chat photos
- Profile photos: the browser asks `/api/photo` first; the server checks the image and stores the approved copy in `avatars/{uid}`. The Firestore rules accept a new profile photo only if it is exactly that copy. Photos uploaded before this rule stay as they were.
- Chat photos: only `/api/photo` can create an image message (friends only, verified email, not blocked, 40 photos/day). Doubtful photos are refused (no review queue for private chats).
- Shared Feed posts are only a reference (title + source), never a copy of the image.
- Not moderated yet: images uploaded as board covers / pins on public boards.

## Comments and voice messages
- Comments on community photos: text moderated before storing; any doubtful comment is refused (no review queue). The post author or the commenter can delete a comment.
- Voice messages: audio is transcribed and the transcript is moderated; anything doubtful is refused. Nobody listens to audio, so a reported voice message can only be handled by the people in the chat (block or report the user).
