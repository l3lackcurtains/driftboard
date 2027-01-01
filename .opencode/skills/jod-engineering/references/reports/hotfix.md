# `/jod:hotfix`: a hotfix note

```markdown
## ✅ Hotfixed: checkout total negative with a 10% coupon · merged to `main` as `a1b2c3d`
**Cause:** the discount was applied twice on carts with one item (`cart.ts:88`). **Fix:** 3 lines + a regression test that failed first.

| Check | Result |
|---|---|
| Review (fresh reviewer) | no findings |
| Deploy audit | no env, data or dependency change |
| Gate on the hotfix branch | api 1,498 passed · tsc ok · build ok |
| Production check | started as production does, smoke ok |

**Development:** `main` merged in, 212 tests green, pushed (`e4f5a6b`).
**Rollback:** `git revert -m 1 a1b2c3d`, push, then merge `main` into `development`.
**Verify in production:** a 10% coupon on a one-item cart totals below the cart price, never negative.
**Next:** deploy.
```
