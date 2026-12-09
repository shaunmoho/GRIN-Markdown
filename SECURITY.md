# Security policy

GRIN-Markdown renders Markdown files, which may come from anyone, inside a WebView2 panel in Notepad++.
The preview treats every document as untrusted; the README's [Security](README.md#security) section describes
how. A way around any of those protections is a vulnerability.

## Supported versions

Security fixes go into the latest release. Please update before reporting.

## Reporting a vulnerability

Report it privately through GitHub: open the repository's **Security** tab and choose
[**Report a vulnerability**](https://github.com/shaunmoho/GRIN-Markdown/security/advisories/new).
Please don't open a public issue, pull request or discussion about it.

Include:

- the GRIN-Markdown, Notepad++ and WebView2 Runtime versions, and the Notepad++ architecture
- a Markdown file or steps that show the problem
- what an attacker could do with it

You'll get a reply within a week. Once a fix is released, the advisory is published with credit to you,
unless you'd rather stay anonymous.

## In scope

For example:

- script running in the preview, despite sanitizing and the Content-Security-Policy
- the preview navigating, or opening or running a local file, other than as the README describes
- the page reading files from the document folder other than images, media, stylesheets and fonts
- release zips that don't match their build provenance attestation

Bugs in Notepad++, WebView2 or a bundled library are best reported to that project. If GRIN-Markdown is
affected through it, please tell us too.
