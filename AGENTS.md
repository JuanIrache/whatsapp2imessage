# Project changes

Commit independent changes separately. For every change, increment the package
version before committing. Use `npm version patch --no-git-tag-version --ignore-scripts`
for routine changes and update the major or minor version when appropriate.
Commit both package.json and package-lock.json with the change. Run `npm test`
before committing.
