# Threat model

The site is public, has no accounts, stores nothing on the server and calls no other service. What can go wrong is therefore mostly about trust: in the page, in its claims and in a shared score.

| # | Threat | Control | Tests |
|---|---|---|---|
| 1 | Script injection through a result link or saved progress | Text is only ever added as text. The security policy allows no inline script, and Trusted Types makes the browser refuse HTML made from strings | AT-25, AT-26 |
| 2 | A crafted result link crashes the page or shows a false state | The code has a fixed length and alphabet. Each part must name an existing check, cause and choice. Anything else gives a plain message | AT-16, AT-22 |
| 3 | A made-up score is shared as a real one | The link holds choices, not a score. Whoever opens it sees a recomputed one | AT-16, AT-17, AT-22 |
| 4 | Saved progress is edited to raise the score | The same. Only choices are saved, and invalid ones are dropped | AT-17 |
| 5 | A claim that no project supports | Each scenario cites a file at a fixed commit, with the exact line. A script compares the lines with the repositories | AT-11, AT-12 |
| 6 | A consequence that somebody wrote instead of computed | Scenario data has no field for results. The schema refuses unknown fields | AT-01, AT-15 |
| 7 | The game teaches something wrong | The recommended answer is compared with every other play. Known results of the projects are reproduced by the engine | AT-03, AT-04, AT-13 |
| 8 | The game suggests more certainty than there is | Each postmortem has a section with limits. Split Brain says that no model covers it | AT-14 |
| 9 | Fiction is taken for real incident data | A line on every page says that the company, people and incidents are invented | AT-24 |
| 10 | Tracking or leaking who plays | No cookies, no analytics, no requests to other sites. The policy forbids connections from scripts | AT-23, AT-26 |
| 11 | The site is framed by another page, or a file is read as another type | `frame-ancestors 'none'`, `nosniff` | AT-26 |
| 12 | Secrets or personal paths in the repository | A scan of all files and the whole history, in CI too | `npm run scan` |

## What isn't prevented

- **Looking up the answers.** They are in the public code. A high score shows that somebody knows the answers, not where they got them.
- **Editing the shared text.** Only the link is checked, not the words around it.
- **A wrong lesson that the author believes.** The same author wrote the projects, the scenarios and the tests.
- **What Cloudflare sees.** It serves the site, so it sees the addresses of visitors, and it asks browsers to report failed connections to it. The Worker itself logs nothing.
- **A changed deployment.** Whoever controls the Cloudflare or GitHub account can publish something else.
