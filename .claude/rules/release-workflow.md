## Releasing

Pushing a `v*` tag publishes to the VS Code Marketplace and creates a GitHub
release ([publish.yml](../../.github/workflows/publish.yml)). Publishing is
public, so release only when asked. Until then, leave the version number
unchanged.

1. On a `release/x.y.z` branch, run the tests (`npm run check` and the
   end-to-end tests). Then run `npm version x.y.z --no-git-tag-version` and
   commit as `chore: release x.y.z`.
2. Open a pull request to `main`. Wait for the `package` check to pass.
3. Merge with a merge commit.
4. Tag the merge commit on `main` as `vx.y.z` and push the tag.
5. Check that the workflow run succeeded.
6. Delete the release branch, both on GitHub and locally.

Text that users see, such as pull request descriptions, release notes and the
README, describes the changes without comparing the editor to other products.
