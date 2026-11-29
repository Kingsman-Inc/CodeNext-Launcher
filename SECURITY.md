# Security Policy

## Supported versions

Only the latest release of CodeNext Launcher receives security fixes. The Launcher updates itself, so most users are on it already.

## Reporting a vulnerability

Please do not open a public issue for a security problem.

Report it privately through GitHub: go to the **Security** tab of this repository and choose **Report a vulnerability** ([private vulnerability reporting](https://docs.github.com/en/code-security/security-advisories/guidance-on-reporting-and-writing-information-about-vulnerabilities/privately-reporting-a-security-vulnerability)).

Include what you found, how to reproduce it, the Launcher version, and your Windows version.

You can expect an acknowledgement within a few days. Once a fix is released we are happy to credit you, if you want.

## Scope

In scope:

- The Launcher itself (`src-tauri/` and `ui/`), including launching apps and files, the self-update flow and the install of CodeNext app updates.
- How the Launcher handles its local data (`library.json`, `install-id`).

Out of scope for this repository: the CodeNext server and website, and the other CodeNext apps. Report those privately in the same way, through the relevant CodeNext repository.

## Design notes relevant to security

- Self-updates are applied only if the downloaded `.exe` matches the published `.sha256` file.
- The Launcher stores your library only on your computer.
- The optional anonymous ping sends a random UUID that is not derived from anything on the PC; the server keeps only an HMAC of it, without IP. It can be turned off in Settings.
