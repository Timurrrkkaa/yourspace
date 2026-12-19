# Moderation procedure

Reports arrive in Firebase console → Firestore Database:
- `posts` (field `reportCount`, `status`) and `postReports` — community photos. A post is hidden automatically after 3 different reporters.
- `userReports` — reports about members (`target`, `reason`, `by`).

Check them at least once a day. Steps:
1. Open the reported post/member and decide.
2. Violating post: delete the document in `posts`.
3. Abusive member: Firebase console → Authentication → disable the account.
4. Illegal content: remove it within 24 h. Never download or forward child sexual abuse material; report it to Pharos (internet-signalement.gouv.fr).
