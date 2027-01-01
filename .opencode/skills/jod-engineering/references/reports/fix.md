# `/jod:fix`: an incident note

A story in order, so the cause is clear:
```markdown
## ✅ Fixed: Bluesky comments missing from the inbox
**Symptom:** replies on older posts never appeared.
**Cause:** sync only fetched posts from the last 7 days (`comments.service.ts:212`).
**Fix:** sync walks every post with comments enabled, paged · `jod/fix/bluesky-old-replies` (2 commits)
**Same bug elsewhere:** Threads sync had the same window, fixed. Mastodon is fine (it uses notifications).
**Proof:** regression test fails without the fix and passes with it; red again with the fix reverted.
**Landed:** `d4e5f6a` on `development` · fresh review, 0 open · api 1,096 passed · pushed
**Next:** What would you like to work on next?
```
