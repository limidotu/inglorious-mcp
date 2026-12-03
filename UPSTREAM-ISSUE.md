# Draft issue for IngloriousCoderz/inglorious-forge

Do not file this yet. The user decides.

## Title

`pnpm create @inglorious/game` still prompts after `--template` and `--skills`, and `CI=1` writes nothing

## Body

`@inglorious/create-game` 1.6.2 still asks questions when the command already passes `--template` and `--skills`. With `CI=1`, the process exits at the first prompt and does not create a project.

### Environment

- Windows
- pnpm 12.26.0
- Node 24.18.0
- Package resolved by `pnpm create`: `@inglorious/create-game` 1.6.2

### Repro

1. Use an empty folder.
2. Set `CI=1`.
3. Run:

```bash
pnpm create @inglorious/game demo-game --template=ijs --skills
```

Observed output ends at:

```text
? Make it installable and playable offline? (PWA) » (y/N)
```

The process then exits. The folder stays empty. `Done in 2.3s`.

4. Unset `CI` and pipe one `n` into the same command.

Observed output:

```text
√ Make it installable and playable offline? (PWA) ... no
? Ship it to app stores? (adds Capacitor for Android and iOS) » (y/N)
```

The process exits again. Still no project. `Done in 278ms`.

### Expected

`--template=ijs` and `--skills` should be enough to finish, or the help should say that `--no-pwa` and `--no-mobile` are required. A CI run should not exit with code 0 after writing nothing.

### Workaround

```bash
pnpm create @inglorious/game demo-game --template=ijs --skills --no-pwa --no-mobile
```

That command created `demo-game` and installed the six game skills.
