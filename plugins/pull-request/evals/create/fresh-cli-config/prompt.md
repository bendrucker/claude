Open a PR. Session notes:

- Users keep asking why `tide` litters their home directory with `.tiderc`.
- Config now lives at `~/.config/tide/config.toml` (the platform config dir on macOS and Windows).
- It still reads `~/.tiderc` when no new file exists, because the Homebrew formula's post-install step writes `.tiderc` and that formula ships from a separate tap we don't release in lockstep.
- A `tide config migrate` command that moves the old file is the next step, once the formula stops writing it.
- Checked on a fresh macOS account: with only `~/.config/tide/config.toml` present, `tide status` picked up its `region = "eu-west"` setting.
- `cargo clippy` is clean.
