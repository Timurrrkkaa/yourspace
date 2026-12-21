# YourSpace: things to do later

## Safety and stability (parked on 2026-12-21, come back to this)
1. Test the Firestore rules with 2-3 accounts (a third account must not read someone else's chat; a collaborator must not delete someone else's board; likes/comments only as designed).
2. Backups: the free Firebase plan has none. Export the data regularly.
3. Account deletion must also remove: notifications (notifs/{uid}), likes, comments, membership in other people's boards, voice messages. Not verified yet, probably incomplete.
4. Turn on App Check enforcement and a strict CSP, only after the metrics show real users are not blocked.
5. Photos uploaded as board covers or pins on public boards are not moderated.
6. Apply for Unsplash "Production" (5,000 requests/hour instead of 50) when there are more users.
7. Verification emails land in spam: edit the template in Firebase Authentication; a custom domain would help most.
8. Error monitoring (for example free Sentry).
9. Legal texts: French versions, reviewed by a lawyer.
10. NYT RSS is for personal, non-commercial use only: review before going public.
11. Small beta with 5-10 friends.

## Other
- Voice messages are enabled with VITE_VOICE=1 and GROQ_API_KEY; enable Zero Data Retention in the Groq console.
- Board item comments and message edits are not moderated by OpenAI (only friends/collaborators can write them); review if the app opens up.
