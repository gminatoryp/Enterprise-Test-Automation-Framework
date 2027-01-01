# Automation standards

ESLint, Prettier and the TypeScript compiler enforce what they can. This page covers the rest.

## Naming

| Thing       | Convention                                     | Example                                       |
| ----------- | ---------------------------------------------- | --------------------------------------------- |
| Test file   | Feature, in kebab case                         | `user-management.spec.ts`                     |
| Test title  | ID, then the behavior in plain words           | `USER-UI-06 an administrator can edit a user` |
| Page object | Class and file share a name ending in `Page`   | `LoginPage.ts`                                |
| API client  | Class and file share a name ending in `Client` | `UsersClient.ts`                              |
| Boolean     | Reads as a statement                           | `isCI`, `startsLocalApp`                      |

A title should tell a product manager what broke.

## Tags

Every test has `@regression` and exactly one of `@ui` or `@api`. Add others only when true:

- `@smoke`: if this fails, testing anything else is pointless. Keep it under about ten.
- `@critical`: if this fails, do not release.
- `@negative`: checks that something wrong is refused.

## Writing tests

1. **One behavior per test.** Several assertions are fine when they describe the same behavior.
2. **No dependence on other tests.** Any test must pass alone and in any order.
3. **Create what you need** with `testUsers`. If the test itself creates a user, call
   `testUsers.deleteAfterTest(username)` first.
4. **Find elements as a user would:** `getByRole`, then `getByLabel`, then `getByTestId` when neither
   fits. Do not use XPath or CSS classes.
5. **Never wait for a fixed time.** Use assertions such as `await expect(locator).toBeVisible()`, which
   retry until they pass or time out.
6. **Before asserting that something is absent,** assert that the page has finished loading. Everything
   is absent from an empty page.
7. **Check the effect, not only the message.** After "user created", ask the API whether it was.
8. **For a refused action, check that nothing changed.**
9. **For API errors, check the error code** as well as the status. `expectError` does both.
10. **Explain why in comments,** not what. The code already says what.

## Secrets

No passwords, tokens or keys in code, test data or logs. Values come from `.env` locally and from the
environment in CI. Traces and reports record what tests type, so use only throwaway credentials.

## Code review checklist

- [ ] Would this test fail if the feature broke? The author has seen it fail at least once.
- [ ] Is it at the lowest sensible level, API before UI?
- [ ] Does the failure message point to the cause?
- [ ] Is the data unique and cleaned up?
- [ ] Are the tags honest, especially `@critical` and `@smoke`?
- [ ] Is the ID in `config/testCatalog.ts` under the right requirement?
- [ ] Does any new helper have at least two users?
- [ ] Does `npm run check` pass?

Reviewers read tests as carefully as product code. A wrong test is worse than a missing one, because it
gives false confidence.
